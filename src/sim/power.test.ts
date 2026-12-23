/* power.test.ts — energia e fonte. Codificam a lição "A fonte aguenta?". */
import { describe, it, expect } from 'vitest';
import { Simulator, type ConfigPatch } from './engine';
import { GpuSim, GPU_PRESETS, type GpuConfig } from './gpu';
import { STORAGE } from './storage';
import { cpuWatts, gpuWatts, gpuMaxWatts, eficiencia, powerReport, Psu, conectoresGpu, cableWatts } from './power';
import { LESSONS, stepState } from '../content/lessons';
import { DEFAULT_GPU } from './gpu';

const preset = (id: string): Partial<GpuConfig> => GPU_PRESETS.find(x => x.id === id)!.config;
function cpuAfter(cfg: ConfigPatch, n = 60_000): Simulator {
  const s = new Simulator({ cores: 4, smt: false, workload: 'calculo', ...cfg });
  s.run(n);
  return s;
}

describe('processador', () => {
  it('4 núcleos ocupados: 3 → 5 GHz aumenta os watts em mais de 67% (mais que o clock)', () => {
    const a = cpuAfter({ clockGHz: 3 }), b = cpuAfter({ clockGHz: 5 });
    const wa = cpuWatts(a.config, a.metrics()), wb = cpuWatts(b.config, b.metrics());
    expect(wb / wa - 1).toBeGreaterThan(0.67);
  });
  it('núcleo esperando a memória gasta menos que núcleo calculando', () => {
    const calc = cpuAfter({ workload: 'calculo' }), mem = cpuAfter({ workload: 'aleatorio' });
    expect(cpuWatts(mem.config, mem.metrics())).toBeLessThan(cpuWatts(calc.config, calc.metrics()));
  });
});

describe('placa de vídeo', () => {
  it('RTX 4090 no jogo em 4K gasta perto dos 450 W reais (entre 380 e 520)', () => {
    const g = new GpuSim({ ...preset('rtx4090'), workload: 'jogo4k' });
    const w = gpuWatts(g.config, g.derived());
    expect(w.medio).toBeGreaterThan(380); expect(w.medio).toBeLessThan(520);
    expect(w.pico).toBeGreaterThan(w.medio);
  });
  it('RTX 4060 no máximo fica perto dos 115 W reais (entre 90 e 140)', () => {
    const g = new GpuSim(preset('rtx4060'));
    const max = gpuMaxWatts(g.config);
    expect(max).toBeGreaterThan(90); expect(max).toBeLessThan(140);
  });
  it('conectores: 4090 usa 12V-2x6; 4060 usa 1 × 8 pinos; GT 1030 só o slot', () => {
    expect(conectoresGpu(gpuMaxWatts(new GpuSim(preset('rtx4090')).config))).toBe('12V-2x6 (até 600 W)');
    expect(conectoresGpu(gpuMaxWatts(new GpuSim(preset('rtx4060')).config))).toBe('1 × PCIe 8 pinos');
    expect(conectoresGpu(gpuMaxWatts(new GpuSim(preset('gt1030gddr5')).config))).toBe('só o slot (até 75 W)');
  });
});

describe('fonte', () => {
  it('eficiência máxima perto de 50% de carga', () => {
    expect(eficiencia(0.5)).toBeCloseTo(0.9, 5);
    expect(eficiencia(0.5)).toBeGreaterThan(eficiencia(0.2));
    expect(eficiencia(0.5)).toBeGreaterThan(eficiencia(1));
    expect(eficiencia(0.05)).toBeCloseTo(0.8, 5);
  });
  it('tomada = DC / eficiência; calor = tomada − DC', () => {
    const r = powerReport(cpuAfter({}), new GpuSim({}), 650);
    expect(r.tomada).toBeCloseTo(r.dc / eficiencia(r.carga), 5);
    expect(r.calor).toBeCloseTo(r.tomada - r.dc, 5);
    expect(r.carga).toBeCloseTo(r.dc / 650, 5);
  });
  it('RTX 4090 em 4K com fonte de 450 W desarma; com 850 W não', () => {
    const cpu = cpuAfter({}), gpu = new GpuSim({ ...preset('rtx4090'), workload: 'jogo4k' });
    expect(powerReport(cpu, gpu, 450).estado).toBe('desarmou');
    expect(powerReport(cpu, gpu, 850).estado).not.toBe('desarmou');
  });
  it('RTX 4060 com fonte de 450 W não desarma', () => {
    expect(powerReport(cpuAfter({}), new GpuSim({ ...preset('rtx4060'), workload: 'jogo1080' }), 450).estado).toBe('ok');
  });
  it('religar com a mesma sobrecarga desarma de novo; com fonte maior religa', () => {
    const cpu = cpuAfter({}), gpu = new GpuSim({ ...preset('rtx4090'), workload: 'jogo4k' });
    const psu = new Psu(450);
    psu.check(powerReport(cpu, gpu, 450));
    expect(psu.desarmada).toBe(true);
    expect(psu.motivo).toMatch(/W/);
    expect(psu.religar(powerReport(cpu, gpu, 450))).toBe(false);
    expect(psu.desarmada).toBe(true);
    psu.watts = 850;
    expect(psu.religar(powerReport(cpu, gpu, 850))).toBe(true);
    expect(psu.desarmada).toBe(false);
  });
  it('a soma das partes é o consumo DC', () => {
    const r = powerReport(cpuAfter({}), new GpuSim({}), 650);
    const p = r.partes;
    expect(p.cpu + p.gpu + p.ram + p.armazenamento + p.placa).toBeCloseTo(r.dc, 5);
  });
});

describe('armazenamento', () => {
  it('o HD gasta energia mesmo parado (o motor gira); NVMe ocioso gasta menos que HD ocioso', () => {
    expect(STORAGE.hdd.watts.idle).toBeGreaterThan(0);
    const idle = (id: 'nvme' | 'hdd') => {
      const s = new Simulator({ storage: id, ssdNs: STORAGE[id].ssdNs, workload: 'calculo' });
      s.run(30_000);
      return powerReport(s, new GpuSim({}), 650).partes.armazenamento;
    };
    expect(idle('nvme')).toBeLessThan(idle('hdd'));
  });
});

describe('cabos da fonte', () => {
  const sim = new Simulator({});
  sim.run(50_000);
  const r = powerReport(sim, new GpuSim(), 650);

  it('os quatro cabos somam o consumo contínuo das peças', () => {
    const w = cableWatts(r, 'nvme');
    expect(w.atx + w.eps + w.pcie + w.sata).toBeCloseTo(r.dc, 6);
  });

  it('o cabo SATA só carrega quando o disco em uso é SATA ou HD', () => {
    expect(cableWatts(r, 'nvme').sata).toBe(0);
    expect(cableWatts(r, 'hdd').sata).toBeCloseTo(r.partes.armazenamento, 6);
  });

  it('o slot PCIe entrega no máximo 66 W de 12 V; o resto da placa de vídeo vem pelo cabo', () => {
    const g = new GpuSim(); g.configure({ cudaCores: 16384, busBits: 384 });
    const big = powerReport(sim, g, 1200);
    const w = cableWatts(big, 'nvme');
    expect(w.pcie).toBeCloseTo(big.partes.gpu - 66, 6);
  });
});

/* ---------- lição "A fonte aguenta?" ---------- */
describe('lição "A fonte aguenta?"', () => {
  const l = LESSONS.find(x => x.titulo === 'A fonte aguenta?');
  const state = (i: number) => {
    if (!l) throw new Error('lição não existe');
    const st = stepState(l, i);
    const s = new Simulator(st.config); s.run(60_000);
    const g = new GpuSim(); g.configure({ ...DEFAULT_GPU, ...st.gpu });
    return { sim: s, r: powerReport(s, g, st.psu ?? 650) };
  };
  it('passo 1: RTX 4070, 4 núcleos a 3 GHz: cerca de 48 W no processador e 42% de carga numa fonte de 650 W', () => {
    const { r } = state(0);
    expect(r.partes.cpu).toBeCloseTo(48, 0); expect(r.carga).toBeCloseTo(0.42, 1); expect(r.estado).toBe('ok');
  });
  it('passo 2: a 5 GHz o desempenho sobe ~67% e o consumo do processador mais que dobra', () => {
    const a = state(0), b = state(1);
    expect(b.sim.metrics().instrPerUs / a.sim.metrics().instrPerUs).toBeCloseTo(5 / 3, 1);
    expect(b.r.partes.cpu / a.r.partes.cpu).toBeGreaterThan(2);
  });
  it('passo 3: RTX 4090 com 650 W: a média cabe (~89%), os picos não: aviso de limite', () => {
    const { r } = state(2);
    expect(r.carga).toBeCloseTo(0.89, 1); expect(r.estado).toBe('pico');
  });
  it('passo 4: com 550 W, desarma', () => { expect(state(3).r.estado).toBe('desarmou'); });
  it('passo 5: com 850 W funciona, ~68% de carga', () => { const { r } = state(4); expect(r.estado).toBe('ok'); expect(r.carga).toBeCloseTo(0.68, 1); });
  it('passo 6: com 1.200 W a tomada economiza menos de 10 W em relação à de 850 W', () => {
    const a = state(4).r, b = state(5).r;
    expect(a.tomada - b.tomada).toBeGreaterThan(0);
    expect(a.tomada - b.tomada).toBeLessThan(10);
  });
});
