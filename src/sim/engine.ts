/* engine.ts — motor de simulação (sem DOM; não importa nada de src/ui).
   Modelo: ciclo a ciclo. Cada núcleo tem 1 ou 2 threads de hardware (SMT).
   Cada thread executa uma sequência de instruções geradas pela carga de trabalho:
     { type: 'compute', cycles: n }  -> ocupa a unidade de execução do núcleo por n ciclos
     { type: 'load', addr }          -> procura o dado em L1 -> L2 -> L3 -> RAM -> SSD
   Latências: caches em ciclos (ficam dentro do chip, escalam com o clock);
   RAM e SSD em nanossegundos (ficam fora do chip, NÃO ficam mais rápidos com clock maior).
   Isso é o que faz "mais clock" render pouco em cargas presas na memória.

   Comportamento de referência: prototipo/engine.js. Com `pipeline` e `scheduler` desligados
   (padrão), este arquivo é um porte 1:1 do protótipo (há um teste de paridade).

   Extensões (BRIEF §9), ligadas pelos níveis de detalhe 4 e 5:
   - pipeline: cada thread de hardware vira um mini-pipeline de 5 estágios (buscar, decodificar,
     executar, memória, escrever). Um miss trava o estágio "memória" e os anteriores param (bolha).
     A unidade de execução continua sendo uma por núcleo: só uma thread avança em "executar" por ciclo.
   - L1 de instruções e registradores: a busca passa pela L1i; um miss trava "buscar".
     Registradores são 8 slots ao lado da ALU (latência 0), escritos no estágio "escrever".
   - scheduler: N threads de software numa fila; o escalonador distribui pelas threads de hardware
     em fatias de tempo (quantum). Uma troca de contexto esvazia a L1 do núcleo. */

import { WORKLOADS, type Workload, type WorkloadId } from './workloads';
import type { StorageId } from './storage';

export type Level = 'L1' | 'L2' | 'L3' | 'RAM' | 'SSD';
export const LEVELS: readonly Level[] = ['L1', 'L2', 'L3', 'RAM', 'SSD'];

export type ThreadState = 'free' | 'compute' | 'wait' | 'idle';

export type Instruction =
  | { type: 'compute'; cycles: number; pc: number; dst: number }
  | { type: 'load'; addr: number; pc: number; dst: number };

export interface Task {
  id: number;
  wl: Workload;
  /** instruções concluídas por esta tarefa (todas as threads de hardware por onde passou) */
  instr: number;
  /** thread de hardware onde está rodando (null = na fila, pronta) */
  running: HwThread | null;
  next(): Instruction;
}

export const STAGES = ['IF', 'ID', 'EX', 'MEM', 'WB'] as const;
export type Stage = (typeof STAGES)[number];
export const STAGE_NAMES: Record<Stage, string> = { IF: 'buscar', ID: 'decodificar', EX: 'executar', MEM: 'memória', WB: 'escrever' };

/** uma instrução dentro do pipeline */
export interface PipeSlot {
  ins: Instruction;
  /** ciclos que ainda faltam no estágio atual (0 = pode avançar) */
  left: number;
  /** nível de onde veio o dado (MEM) ou a instrução (IF), se houve acesso */
  level: Level | null;
  /** último ciclo em que a instrução avançou ou progrediu; se ficou para trás, está parada (bolha) */
  progressAt: number;
}

export interface HwThread {
  id: number;
  coreId: number;
  task: Task | null;
  state: ThreadState;
  remaining: number;
  doneAt: number;
  lastLevel: Level | null;
  lastAddr: number | null;
  instr: number;
  /** pipeline de 5 estágios (só no modo pipeline): índice = STAGES */
  pipe: Array<PipeSlot | null>;
  /** fim da fatia de tempo atual (só com o escalonador ligado) */
  sliceEnd: number;
}

export interface Core {
  id: number;
  l1: LRU;
  l2: LRU;
  /** L1 de instruções (só usada no modo pipeline) */
  l1i: LRU;
  /** ciclo em que cada registrador foi escrito pela última vez (-1 = nunca) */
  regWritten: number[];
  threads: HwThread[];
  rr: number;
  busy: number;
  wait: number;
  idle: number;
}

export interface Config {
  cores: number;
  smt: boolean;
  clockGHz: number;
  l1Lines: number;
  l2Lines: number;
  l3Lines: number;
  ramLines: number;
  latL1: number;   // ciclos
  latL2: number;   // ciclos (adicionais)
  latL3: number;   // ciclos (adicionais)
  ramNs: number;   // nanossegundos
  ssdNs: number;   // nanossegundos (escala reduzida)
  prefetch: boolean;
  prefetchDepth: number;
  pageLines: number;
  /** tipo de armazenamento no nível "SSD"; a latência vem de ssdNs (ver storage.ts) */
  storage: StorageId;
  /** HD: latência (ns) de ler a página seguinte, sem busca */
  hddSeqNs: number;
  workload: WorkloadId;
  seed: number;
  // ---- extensões (§9) ----
  /** mini-pipeline de 5 estágios por thread (nível de detalhe 4+) */
  pipeline: boolean;
  /** linhas da L1 de instruções (só no modo pipeline) */
  l1iLines: number;
  /** registradores mostrados ao lado da ALU (só visual) */
  registers: number;
  /** escalonador do SO com threads de software (nível de detalhe 5) */
  scheduler: boolean;
  /** quantas threads de software existem (cargas `parallel: false` continuam com uma só) */
  swThreads: number;
  /** fatia de tempo, em ciclos, antes de trocar de tarefa */
  quantum: number;
}

export type ConfigPatch = Partial<Config>;

export interface Bucket {
  cycles: number;
  instr: number;
  busy: number;
  wait: number;
  idle: number;
  hits: Record<Level, number>;
  accesses: number;
  /** buscas de instrução (modo pipeline) */
  ihits: Record<Level, number>;
  iaccesses: number;
  /** trocas de contexto (escalonador) */
  switches: number;
  /** buscas do HD (leituras do disco que precisaram mover a cabeça) */
  seeks: number;
}

export interface Particle {
  core: number;
  thread: number;
  level: Level;
  addr: number;
  start: number;
  lat: number;
  /** 'data' = pedido de dado (vai para a faixa/estágio memória); 'instr' = busca de instrução (vai para "buscar") */
  kind: 'data' | 'instr';
}

export type AccessEvent = { type: 'access' } & Particle;

export interface Metrics {
  cycle: number;
  timeUs: number;
  instrPerUs: number;
  ipc: number;
  utilization: number;
  waitFraction: number;
  idleFraction: number;
  hitRate: Record<Level, number>;
  /** fração das buscas de instrução atendidas na L1i (modo pipeline; 0 sem buscas) */
  l1iHitRate: number;
  /** trocas de contexto na janela recente */
  switches: number;
  /** buscas do HD na janela recente */
  seeks: number;
  window: Bucket;
  totals: Bucket;
  latencies: Record<Level, number>;
}

// ---------- utilidades ----------
export type Rng = () => number;

export function mulberry32(seed: number): Rng {
  let a = seed >>> 0;
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Cache LRU: a ordem de inserção do Map é a idade (primeira chave = mais antiga). */
export class LRU {
  size: number;
  private map = new Map<number, true>();
  constructor(size: number) { this.size = size; }
  has(k: number): boolean { return this.map.has(k); }
  touch(k: number): void { if (!this.map.has(k)) return; this.map.delete(k); this.map.set(k, true); }
  /** insere; devolve a chave expulsa (ou null) */
  insert(k: number): number | null {
    if (this.map.has(k)) { this.touch(k); return null; }
    let evicted: number | null = null;
    if (this.map.size >= this.size) { evicted = this.map.keys().next().value as number; this.map.delete(evicted); }
    this.map.set(k, true);
    return evicted;
  }
  resize(n: number): void { this.size = n; while (this.map.size > n) this.map.delete(this.map.keys().next().value as number); }
  get count(): number { return this.map.size; }
  /** do mais antigo ao mais recente */
  keys(): number[] { return [...this.map.keys()]; }
  clear(): void { this.map.clear(); }
}

export const TASK_STRIDE = 100000; // cada tarefa usa sua própria região de endereços
export const CODE_OFFSET = 50000;  // dentro da região da tarefa, onde fica o código (linhas de instruções)

export function makeTask(id: number, wl: Workload, rng: Rng, registers = 8): Task {
  const base = id * TASK_STRIDE;
  const codeBase = base + CODE_OFFSET;
  // pc e registrador-destino vêm de um gerador separado para não mexer no fluxo aleatório
  // do protótipo (paridade): o fluxo de dados continua idêntico com o pipeline ligado ou não.
  const side = mulberry32((id + 1) * 7919);
  let i = 0;
  let windowStart = 0;
  let pc = 0;
  const task: Task = {
    id, wl, instr: 0, running: null,
    next(): Instruction {
      // o código anda em sequência, mas com desvios (laços, chamadas): 1 em 4 instruções salta
      if (side() < 0.25) pc = Math.floor(side() * wl.codeLines);
      const thisPc = codeBase + (pc % wl.codeLines); pc++;
      const dst = Math.floor(side() * registers);
      if (rng() >= wl.memRatio) {
        const [a, b] = wl.compute;
        return { type: 'compute', cycles: a + Math.floor(rng() * (b - a + 1)), pc: thisPc, dst };
      }
      let off: number;
      if (wl.pattern === 'seq') { off = i % wl.workingSet; i++; }
      else if (wl.pattern === 'rand') { off = Math.floor(rng() * wl.workingSet); }
      else { // local: 85% dentro de uma janela de 32 linhas que anda devagar
        if (rng() < 0.85) { off = (windowStart + Math.floor(rng() * 32)) % wl.workingSet; if (rng() < 0.05) windowStart = (windowStart + 8) % wl.workingSet; }
        else off = Math.floor(rng() * wl.workingSet);
      }
      return { type: 'load', addr: base + off, pc: thisPc, dst };
    },
  };
  return task;
}

// ---------- configuração padrão ----------
export const DEFAULT_CONFIG: Config = {
  cores: 2,
  smt: false,
  clockGHz: 3,
  l1Lines: 8,
  l2Lines: 32,
  l3Lines: 256,
  ramLines: 4096,
  latL1: 4,
  latL2: 12,
  latL3: 40,
  ramNs: 80,
  ssdNs: 1000,   // um SSD real é ~20.000–100.000 ns
  prefetch: true,
  prefetchDepth: 4,
  pageLines: 64,
  storage: 'nvme',
  hddSeqNs: 2500,
  workload: 'sequencial',
  seed: 7,
  pipeline: false,
  l1iLines: 8,
  registers: 8,
  scheduler: false,
  swThreads: 4,
  quantum: 2000,
};

const BUCKET_CYCLES = 1000;
const WINDOW_BUCKETS = 20;      // janela recente ≈ 20.000 ciclos
const MAX_PARTICLES = 400;
const IF = 0, ID = 1, EX = 2, MEM = 3, WB = 4;

function blank(): Bucket {
  return {
    cycles: 0, instr: 0, busy: 0, wait: 0, idle: 0,
    hits: { L1: 0, L2: 0, L3: 0, RAM: 0, SSD: 0 }, accesses: 0,
    ihits: { L1: 0, L2: 0, L3: 0, RAM: 0, SSD: 0 }, iaccesses: 0,
    switches: 0, seeks: 0,
  };
}

// ---------- simulador ----------
export class Simulator {
  config: Config;
  cycle = 0;
  cores: Core[] = [];
  l3!: LRU;
  ram!: LRU;
  particles: Particle[] = [];
  totals: Bucket = blank();
  /** todas as tarefas (threads de software) */
  tasks: Task[] = [];
  /** tarefas prontas esperando uma thread de hardware (só com o escalonador) */
  runQueue: Task[] = [];
  /** HD: última página lida do disco (a cabeça está parada sobre ela) */
  lastDiskPage = -Infinity;
  /** HD: a última leitura do disco foi a página seguinte (sem busca)? */
  lastStorageSeq = false;
  /** ciclo da última busca do HD (a planta mexe o braço) */
  lastSeekAt = -Infinity;
  private rng: Rng = mulberry32(0);
  private buckets: Bucket[] = [];
  private current: Bucket = blank();
  private listeners: Array<(ev: AccessEvent) => void> = [];

  constructor(config?: ConfigPatch) {
    this.config = { ...DEFAULT_CONFIG, ...(config ?? {}) };
    this.reset();
  }

  on(fn: (ev: AccessEvent) => void): void { this.listeners.push(fn); }
  private emit(ev: AccessEvent): void { for (const fn of this.listeners) fn(ev); }

  get workload(): Workload { return WORKLOADS[this.config.workload]; }

  reset(): void {
    const c = this.config;
    this.cycle = 0;
    this.lastDiskPage = -Infinity; this.lastStorageSeq = false; this.lastSeekAt = -Infinity;
    this.rng = mulberry32(c.seed);
    this.l3 = new LRU(c.l3Lines);
    this.ram = new LRU(c.ramLines);
    const wl = this.workload;
    let taskId = 0;
    this.cores = [];
    this.tasks = [];
    this.runQueue = [];
    const newThread = (i: number, t: number, task: Task | null): HwThread => ({
      id: t, coreId: i, task,
      state: task ? 'free' : 'idle',
      remaining: 0, doneAt: 0, lastLevel: null, lastAddr: null, instr: 0,
      pipe: [null, null, null, null, null], sliceEnd: c.quantum,
    });
    if (c.scheduler) {
      // threads de software numa fila; o escalonador distribui pelas threads de hardware
      const n = wl.parallel ? Math.max(1, c.swThreads) : 1;
      for (let k = 0; k < n; k++) this.tasks.push(makeTask(taskId++, wl, this.rng, c.registers));
      this.runQueue = [...this.tasks];
    }
    for (let i = 0; i < c.cores; i++) {
      const threads: HwThread[] = [];
      const n = c.smt ? 2 : 1;
      for (let t = 0; t < n; t++) {
        let task: Task | null = null;
        if (c.scheduler) task = this.runQueue.shift() ?? null;
        else if (wl.parallel || (i === 0 && t === 0)) { task = makeTask(taskId++, wl, this.rng, c.registers); this.tasks.push(task); }
        const th = newThread(i, t, task);
        if (task) task.running = th;
        threads.push(th);
      }
      this.cores.push({
        id: i, l1: new LRU(c.l1Lines), l2: new LRU(c.l2Lines), l1i: new LRU(c.l1iLines),
        regWritten: Array.from({ length: c.registers }, () => -1),
        threads, rr: 0, busy: 0, wait: 0, idle: 0,
      });
    }
    // O programa já foi carregado do disco: os dados de cada tarefa começam na RAM
    // (o que não couber fica no SSD). Cargas "cold" começam com a RAM vazia.
    if (!wl.cold) {
      const perTask = Math.floor(c.ramLines / Math.max(1, this.tasks.length));
      for (const task of this.tasks) {
        const n = Math.min(wl.workingSet, perTask);
        for (let k = 0; k < n; k++) this.ram.insert(task.id * TASK_STRIDE + k);
      }
      // o código também mora na RAM (só importa no modo pipeline, que busca instruções)
      if (c.pipeline) for (const task of this.tasks) for (let k = 0; k < wl.codeLines; k++) this.ram.insert(task.id * TASK_STRIDE + CODE_OFFSET + k);
    }
    this.totals = blank();
    this.buckets = [];
    this.current = blank();
    this.particles = [];
  }

  /** latência total (em ciclos) para um dado encontrado no nível `level` */
  latencyFor(level: Level): number {
    const c = this.config, g = c.clockGHz;
    const l1 = c.latL1, l2 = l1 + c.latL2, l3 = l2 + c.latL3;
    const ram = l3 + Math.round(c.ramNs * g);
    const ssd = ram + Math.round(c.ssdNs * g);
    return { L1: l1, L2: l2, L3: l3, RAM: ram, SSD: ssd }[level];
  }

  /** latência do acesso que acabou de ser feito: igual a latencyFor, exceto a leitura sequencial do HD */
  latencyOf(level: Level): number {
    const c = this.config;
    if (level === 'SSD' && c.storage === 'hdd' && this.lastStorageSeq) return this.latencyFor('RAM') + Math.round(c.hddSeqNs * c.clockGHz);
    return this.latencyFor(level);
  }

  latencies(): Record<Level, number> {
    return { L1: this.latencyFor('L1'), L2: this.latencyFor('L2'), L3: this.latencyFor('L3'), RAM: this.latencyFor('RAM'), SSD: this.latencyFor('SSD') };
  }

  /** procura o endereço na hierarquia; preenche os níveis acima (inclusivo).
      `l1` é a L1 de dados (padrão) ou a de instruções. */
  access(core: Core, addr: number, l1: LRU = core.l1): Level {
    let level: Level;
    if (l1.has(addr)) { level = 'L1'; l1.touch(addr); }
    else if (core.l2.has(addr)) { level = 'L2'; core.l2.touch(addr); l1.insert(addr); }
    else if (this.l3.has(addr)) { level = 'L3'; this.l3.touch(addr); core.l2.insert(addr); l1.insert(addr); }
    else if (this.ram.has(addr)) { level = 'RAM'; this.ram.touch(addr); this.l3.insert(addr); core.l2.insert(addr); l1.insert(addr); }
    else {
      level = 'SSD';
      // o SSD entrega uma página inteira para a RAM, não uma linha só
      const page = addr - (addr % this.config.pageLines);
      if (this.config.storage === 'hdd') {
        // a cabeça está sobre a última página lida: a seguinte passa embaixo dela sem busca
        this.lastStorageSeq = page === this.lastDiskPage + this.config.pageLines;
        if (!this.lastStorageSeq) { this.current.seeks++; this.lastSeekAt = this.cycle; }
        this.lastDiskPage = page;
      }
      for (let k = 0; k < this.config.pageLines; k++) this.ram.insert(page + k);
      this.ram.touch(addr); this.l3.insert(addr); core.l2.insert(addr); l1.insert(addr);
    }
    // prefetcher: adivinha que as próximas linhas serão usadas e já as traz para a L1/L2
    // (ótimo para acesso sequencial, inútil ou prejudicial para acesso aleatório). Nunca busca no SSD.
    if (this.config.prefetch) {
      for (let k = 1; k <= this.config.prefetchDepth; k++) {
        const a = addr + k;
        if (l1.has(a)) continue;
        if (core.l2.has(a) || this.l3.has(a) || this.ram.has(a)) { this.l3.insert(a); core.l2.insert(a); l1.insert(a); }
      }
    }
    return level;
  }

  private pushParticle(core: Core, th: HwThread, level: Level, addr: number, lat: number, kind: 'data' | 'instr'): void {
    const p: Particle = { core: core.id, thread: th.id, level, addr, start: this.cycle, lat, kind };
    this.particles.push(p);
    this.emit({ type: 'access', ...p });
  }

  // ---------- modo simples (protótipo) ----------
  private fetchNext(core: Core, th: HwThread): void {
    const ins = (th.task as Task).next();
    if (ins.type === 'compute') { th.state = 'compute'; th.remaining = ins.cycles; return; }
    const level = this.access(core, ins.addr);
    const lat = this.latencyOf(level);
    th.lastLevel = level; th.lastAddr = ins.addr;
    // Acerto na L1: o pipeline continua fluindo, o núcleo segue "trabalhando" (conta como ocupado).
    // Qualquer nível abaixo: a thread para e espera o dado chegar (stall).
    if (level === 'L1') { th.state = 'compute'; th.remaining = lat; }
    else { th.state = 'wait'; th.doneAt = this.cycle + lat; }
    this.current.hits[level]++; this.current.accesses++;
    this.pushParticle(core, th, level, ins.addr, lat, 'data');
  }

  private retire(th: HwThread, cur: Bucket): void {
    th.instr++; cur.instr++;
    if (th.task) th.task.instr++;
  }

  private stepCoreSimple(core: Core, cur: Bucket): void {
    // 1) threads esperando memória: o dado chegou?
    for (const th of core.threads) {
      if (th.state === 'wait' && this.cycle >= th.doneAt) { th.state = 'free'; this.retire(th, cur); }
      if (th.state === 'free' && th.task && this.config.scheduler) this.maybeSwitch(core, th, cur);
      if (th.state === 'free' && th.task) this.fetchNext(core, th);
    }
    // 2) a unidade de execução atende UMA thread pronta por ciclo (SMT reveza)
    const ready = core.threads.filter(t => t.state === 'compute');
    if (ready.length) {
      const th = ready[core.rr % ready.length]; core.rr++;
      th.remaining--; cur.busy++; core.busy++;
      if (th.remaining <= 0) { th.state = 'free'; this.retire(th, cur); }
    } else if (core.threads.some(t => t.state === 'wait')) { cur.wait++; core.wait++; }
    else { cur.idle++; core.idle++; }
  }

  // ---------- modo pipeline (§9.1 e §9.2) ----------
  private stepCorePipelined(core: Core, cur: Bucket): void {
    const cyc = this.cycle;
    for (const th of core.threads) {
      if (th.task && this.config.scheduler) this.maybeSwitch(core, th, cur);
      const p = th.pipe;
      // WB: a instrução termina e escreve o resultado num registrador (latência 0)
      const wb = p[WB];
      if (wb) { core.regWritten[wb.ins.dst % core.regWritten.length] = cyc; this.retire(th, cur); p[WB] = null; }
      // MEM: espera o dado chegar; um miss segura este estágio e, por tabela, todos os anteriores
      const mem = p[MEM];
      if (mem) {
        if (mem.left > 0) { mem.left--; mem.progressAt = cyc; }
        if (mem.left === 0) { p[WB] = mem; p[MEM] = null; mem.progressAt = cyc; }
      }
    }
    // EX: a unidade de execução é UMA por núcleo; só uma thread avança aqui por ciclo (SMT reveza)
    const cands = core.threads.filter(t => t.pipe[EX] && (t.pipe[EX]!.left > 1 || !t.pipe[MEM]));
    if (cands.length) {
      const th = cands[core.rr % cands.length]; core.rr++;
      const s = th.pipe[EX] as PipeSlot;
      s.left--; s.progressAt = cyc; cur.busy++; core.busy++;
      if (s.left === 0) {
        th.pipe[MEM] = s; th.pipe[EX] = null;
        if (s.ins.type === 'load') {
          const level = this.access(core, s.ins.addr);
          const lat = this.latencyOf(level);
          s.level = level; s.left = lat;
          th.lastLevel = level; th.lastAddr = s.ins.addr;
          cur.hits[level]++; cur.accesses++;
          this.pushParticle(core, th, level, s.ins.addr, lat, 'data');
        } else s.left = 1;
      }
    } else if (core.threads.some(t => (t.pipe[MEM] && t.pipe[MEM]!.left > 0) || (t.pipe[IF] && t.pipe[IF]!.left > 0))) { cur.wait++; core.wait++; }
    else { cur.idle++; core.idle++; }
    for (const th of core.threads) {
      const p = th.pipe;
      // ID → EX
      if (p[ID] && !p[EX]) { const s = p[ID]; s.left = s.ins.type === 'compute' ? s.ins.cycles : 1; s.progressAt = cyc; p[EX] = s; p[ID] = null; }
      // IF → ID (só quando a instrução já chegou da L1i)
      const f = p[IF];
      if (f) {
        if (f.left > 0) { f.left--; f.progressAt = cyc; }
        else if (!p[ID]) { p[ID] = f; p[IF] = null; f.progressAt = cyc; }
      }
      // busca: a próxima instrução vem da L1i; um miss trava "buscar" pela latência do nível
      if (!p[IF] && th.task) {
        const ins = th.task.next();
        const level = this.access(core, ins.pc, core.l1i);
        cur.ihits[level]++; cur.iaccesses++;
        const lat = level === 'L1' ? 0 : this.latencyOf(level);
        if (lat > 0) this.pushParticle(core, th, level, ins.pc, lat, 'instr');
        p[IF] = { ins, left: lat, level, progressAt: cyc };
      }
    }
  }

  // ---------- escalonador (§9.3) ----------
  /** fim da fatia de tempo e alguém esperando: troca de tarefa (esvazia o pipeline e a L1) */
  private maybeSwitch(core: Core, th: HwThread, cur: Bucket): void {
    if (this.cycle < th.sliceEnd || this.runQueue.length === 0) return;
    const old = th.task as Task;
    old.running = null; this.runQueue.push(old);
    const nt = this.runQueue.shift() as Task;
    nt.running = th; th.task = nt; th.sliceEnd = this.cycle + this.config.quantum;
    th.state = 'free'; th.remaining = 0; th.pipe = [null, null, null, null, null];
    // a tarefa nova não encontra nada seu na cache: na prática, o que a antiga deixou é expulso
    core.l1.clear(); core.l1i.clear();
    cur.switches++;
  }

  step(): void {
    const cur = this.current;
    // threads de hardware ociosas pegam trabalho da fila (tarefas que ficaram sem núcleo)
    if (this.config.scheduler && this.runQueue.length) {
      for (const core of this.cores) for (const th of core.threads) {
        if (!th.task && this.runQueue.length) { const t = this.runQueue.shift() as Task; t.running = th; th.task = t; th.state = 'free'; th.sliceEnd = this.cycle + this.config.quantum; }
      }
    }
    for (const core of this.cores) {
      if (this.config.pipeline) this.stepCorePipelined(core, cur);
      else this.stepCoreSimple(core, cur);
    }
    this.cycle++; cur.cycles++;
    if (cur.cycles >= BUCKET_CYCLES) {
      this.buckets.push(cur);
      if (this.buckets.length > WINDOW_BUCKETS) this.buckets.shift();
      this.accumulate(cur);
      this.current = blank();
    }
    // descarta partículas antigas
    if (this.particles.length > MAX_PARTICLES) this.particles.splice(0, this.particles.length - MAX_PARTICLES);
  }

  run(n: number): void { for (let i = 0; i < n; i++) this.step(); }

  private accumulate(b: Bucket): void {
    const t = this.totals;
    t.cycles += b.cycles; t.instr += b.instr; t.busy += b.busy; t.wait += b.wait; t.idle += b.idle;
    t.accesses += b.accesses; t.iaccesses += b.iaccesses; t.switches += b.switches; t.seeks += b.seeks;
    for (const l of LEVELS) { t.hits[l] += b.hits[l]; t.ihits[l] += b.ihits[l]; }
  }

  /** métricas da janela recente (últimos ~20.000 ciclos) + totais */
  metrics(): Metrics {
    const w = blank();
    for (const b of [...this.buckets, this.current]) {
      w.cycles += b.cycles; w.instr += b.instr; w.busy += b.busy; w.wait += b.wait; w.idle += b.idle;
      w.accesses += b.accesses; w.iaccesses += b.iaccesses; w.switches += b.switches; w.seeks += b.seeks;
      for (const l of LEVELS) { w.hits[l] += b.hits[l]; w.ihits[l] += b.ihits[l]; }
    }
    const c = this.config, coreCycles = Math.max(1, w.cycles * c.cores);
    const hitRate: Record<Level, number> = { L1: 0, L2: 0, L3: 0, RAM: 0, SSD: 0 };
    for (const l of LEVELS) hitRate[l] = w.accesses ? w.hits[l] / w.accesses : 0;
    return {
      cycle: this.cycle,
      timeUs: this.cycle / (c.clockGHz * 1000),
      instrPerUs: w.cycles ? (w.instr / w.cycles) * c.clockGHz * 1000 : 0,
      ipc: w.cycles ? w.instr / w.cycles : 0,
      utilization: w.busy / coreCycles,
      waitFraction: w.wait / coreCycles,
      idleFraction: w.idle / coreCycles,
      hitRate,
      l1iHitRate: w.iaccesses ? w.ihits.L1 / w.iaccesses : 0,
      switches: w.switches,
      seeks: w.seeks,
      window: w, totals: this.totals,
      latencies: this.latencies(),
    };
  }

  /** muda a configuração e reinicia (a estrutura da memória depende dela) */
  configure(patch: ConfigPatch): void { Object.assign(this.config, patch); this.reset(); }
}

export { WORKLOADS, WORKLOAD_IDS, type Workload, type WorkloadId } from './workloads';
export { STORAGE, STORAGE_IDS, type StorageId, type StorageType } from './storage';
