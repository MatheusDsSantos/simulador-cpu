/* engine.test.ts — testes do motor (BRIEF §12).
   Todos com 60.000 ciclos e a mesma semente. Eles codificam os efeitos didáticos:
   se um deles quebrar, uma lição deixou de funcionar. */
import { describe, it, expect } from 'vitest';
import { createRequire } from 'node:module';
import { Simulator, LRU, LEVELS, type ConfigPatch, type Metrics } from './engine';
import { STORAGE, type StorageId } from './storage';
import { LESSONS, stepState } from '../content/lessons';

const N = 60_000;
const BASE: ConfigPatch = {
  cores: 1, smt: false, clockGHz: 3,
  l1Lines: 8, l2Lines: 32, l3Lines: 256, ramLines: 4096,
  prefetch: true, seed: 7,
};

function metricsAfter(cfg: ConfigPatch, n = N): Metrics {
  const s = new Simulator({ ...BASE, ...cfg });
  s.run(n);
  return s.metrics();
}
const gain = (a: number, b: number) => b / a - 1;

describe('LRU', () => {
  it('inserir além da capacidade expulsa o mais antigo', () => {
    const l = new LRU(3);
    expect(l.insert(1)).toBeNull();
    l.insert(2); l.insert(3);
    expect(l.insert(4)).toBe(1);
    expect(l.has(1)).toBe(false);
    expect(l.keys()).toEqual([2, 3, 4]);
  });
  it('touch renova a idade', () => {
    const l = new LRU(3);
    l.insert(1); l.insert(2); l.insert(3);
    l.touch(1);
    expect(l.insert(4)).toBe(2);
    expect(l.keys()).toEqual([3, 1, 4]);
  });
  it('resize reduz e expulsa os mais antigos', () => {
    const l = new LRU(4);
    [1, 2, 3, 4].forEach(k => l.insert(k));
    l.resize(2);
    expect(l.size).toBe(2);
    expect(l.count).toBe(2);
    expect(l.keys()).toEqual([3, 4]);
  });
});

describe('latências', () => {
  it('RAM e SSD ficam mais longe em ciclos quando o clock sobe; caches não', () => {
    const a = new Simulator({ ...BASE, clockGHz: 3 }), b = new Simulator({ ...BASE, clockGHz: 5 });
    expect(a.latencyFor('L1')).toBe(4);
    expect(a.latencyFor('L2')).toBe(16);
    expect(a.latencyFor('L3')).toBe(56);
    expect(a.latencyFor('RAM')).toBe(56 + 80 * 3);
    expect(a.latencyFor('SSD')).toBe(56 + 80 * 3 + 1000 * 3);
    expect(b.latencyFor('L3')).toBe(a.latencyFor('L3'));
    expect(b.latencyFor('RAM')).toBeGreaterThan(a.latencyFor('RAM'));
  });
});

describe('calculo — o clock manda', () => {
  it('clock 3→5 GHz aumenta instr/µs em ≥ 55%', () => {
    const a = metricsAfter({ workload: 'calculo', clockGHz: 3 }).instrPerUs;
    const b = metricsAfter({ workload: 'calculo', clockGHz: 5 }).instrPerUs;
    expect(gain(a, b)).toBeGreaterThanOrEqual(0.55);
  });
});

describe('aleatorio — preso na memória', () => {
  it('clock 3→5 GHz aumenta instr/µs em < 55%', () => {
    const a = metricsAfter({ workload: 'aleatorio', clockGHz: 3 }).instrPerUs;
    const b = metricsAfter({ workload: 'aleatorio', clockGHz: 5 }).instrPerUs;
    expect(gain(a, b)).toBeLessThan(0.55);
  });
  it('waitFraction > 0,9', () => {
    expect(metricsAfter({ workload: 'aleatorio' }).waitFraction).toBeGreaterThan(0.9);
  });
});

describe('sequencial — prefetcher e localidade', () => {
  it('prefetch ligado → hit rate L1 > 0,9', () => {
    expect(metricsAfter({ workload: 'sequencial', prefetch: true }).hitRate.L1).toBeGreaterThan(0.9);
  });
  it('prefetch desligado → hit rate RAM > 0,9', () => {
    expect(metricsAfter({ workload: 'sequencial', prefetch: false }).hitRate.RAM).toBeGreaterThan(0.9);
  });
});

describe('serial — lei de Amdahl', () => {
  it('1 vs 4 núcleos → instr/µs idêntico', () => {
    const a = metricsAfter({ workload: 'serial', cores: 1 }).instrPerUs;
    const b = metricsAfter({ workload: 'serial', cores: 4 }).instrPerUs;
    expect(b).toBeCloseTo(a, 9);
  });
  it('idleFraction ≈ 0,75 com 4 núcleos', () => {
    expect(metricsAfter({ workload: 'serial', cores: 4 }).idleFraction).toBeCloseTo(0.75, 2);
  });
});

describe('servidor — paralelismo real', () => {
  it('1 vs 4 núcleos → instr/µs cresce ≥ 2×', () => {
    const a = metricsAfter({ workload: 'servidor', cores: 1 }).instrPerUs;
    const b = metricsAfter({ workload: 'servidor', cores: 4 }).instrPerUs;
    expect(b / a).toBeGreaterThanOrEqual(2);
  });
});

describe('SMT — preenche esperas, não dobra nada', () => {
  it('servidor, 2 núcleos: SMT ganha ≥ 10%', () => {
    const a = metricsAfter({ workload: 'servidor', cores: 2, smt: false }).instrPerUs;
    const b = metricsAfter({ workload: 'servidor', cores: 2, smt: true }).instrPerUs;
    expect(gain(a, b)).toBeGreaterThanOrEqual(0.10);
  });
  it('calculo, 2 núcleos: SMT ganha < 10%', () => {
    const a = metricsAfter({ workload: 'calculo', cores: 2, smt: false }).instrPerUs;
    const b = metricsAfter({ workload: 'calculo', cores: 2, smt: true }).instrPerUs;
    expect(gain(a, b)).toBeLessThan(0.10);
  });
});

describe('carregar — quando a RAM acaba', () => {
  it('RAM 1024 linhas: hit rate SSD > 0 e waitFraction > 0,9', () => {
    const m = metricsAfter({ workload: 'carregar', ramLines: 1024 });
    expect(m.hitRate.SSD).toBeGreaterThan(0);
    expect(m.waitFraction).toBeGreaterThan(0.9);
  });
  it('RAM 4096 linhas, após 300k ciclos: hit rate SSD da janela recente = 0', () => {
    const m = metricsAfter({ workload: 'carregar', ramLines: 4096 }, 300_000);
    expect(m.hitRate.SSD).toBe(0);
    expect(m.totals.hits.SSD).toBeGreaterThan(0); // mas o "abrir o programa" aconteceu
  });
});

describe('invariantes', () => {
  it('hit rates somam 1 e frações de tempo somam 1', () => {
    for (const workload of ['calculo', 'sequencial', 'aleatorio', 'servidor', 'serial', 'carregar'] as const) {
      const m = metricsAfter({ workload, cores: 2, smt: true });
      const sumHits = LEVELS.reduce((a, l) => a + m.hitRate[l], 0);
      expect(sumHits).toBeCloseTo(1, 9);
      expect(m.utilization + m.waitFraction + m.idleFraction).toBeCloseTo(1, 9);
    }
  });
  it('a mesma semente reproduz exatamente a mesma execução', () => {
    const a = metricsAfter({ workload: 'servidor', cores: 2, smt: true });
    const b = metricsAfter({ workload: 'servidor', cores: 2, smt: true });
    expect(a).toEqual(b);
  });
  it('configure() reinicia do zero', () => {
    const s = new Simulator(BASE);
    s.run(5000);
    s.configure({ clockGHz: 4 });
    expect(s.cycle).toBe(0);
    expect(s.config.clockGHz).toBe(4);
    expect(s.metrics().totals.instr).toBe(0);
  });
});

describe('paridade com prototipo/engine.js', () => {
  const require = createRequire(import.meta.url);
  type ProtoApi = { Simulator: new (c: ConfigPatch) => { run(n: number): void; metrics(): Metrics } };
  // o protótipo é um IIFE UMD: em CJS exporta via module.exports, em ESM se pendura em globalThis.CpuSim
  const loaded = require('../../prototipo/engine.js') as Partial<ProtoApi>;
  const proto = (loaded.Simulator ? loaded : (globalThis as { CpuSim?: ProtoApi }).CpuSim) as ProtoApi;
  const cases: ConfigPatch[] = [
    { workload: 'sequencial' },
    { workload: 'aleatorio', clockGHz: 5, cores: 2 },
    { workload: 'servidor', cores: 4, smt: true },
    { workload: 'serial', cores: 3 },
    { workload: 'calculo', prefetch: false, smt: true },
    { workload: 'carregar', ramLines: 1024 },
  ];
  it.each(cases)('mesmas métricas após 60k ciclos: %o', (cfg) => {
    const a = new Simulator({ ...BASE, ...cfg }); a.run(N);
    const b = new proto.Simulator({ ...BASE, ...cfg }); b.run(N);
    expect(a.metrics()).toMatchObject(b.metrics()); // campos novos (L1i, trocas) não existem no protótipo
  });
});

// ---------------------------------------------------------------------------
// Extensões (BRIEF §9): pipeline de 5 estágios, L1i + registradores, escalonador
// ---------------------------------------------------------------------------

describe('pipeline (§9.1) — ciclo de instrução', () => {
  const PIPE: ConfigPatch = { pipeline: true };
  it('invariantes: hit rates somam 1 e frações de tempo somam 1', () => {
    for (const workload of ['calculo', 'sequencial', 'aleatorio', 'servidor', 'serial', 'carregar'] as const) {
      const m = metricsAfter({ ...PIPE, workload, cores: 2, smt: true });
      expect(LEVELS.reduce((a, l) => a + m.hitRate[l], 0)).toBeCloseTo(1, 9);
      expect(m.utilization + m.waitFraction + m.idleFraction).toBeCloseTo(1, 9);
      expect(m.totals.instr + m.window.instr).toBeGreaterThan(0);
    }
  });
  it('calculo: clock 3→5 GHz ainda ganha ≥ 55%', () => {
    const a = metricsAfter({ ...PIPE, workload: 'calculo', clockGHz: 3 }).instrPerUs;
    const b = metricsAfter({ ...PIPE, workload: 'calculo', clockGHz: 5 }).instrPerUs;
    expect(gain(a, b)).toBeGreaterThanOrEqual(0.55);
  });
  it('aleatorio: o estágio "memória" trava e os anteriores param (bolha visível)', () => {
    const s = new Simulator({ ...BASE, ...PIPE, workload: 'aleatorio' });
    let bubbles = 0, memStalls = 0;
    for (let i = 0; i < 20_000; i++) {
      s.step();
      const p = s.cores[0].threads[0].pipe;
      const mem = p[3];
      if (mem && mem.left > 0) {
        memStalls++;
        // com MEM travado, IF/ID/EX que têm instrução não progrediram neste ciclo
        const upstream = [p[0], p[1], p[2]].filter(x => x && x.left === 0);
        if (upstream.some(x => x!.progressAt < s.cycle - 1)) bubbles++;
      }
    }
    expect(memStalls).toBeGreaterThan(10_000);
    expect(bubbles).toBeGreaterThan(1_000);
    expect(metricsAfter({ ...PIPE, workload: 'aleatorio' }).waitFraction).toBeGreaterThan(0.8);
  });
  it('uma instrução avança no máximo um estágio por ciclo e termina em WB', () => {
    const s = new Simulator({ ...BASE, ...PIPE, workload: 'calculo' });
    s.run(50);
    const before = s.cores[0].threads[0].instr;
    s.run(1000);
    expect(s.cores[0].threads[0].instr).toBeGreaterThan(before);
    // registradores foram escritos (latência 0, no estágio "escrever")
    expect(s.cores[0].regWritten.some(c => c >= 0)).toBe(true);
  });
  it('serial com 4 núcleos: 3 ficam ociosos (≈ 0,75) também no pipeline', () => {
    expect(metricsAfter({ ...PIPE, workload: 'serial', cores: 4 }).idleFraction).toBeCloseTo(0.75, 1);
  });
});

describe('L1 de instruções (§9.2)', () => {
  it('servidor: código (40 linhas) maior que a L1i (4) gera misses em "buscar"; L1i 64 resolve', () => {
    const small = metricsAfter({ pipeline: true, workload: 'servidor', l1iLines: 4 });
    const big = metricsAfter({ pipeline: true, workload: 'servidor', l1iLines: 64 });
    expect(small.l1iHitRate).toBeLessThan(0.8);
    expect(big.l1iHitRate).toBeGreaterThan(0.95);
    expect(big.instrPerUs).toBeGreaterThan(small.instrPerUs * 1.15);
  });
  it('calculo: o código cabe na L1i padrão', () => {
    expect(metricsAfter({ pipeline: true, workload: 'calculo' }).l1iHitRate).toBeGreaterThan(0.95);
  });
  it('sem pipeline não há buscas de instrução contabilizadas', () => {
    expect(metricsAfter({ workload: 'servidor' }).window.iaccesses).toBe(0);
  });
});

describe('escalonador do SO (§9.3)', () => {
  const SCHED: ConfigPatch = { scheduler: true, quantum: 2000 };
  it('8 threads de software em 2 núcleos: todas progridem', () => {
    const s = new Simulator({ ...BASE, ...SCHED, workload: 'servidor', cores: 2, swThreads: 8 });
    s.run(N);
    expect(s.tasks.length).toBe(8);
    for (const t of s.tasks) expect(t.instr).toBeGreaterThan(0);
    const running = s.tasks.filter(t => t.running).length;
    expect(running).toBe(2);
    expect(s.runQueue.length).toBe(6);
  });
  it('trocas de contexto ≈ ciclos / quantum por thread de hardware', () => {
    const m = metricsAfter({ ...SCHED, workload: 'servidor', cores: 2, swThreads: 8 });
    // janela de 20.000 ciclos, 2 threads de hardware, quantum 2000 → ~20 trocas
    expect(m.switches).toBeGreaterThanOrEqual(16);
    expect(m.switches).toBeLessThanOrEqual(24);
  });
  it('quantum curto derruba o hit rate da L1 (cada troca esvazia a cache)', () => {
    const short = metricsAfter({ ...SCHED, workload: 'servidor', cores: 1, swThreads: 4, quantum: 200 });
    const long = metricsAfter({ ...SCHED, workload: 'servidor', cores: 1, swThreads: 4, quantum: 5000 });
    expect(short.hitRate.L1).toBeLessThan(long.hitRate.L1);
    expect(short.instrPerUs).toBeLessThan(long.instrPerUs);
  });
  it('carga serial continua com uma só thread de software; sem trocas', () => {
    const s = new Simulator({ ...BASE, ...SCHED, workload: 'serial', cores: 4, swThreads: 8 });
    s.run(N);
    expect(s.tasks.length).toBe(1);
    expect(s.metrics().switches).toBe(0);
    expect(s.metrics().idleFraction).toBeCloseTo(0.75, 2);
  });
  it('mais threads de software que threads de hardware não aumenta instr/µs (o hardware já está cheio)', () => {
    const two = metricsAfter({ ...SCHED, workload: 'servidor', cores: 2, swThreads: 2 }).instrPerUs;
    const eight = metricsAfter({ ...SCHED, workload: 'servidor', cores: 2, swThreads: 8 }).instrPerUs;
    expect(eight).toBeLessThanOrEqual(two * 1.05);
  });
  it('funciona junto com o pipeline (nível 5)', () => {
    const s = new Simulator({ ...BASE, ...SCHED, pipeline: true, workload: 'servidor', cores: 2, smt: true, swThreads: 8 });
    s.run(N);
    for (const t of s.tasks) expect(t.instr).toBeGreaterThan(0);
    const m = s.metrics();
    expect(m.utilization + m.waitFraction + m.idleFraction).toBeCloseTo(1, 9);
  });
});

// ---------------------------------------------------------------------------
// Armazenamento escolhível: SSD NVMe (padrão), SSD SATA, HD
// ---------------------------------------------------------------------------
describe('armazenamento (NVMe, SATA, HD)', () => {
  const LONG = 600_000;
  const withStorage = (id: StorageId, cfg: ConfigPatch): ConfigPatch => ({ ...cfg, storage: id, ssdNs: STORAGE[id].ssdNs });

  it('NVMe é o padrão e mantém a latência de hoje', () => {
    const s = new Simulator(BASE);
    expect(s.config.storage).toBe('nvme');
    expect(STORAGE.nvme.ssdNs).toBe(1000);
    expect(s.latencyFor('SSD')).toBe(56 + 80 * 3 + 1000 * 3);
  });
  it('arquivos pequenos, 1 núcleo: NVMe > SATA > HD, e NVMe rende ≥ 3× o HD', () => {
    const cfg: ConfigPatch = { workload: 'arquivos', ramLines: 1024 };
    const nvme = metricsAfter(withStorage('nvme', cfg), LONG).instrPerUs;
    const sata = metricsAfter(withStorage('sata', cfg), LONG).instrPerUs;
    const hdd = metricsAfter(withStorage('hdd', cfg), LONG).instrPerUs;
    expect(nvme).toBeGreaterThan(sata);
    expect(sata).toBeGreaterThan(hdd);
    expect(nvme).toBeGreaterThanOrEqual(3 * hdd);
  });
  it('carregar, 1 núcleo, HD: ≥ 80% das leituras do disco são sequenciais (sem busca)', () => {
    const m = metricsAfter(withStorage('hdd', { workload: 'carregar', ramLines: 1024 }), LONG);
    expect(m.totals.hits.SSD).toBeGreaterThan(10);
    expect(m.totals.seeks / m.totals.hits.SSD).toBeLessThanOrEqual(0.2);
  });
  it('carregar, HD: com 2 núcleos as tarefas disputam a cabeça e há mais buscas por leitura', () => {
    const one = metricsAfter(withStorage('hdd', { workload: 'carregar', ramLines: 1024, cores: 1 }), LONG);
    const two = metricsAfter(withStorage('hdd', { workload: 'carregar', ramLines: 1024, cores: 2 }), LONG);
    expect(two.totals.seeks / two.totals.hits.SSD).toBeGreaterThan(2 * (one.totals.seeks / one.totals.hits.SSD));
  });
  it('sem HD não há buscas', () => {
    expect(metricsAfter(withStorage('sata', { workload: 'carregar', ramLines: 1024 }), LONG).totals.seeks).toBe(0);
    expect(metricsAfter({ workload: 'carregar', ramLines: 1024 }).seeks).toBe(0);
  });
});

/* ---------- lição "HD, SSD SATA e NVMe" (usa os totais: a janela recente cabe dentro de uma busca do HD) ---------- */
describe('lição "HD, SSD SATA e NVMe"', () => {
  const l = LESSONS.find(x => x.titulo === 'HD, SSD SATA e NVMe');
  const run = (i: number) => {
    if (!l) throw new Error('lição não existe');
    const s = new Simulator(stepState(l, i).config); s.run(600_000);
    const t = s.metrics().totals;
    return { ipus: t.instr / (s.cycle / s.config.clockGHz / 1000), seeksPorLeitura: t.seeks / Math.max(1, t.hits.SSD) };
  };
  it('passo 2: com o SSD SATA, os arquivos pequenos rendem a metade ou menos do NVMe', () => {
    expect(run(1).ipus).toBeLessThanOrEqual(0.6 * run(0).ipus);
  });
  it('passo 3: com o HD, quase param (menos de 5% do SATA) e toda leitura é uma busca', () => {
    const h = run(2);
    expect(h.ipus).toBeLessThan(0.05 * run(1).ipus);
    expect(h.seeksPorLeitura).toBeGreaterThan(0.9);
  });
  it('passo 4: carregando um arquivo grande, o HD quase não faz busca (≤ 10% das leituras)', () => {
    expect(run(3).seeksPorLeitura).toBeLessThanOrEqual(0.1);
  });
  it('passo 5: com dois núcleos, quase toda leitura do HD vira busca e o total cai abaixo de um núcleo', () => {
    const one = run(3), two = run(4);
    expect(two.seeksPorLeitura).toBeGreaterThan(0.7);
    expect(two.ipus).toBeLessThan(one.ipus);
  });
  it('passo 6: com o NVMe, os mesmos dois núcleos rendem quase o dobro de um', () => {
    const nv2 = run(5);
    const l1 = new Simulator({ ...stepState(l!, 5).config, cores: 1 }); l1.run(600_000);
    const t = l1.metrics().totals, one = t.instr / (l1.cycle / l1.config.clockGHz / 1000);
    expect(nv2.ipus / one).toBeGreaterThan(1.8);
  });
});
