/* engine.js — motor de simulação (sem DOM).
   Modelo: ciclo a ciclo. Cada núcleo tem 1 ou 2 threads de hardware (SMT).
   Cada thread executa uma sequência de instruções geradas pela carga de trabalho:
     { type: 'compute', cycles: n }  -> ocupa a unidade de execução do núcleo por n ciclos
     { type: 'load', addr }          -> procura o dado em L1 -> L2 -> L3 -> RAM -> SSD
   Latências: caches em ciclos (ficam dentro do chip, escalam com o clock);
   RAM e SSD em nanossegundos (ficam fora do chip, NÃO ficam mais rápidos com clock maior).
   Isso é o que faz "mais clock" render pouco em cargas presas na memória.
*/
(function (global) {
  'use strict';

  const LEVELS = ['L1', 'L2', 'L3', 'RAM', 'SSD'];

  // ---------- utilidades ----------
  function mulberry32(seed) {
    let a = seed >>> 0;
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  class LRU {
    constructor(size) { this.size = size; this.map = new Map(); }
    has(k) { return this.map.has(k); }
    touch(k) { const v = this.map.get(k); this.map.delete(k); this.map.set(k, v); }
    // insere; devolve a chave expulsa (ou null)
    insert(k, tag) {
      if (this.map.has(k)) { this.touch(k); return null; }
      let evicted = null;
      if (this.map.size >= this.size) { evicted = this.map.keys().next().value; this.map.delete(evicted); }
      this.map.set(k, tag || true);
      return evicted;
    }
    resize(n) { this.size = n; while (this.map.size > n) this.map.delete(this.map.keys().next().value); }
    get count() { return this.map.size; }
    keys() { return [...this.map.keys()]; }
    clear() { this.map.clear(); }
  }

  // ---------- cargas de trabalho ----------
  // memRatio: fração das instruções que acessam memória
  // workingSet: quantas linhas de memória distintas a tarefa usa
  // pattern: 'seq' (sequencial), 'rand' (aleatório), 'local' (localidade: janela que anda)
  // parallel: se false, só existe UMA tarefa (as outras threads ficam ociosas)
  const WORKLOADS = {
    calculo: {
      nome: 'Cálculo pesado', memRatio: 0.08, workingSet: 16, pattern: 'seq',
      compute: [3, 8], parallel: true,
      desc: 'Muita conta, pouquíssima memória (ex.: renderizar, comprimir vídeo). O clock manda; a cache quase não importa.'
    },
    sequencial: {
      nome: 'Loop sobre um array', memRatio: 0.5, workingSet: 400, pattern: 'seq',
      compute: [1, 3], parallel: true,
      desc: 'Percorre dados em ordem (ex.: somar um vetor). Os dados cabem na L2/L3 e a hierarquia brilha.'
    },
    aleatorio: {
      nome: 'Acesso aleatório', memRatio: 0.7, workingSet: 800, pattern: 'rand',
      compute: [1, 3], parallel: true,
      desc: 'Pula por um conjunto grande de dados (ex.: banco de dados, ponteiros). Cache erra muito; latência da RAM domina.'
    },
    servidor: {
      nome: 'Muitas tarefas pequenas', memRatio: 0.4, workingSet: 256, pattern: 'local',
      compute: [1, 4], parallel: true,
      desc: 'Tarefas independentes com boa localidade (ex.: servidor web). Núcleos e SMT rendem bem.'
    },
    serial: {
      nome: 'Tarefa única (serial)', memRatio: 0.3, workingSet: 128, pattern: 'seq',
      compute: [1, 4], parallel: false,
      desc: 'Só uma thread de software existe. Adicionar núcleos não ajuda em nada (lei de Amdahl).'
    },
    carregar: {
      nome: 'Programa maior que a RAM', memRatio: 0.8, workingSet: 3000, pattern: 'seq',
      compute: [1, 2], parallel: true, cold: true,
      desc: 'Os dados não cabem na RAM: o processador fica esperando o SSD. Aumente a RAM e veja o SSD sumir.'
    }
  };

  function makeTask(id, wl, rng) {
    const base = id * 100000; // cada tarefa usa sua própria região de endereços
    let i = 0;
    let windowStart = 0;
    return {
      id, wl,
      next() {
        if (rng() >= wl.memRatio) {
          const [a, b] = wl.compute;
          return { type: 'compute', cycles: a + Math.floor(rng() * (b - a + 1)) };
        }
        let off;
        if (wl.pattern === 'seq') { off = i % wl.workingSet; i++; }
        else if (wl.pattern === 'rand') { off = Math.floor(rng() * wl.workingSet); }
        else { // local: 85% dentro de uma janela de 32 linhas que anda devagar
          if (rng() < 0.85) { off = (windowStart + Math.floor(rng() * 32)) % wl.workingSet; if (rng() < 0.05) windowStart = (windowStart + 8) % wl.workingSet; }
          else off = Math.floor(rng() * wl.workingSet);
        }
        return { type: 'load', addr: base + off };
      }
    };
  }

  // ---------- configuração padrão ----------
  const DEFAULT_CONFIG = {
    cores: 2,
    smt: false,
    clockGHz: 3,
    l1Lines: 8,
    l2Lines: 32,
    l3Lines: 256,
    ramLines: 4096,
    latL1: 4,      // ciclos
    latL2: 12,     // ciclos (adicionais)
    latL3: 40,     // ciclos (adicionais)
    ramNs: 80,     // nanossegundos
    ssdNs: 1000,   // nanossegundos (escala reduzida; um SSD real é ~20.000–100.000 ns)
    prefetch: true,
    prefetchDepth: 4,
    pageLines: 64,
    workload: 'sequencial',
    seed: 7
  };

  // ---------- simulador ----------
  class Simulator {
    constructor(config) {
      this.config = Object.assign({}, DEFAULT_CONFIG, config || {});
      this.listeners = [];
      this.reset();
    }

    on(fn) { this.listeners.push(fn); }
    emit(ev) { for (const fn of this.listeners) fn(ev); }

    reset() {
      const c = this.config;
      this.cycle = 0;
      this.rng = mulberry32(c.seed);
      this.l3 = new LRU(c.l3Lines);
      this.ram = new LRU(c.ramLines);
      const wl = WORKLOADS[c.workload];
      let taskId = 0;
      this.cores = [];
      for (let i = 0; i < c.cores; i++) {
        const threads = [];
        const n = c.smt ? 2 : 1;
        for (let t = 0; t < n; t++) {
          const hasTask = wl.parallel || (i === 0 && t === 0);
          threads.push({
            id: t, coreId: i,
            task: hasTask ? makeTask(taskId++, wl, this.rng) : null,
            state: hasTask ? 'free' : 'idle', // free | compute | wait | idle
            remaining: 0, doneAt: 0, lastLevel: null, lastAddr: null, instr: 0
          });
        }
        this.cores.push({ id: i, l1: new LRU(c.l1Lines), l2: new LRU(c.l2Lines), threads, rr: 0, busy: 0, wait: 0, idle: 0 });
      }
      // O programa já foi carregado do disco: os dados de cada tarefa começam na RAM
      // (o que não couber fica no SSD). Cargas "cold" começam com a RAM vazia.
      if (!wl.cold) {
        const tasks = this.cores.flatMap(co => co.threads.filter(t => t.task).map(t => t.task));
        const perTask = Math.floor(c.ramLines / Math.max(1, tasks.length));
        for (const task of tasks) {
          const n = Math.min(wl.workingSet, perTask);
          for (let k = 0; k < n; k++) this.ram.insert(task.id * 100000 + k);
        }
      }
      this.totals = this._blank();
      this.buckets = []; // janelas recentes de 1000 ciclos
      this.current = this._blank();
      this.particles = []; // para a animação
    }

    _blank() { return { cycles: 0, instr: 0, busy: 0, wait: 0, idle: 0, hits: { L1: 0, L2: 0, L3: 0, RAM: 0, SSD: 0 }, accesses: 0 }; }

    // latência total (em ciclos) para um dado encontrado no nível `level`
    latencyFor(level) {
      const c = this.config, g = c.clockGHz;
      const l1 = c.latL1, l2 = l1 + c.latL2, l3 = l2 + c.latL3;
      const ram = l3 + Math.round(c.ramNs * g);
      const ssd = ram + Math.round(c.ssdNs * g);
      return { L1: l1, L2: l2, L3: l3, RAM: ram, SSD: ssd }[level];
    }

    // procura o endereço na hierarquia; preenche os níveis acima (inclusivo)
    access(core, addr) {
      let level;
      if (core.l1.has(addr)) { level = 'L1'; core.l1.touch(addr); }
      else if (core.l2.has(addr)) { level = 'L2'; core.l2.touch(addr); core.l1.insert(addr); }
      else if (this.l3.has(addr)) { level = 'L3'; this.l3.touch(addr); core.l2.insert(addr); core.l1.insert(addr); }
      else if (this.ram.has(addr)) { level = 'RAM'; this.ram.touch(addr); this.l3.insert(addr); core.l2.insert(addr); core.l1.insert(addr); }
      else {
        level = 'SSD';
        // o SSD entrega uma página inteira (64 linhas) para a RAM, não uma linha só
        const page = addr - (addr % this.config.pageLines);
        for (let k = 0; k < this.config.pageLines; k++) this.ram.insert(page + k);
        this.ram.touch(addr); this.l3.insert(addr); core.l2.insert(addr); core.l1.insert(addr);
      }
      // prefetcher: adivinha que as próximas linhas serão usadas e já as traz para a L1/L2
      // (ótimo para acesso sequencial, inútil ou prejudicial para acesso aleatório)
      if (this.config.prefetch) {
        for (let k = 1; k <= this.config.prefetchDepth; k++) {
          const a = addr + k;
          if (core.l1.has(a)) continue;
          if (core.l2.has(a) || this.l3.has(a) || this.ram.has(a)) { this.l3.insert(a); core.l2.insert(a); core.l1.insert(a); }
        }
      }
      return level;
    }

    fetchNext(core, th) {
      const ins = th.task.next();
      if (ins.type === 'compute') { th.state = 'compute'; th.remaining = ins.cycles; return; }
      const level = this.access(core, ins.addr);
      const lat = this.latencyFor(level);
      th.lastLevel = level; th.lastAddr = ins.addr;
      // Acerto na L1: o pipeline continua fluindo, o núcleo segue "trabalhando" (conta como ocupado).
      // Qualquer nível abaixo: a thread para e espera o dado chegar (stall).
      if (level === 'L1') { th.state = 'compute'; th.remaining = lat; }
      else { th.state = 'wait'; th.doneAt = this.cycle + lat; }
      this.current.hits[level]++; this.current.accesses++;
      const p = { core: core.id, thread: th.id, level, addr: ins.addr, start: this.cycle, lat };
      this.particles.push(p);
      this.emit({ type: 'access', ...p });
    }

    step() {
      const cur = this.current;
      for (const core of this.cores) {
        // 1) threads esperando memória: o dado chegou?
        for (const th of core.threads) {
          if (th.state === 'wait' && this.cycle >= th.doneAt) { th.state = 'free'; th.instr++; cur.instr++; }
          if (th.state === 'free' && th.task) this.fetchNext(core, th);
        }
        // 2) a unidade de execução atende UMA thread pronta por ciclo (SMT reveza)
        const ready = core.threads.filter(t => t.state === 'compute');
        if (ready.length) {
          const th = ready[core.rr % ready.length]; core.rr++;
          th.remaining--; cur.busy++; core.busy++;
          if (th.remaining <= 0) { th.state = 'free'; th.instr++; cur.instr++; }
        } else if (core.threads.some(t => t.state === 'wait')) { cur.wait++; core.wait++; }
        else { cur.idle++; core.idle++; }
      }
      this.cycle++; cur.cycles++;
      if (cur.cycles >= 1000) { this.buckets.push(cur); if (this.buckets.length > 20) this.buckets.shift(); this._accumulate(cur); this.current = this._blank(); }
      // descarta partículas antigas
      if (this.particles.length > 400) this.particles.splice(0, this.particles.length - 400);
    }

    run(n) { for (let i = 0; i < n; i++) this.step(); }

    _accumulate(b) {
      const t = this.totals;
      t.cycles += b.cycles; t.instr += b.instr; t.busy += b.busy; t.wait += b.wait; t.idle += b.idle; t.accesses += b.accesses;
      for (const l of LEVELS) t.hits[l] += b.hits[l];
    }

    // métricas da janela recente (últimos ~20.000 ciclos) + totais
    metrics() {
      const w = this._blank();
      for (const b of [...this.buckets, this.current]) {
        w.cycles += b.cycles; w.instr += b.instr; w.busy += b.busy; w.wait += b.wait; w.idle += b.idle; w.accesses += b.accesses;
        for (const l of LEVELS) w.hits[l] += b.hits[l];
      }
      const c = this.config, coreCycles = Math.max(1, w.cycles * c.cores);
      const hitRate = {};
      for (const l of LEVELS) hitRate[l] = w.accesses ? w.hits[l] / w.accesses : 0;
      return {
        cycle: this.cycle,
        timeUs: this.cycle / (c.clockGHz * 1000),
        instrPerUs: w.cycles ? (w.instr / w.cycles) * c.clockGHz * 1000 : 0,
        ipc: w.cycles ? w.instr / w.cycles : 0,
        utilization: w.busy / coreCycles,
        waitFraction: w.wait / coreCycles,
        idleFraction: w.idle / coreCycles,
        hitRate, window: w, totals: this.totals,
        latencies: Object.fromEntries(LEVELS.map(l => [l, this.latencyFor(l)]))
      };
    }

    // muda a configuração e reinicia (a estrutura da memória depende dela)
    configure(patch) { Object.assign(this.config, patch); this.reset(); }
  }

  const api = { Simulator, WORKLOADS, LEVELS, DEFAULT_CONFIG, LRU };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else global.CpuSim = api;
})(typeof window !== 'undefined' ? window : globalThis);
