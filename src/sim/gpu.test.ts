/* gpu.test.ts — efeitos didáticos da placa de vídeo. Se um destes quebrar, uma lição deixou de funcionar. */
import { describe, it, expect } from 'vitest';
import { GpuSim, deriveGpu, DEFAULT_GPU, GPU_PRESETS, type GpuConfig } from './gpu';

const d = (p: Partial<GpuConfig>) => deriveGpu({ ...DEFAULT_GPU, ...p });
const gain = (a: number, b: number) => b / a - 1;
const preset = (id: string): Partial<GpuConfig> => {
  const p = GPU_PRESETS.find(x => x.id === id);
  if (!p) throw new Error(id);
  return p.config;
};

describe('ficha técnica → números', () => {
  it('RTX 4070: 46 SMs, 29,4 TFLOPS, 504 GB/s, 6 chips, 12 GB, PCIe 31,5 GB/s', () => {
    const g = d({});
    expect(g.sms).toBe(46);
    expect(g.tflops).toBeCloseTo(29.44, 1);
    expect(g.memGBs).toBeCloseTo(504, 0);
    expect(g.chips).toBe(6);
    expect(g.vramGB).toBe(12);
    expect(g.pcieGBs).toBeCloseTo(31.5, 1);
  });
  it('192 bits = 6 chips de 32 bits; 128 = 4; 384 = 12; DDR4 em 64 bits = 4 chips de 16 bits', () => {
    expect(d({ busBits: 192 }).chips).toBe(6);
    expect(d({ busBits: 128 }).chips).toBe(4);
    expect(d({ busBits: 384 }).chips).toBe(12);
    expect(d({ memType: 'ddr4', busBits: 64 }).chips).toBe(4);
  });
  it('GT 1030: GDDR5 dá 48 GB/s e DDR4 dá 16,8 GB/s no mesmo barramento de 64 bits', () => {
    expect(d(preset('gt1030gddr5')).memGBs).toBeCloseTo(48, 0);
    expect(d(preset('gt1030ddr4')).memGBs).toBeCloseTo(16.8, 1);
  });
  it('PCIe: placa 4.0 ×8 num slot 3.0 roda em 3.0 (7,9 GB/s); slot 5.0 com placa 4.0 fica em 4.0', () => {
    const a = d({ pcieGen: 4, pcieLanes: 8, slotGen: 3 });
    expect(a.pcieGenEf).toBe(3);
    expect(a.pcieGBs).toBeCloseTo(7.88, 1);
    expect(d({ pcieGen: 4, slotGen: 5 }).pcieGenEf).toBe(4);
  });
  it('números plausíveis: RTX 4070 entre 120 e 250 fps em 1080p e entre 80 e 200 tokens/s', () => {
    const fps = d({ workload: 'jogo1080' }).porSegundo;
    const tok = d({ workload: 'llm' }).porSegundo;
    expect(fps).toBeGreaterThan(120); expect(fps).toBeLessThan(250);
    expect(tok).toBeGreaterThan(80); expect(tok).toBeLessThan(200);
  });
});

describe('o gargalo muda com a carga', () => {
  it('IA de texto: 128 → 192 bits aumenta tokens/s em ≥ 45%, e o gargalo é a memória', () => {
    const a = d({ workload: 'llm', busBits: 128 }), b = d({ workload: 'llm', busBits: 192 });
    expect(gain(a.porSegundo, b.porSegundo)).toBeGreaterThanOrEqual(0.45);
    expect(b.gargalo).toBe('memoria');
  });
  it('IA de texto: dobrar os CUDA cores muda tokens/s em < 5%', () => {
    const a = d({ workload: 'llm' }), b = d({ workload: 'llm', cudaCores: DEFAULT_GPU.cudaCores * 2 });
    expect(Math.abs(gain(a.porSegundo, b.porSegundo))).toBeLessThan(0.05);
  });
  it('renderização: dobrar os CUDA cores ganha ≥ 80%, e o gargalo é o cálculo', () => {
    const a = d({ workload: 'render' }), b = d({ workload: 'render', cudaCores: DEFAULT_GPU.cudaCores * 2 });
    expect(gain(a.porSegundo, b.porSegundo)).toBeGreaterThanOrEqual(0.8);
    expect(a.gargalo).toBe('calculo');
  });
  it('GDDR6 → DDR4 no mesmo barramento: a banda cai ≥ 5× e o jogo em 1080p perde ≥ 50%', () => {
    const a = d({ memType: 'gddr6', workload: 'jogo1080' }), b = d({ memType: 'ddr4', workload: 'jogo1080' });
    expect(a.memGBs / b.memGBs).toBeGreaterThanOrEqual(5);
    expect(gain(a.porSegundo, b.porSegundo)).toBeLessThanOrEqual(-0.5);
  });
  it('jogo em 1080p: PCIe ×16 → ×8 muda o fps em < 5%', () => {
    const a = d({ workload: 'jogo1080', pcieLanes: 16 }), b = d({ workload: 'jogo1080', pcieLanes: 8 });
    expect(Math.abs(gain(a.porSegundo, b.porSegundo))).toBeLessThan(0.05);
  });
  it('treino com dados vindos da RAM: PCIe ×16 → ×8 perde ≥ 30%, e o gargalo é o PCIe', () => {
    const a = d({ workload: 'treino', pcieLanes: 16 }), b = d({ workload: 'treino', pcieLanes: 8 });
    expect(gain(a.porSegundo, b.porSegundo)).toBeLessThanOrEqual(-0.3);
    expect(a.gargalo).toBe('pcie');
  });
});

describe('quando a VRAM acaba', () => {
  it('jogo em 4K: com 6 GB transborda e perde ≥ 50% contra 12 GB; com 12 GB não transborda', () => {
    const small = d({ workload: 'jogo4k', chipGB: 1 }), big = d({ workload: 'jogo4k', chipGB: 2 });
    expect(small.vramGB).toBe(6);
    expect(small.spillGB).toBeGreaterThan(0);
    expect(big.spillGB).toBe(0);
    expect(gain(big.porSegundo, small.porSegundo)).toBeLessThanOrEqual(-0.5);
  });
  it('o transbordo nunca é negativo, mesmo com VRAM de sobra', () => {
    expect(d({ workload: 'llm', busBits: 384, chipGB: 2 }).spillGB).toBe(0);
  });
});

describe('ocupação', () => {
  it('a parte que é o gargalo fica 100% ocupada; as outras, menos', () => {
    const g = d({ workload: 'llm' });
    expect(g.occ.mem).toBeCloseTo(1, 5);
    expect(g.occ.sm).toBeLessThan(1);
    expect(g.occ.pcie).toBeLessThan(1);
  });
});

describe('simulação no tempo', () => {
  it('step(1000 ms) conta as unidades de um segundo (±1)', () => {
    const s = new GpuSim({ workload: 'jogo1080' });
    for (let i = 0; i < 100; i++) s.step(10);
    expect(Math.abs(s.units - s.derived().porSegundo)).toBeLessThanOrEqual(1);
    expect(s.timeMs).toBeCloseTo(1000, 5);
  });
  it('configure() reinicia o tempo e as unidades', () => {
    const s = new GpuSim({});
    s.step(500);
    s.configure({ busBits: 128 });
    expect(s.units).toBe(0);
    expect(s.timeMs).toBe(0);
    expect(s.config.busBits).toBe(128);
  });
});
