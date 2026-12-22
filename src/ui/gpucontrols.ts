/* gpucontrols.ts — a ficha técnica da placa de vídeo (prancha 3) e a faixa de métricas dela.
   Cada controle é um item da caixa de uma placa real: CUDA cores, clock, tipo de memória,
   barramento, capacidade dos chips, PCIe. A coluna da direita mostra a consequência na unidade real. */
import {
  GPU_PRESETS, GPU_WORKLOADS, GPU_WORKLOAD_IDS, MEM_TYPES, MEM_TYPE_IDS, CUDA_OPTIONS, BUS_OPTIONS, PCIE_LANE_GBS, CORES_PER_SM,
  type GpuSim, type GpuConfig, type GpuWorkloadId, type MemType, type PcieGen, type PcieLanes,
} from '../sim/gpu';
import { gpuWatts } from '../sim/power';
import { COLORS, GDDR, PCIE, num } from './theme';

const $ = <T extends HTMLElement = HTMLElement>(id: string): T => {
  const el = document.getElementById(id);
  if (!el) throw new Error(`#${id} não existe`);
  return el as T;
};
function fill(sel: HTMLSelectElement, items: Array<[string, string]>): void {
  sel.replaceChildren(...items.map(([v, t]) => { const o = document.createElement('option'); o.value = v; o.textContent = t; return o; }));
}

export interface GpuControls { sync(): void }

export function createGpuControls(gpu: GpuSim, apply: (p: Partial<GpuConfig>) => void): GpuControls {
  const preset = $<HTMLSelectElement>('g-preset'), wl = $<HTMLSelectElement>('g-workload');
  const cores = $<HTMLSelectElement>('g-cores'), clock = $<HTMLInputElement>('g-clock');
  const mem = $<HTMLSelectElement>('g-mem'), bus = $<HTMLSelectElement>('g-bus'), chip = $<HTMLSelectElement>('g-chip');
  const gen = $<HTMLSelectElement>('g-gen'), lanes = $<HTMLSelectElement>('g-lanes'), slot = $<HTMLSelectElement>('g-slot');

  fill(preset, [['', 'personalizada'], ...GPU_PRESETS.map(p => [p.id, p.nome] as [string, string])]);
  fill(wl, GPU_WORKLOAD_IDS.map(k => [k, GPU_WORKLOADS[k].nome]));
  fill(cores, CUDA_OPTIONS.map(n => [String(n), num(n)]));
  fill(mem, MEM_TYPE_IDS.map(k => [k, MEM_TYPES[k].nome]));
  fill(bus, BUS_OPTIONS.map(n => [String(n), n + ' bits']));
  fill(chip, [['0.5', '0,5 GB'], ['1', '1 GB'], ['2', '2 GB'], ['4', '4 GB (dois chips por canal)']]);
  fill(gen, [['3', 'PCIe 3.0'], ['4', 'PCIe 4.0'], ['5', 'PCIe 5.0']]);
  fill(lanes, [['4', '×4'], ['8', '×8'], ['16', '×16']]);
  fill(slot, [['3', 'PCIe 3.0'], ['4', 'PCIe 4.0'], ['5', 'PCIe 5.0']]);

  /** a configuração atual bate com algum modelo pronto? */
  function matchPreset(): string {
    const c = gpu.config;
    const p = GPU_PRESETS.find(p => (Object.keys(p.config) as Array<keyof GpuConfig>).every(k => c[k] === p.config[k]));
    return p ? p.id : '';
  }

  function sync(): void {
    const c = gpu.config, d = gpu.derived(), mt = MEM_TYPES[c.memType];
    preset.value = matchPreset();
    wl.value = c.workload; $('g-workload-desc').textContent = GPU_WORKLOADS[c.workload].desc;
    if (![...cores.options].some(o => o.value === String(c.cudaCores))) { const o = document.createElement('option'); o.value = String(c.cudaCores); o.textContent = num(c.cudaCores); cores.appendChild(o); }
    cores.value = String(c.cudaCores); $('g-cores-v').textContent = `${d.sms} SMs × ${CORES_PER_SM}`;
    clock.value = String(c.clockGHz); $('g-clock-v').textContent = c.clockGHz.toFixed(2).replace('.', ',') + ' GHz';
    mem.value = c.memType; $('g-mem-v').textContent = `${num(d.gbps, d.gbps % 1 ? 1 : 0)} Gbps/fio`;
    bus.value = String(c.busBits); $('g-bus-v').textContent = `${d.chips} chips de ${mt.bitsPorChip}`;
    chip.value = String(c.chipGB); $('g-chip-v').textContent = `${num(d.vramGB, d.vramGB % 1 ? 1 : 0)} GB total`;
    gen.value = String(c.pcieGen); $('g-gen-v').textContent = `${num(PCIE_LANE_GBS[c.pcieGen], 2)} GB/s/lane`;
    lanes.value = String(c.pcieLanes); $('g-lanes-v').textContent = `${num(d.pcieGBs, 1)} GB/s`;
    slot.value = String(c.slotGen); $('g-slot-v').textContent = c.slotGen < c.pcieGen ? `link em ${c.slotGen}.0` : `link em ${d.pcieGenEf}.0`;
  }

  preset.addEventListener('change', () => { const p = GPU_PRESETS.find(x => x.id === preset.value); if (p) apply({ gbps: undefined, ...p.config }); });
  wl.addEventListener('change', () => apply({ workload: wl.value as GpuWorkloadId }));
  cores.addEventListener('change', () => apply({ cudaCores: +cores.value }));
  clock.addEventListener('input', () => { $('g-clock-v').textContent = (+clock.value).toFixed(2).replace('.', ',') + ' GHz'; });
  clock.addEventListener('change', () => apply({ clockGHz: +clock.value }));
  mem.addEventListener('change', () => apply({ memType: mem.value as MemType, gbps: undefined }));
  bus.addEventListener('change', () => apply({ busBits: +bus.value }));
  chip.addEventListener('change', () => apply({ chipGB: +chip.value as GpuConfig['chipGB'] }));
  gen.addEventListener('change', () => apply({ pcieGen: +gen.value as PcieGen }));
  lanes.addEventListener('change', () => apply({ pcieLanes: +lanes.value as PcieLanes }));
  slot.addEventListener('change', () => apply({ slotGen: +slot.value as PcieGen }));
  sync();
  return { sync };
}

const shown = new Map<string, number>();
function tween(id: string, v: number): number {
  const cur = shown.get(id);
  const next = cur == null || Math.abs(v - cur) > Math.max(4, Math.abs(v) * 0.8) ? v : cur + (v - cur) * 0.28;
  shown.set(id, next);
  return next;
}
export function resetGpuTweens(): void { shown.clear(); }

const NECK = { calculo: 'cálculo', memoria: 'memória', pcie: 'PCIe' } as const;

export function renderGpuMetrics(gpu: GpuSim): void {
  const c = gpu.config, d = gpu.derived(), wl = GPU_WORKLOADS[c.workload];
  const rate = tween('rate', d.porSegundo);
  $('g-rate').textContent = rate >= 100 ? num(rate) : num(rate, 1);
  $('g-rate-l').textContent = `${wl.unidade} por segundo (${wl.unidadeCurta})`;
  $('g-neck').textContent = NECK[d.gargalo];
  $('g-band').textContent = `${num(d.memGBs)} GB/s`;
  $('g-watts').textContent = `${num(tween('w', gpuWatts(c, d).medio))} W`;
  const rows: Array<[string, number, number, string, boolean]> = [
    ['Cálculo nos SMs', d.occ.sm, d.tCompute, COLORS.L1, d.gargalo === 'calculo'],
    ['Leitura da VRAM', d.occ.mem, d.tMem, GDDR, d.gargalo === 'memoria'],
    ['Vinda pelo PCIe', d.occ.pcie, d.tPcie, PCIE, d.gargalo === 'pcie'],
  ];
  const box = $('g-occ');
  box.replaceChildren(...rows.flatMap(([label, occ, ms, color, neck]) => {
    const l = document.createElement('span'); l.textContent = label + (neck ? ' (gargalo)' : ''); if (neck) l.className = 'neck';
    const track = document.createElement('div'); track.className = 'track';
    const f = document.createElement('div'); f.className = 'fill'; f.style.width = Math.min(100, occ * 100) + '%'; f.style.background = color; track.appendChild(f);
    const n = document.createElement('span'); n.className = 'num'; n.textContent = `${num(ms, ms < 10 ? 2 : 1)} ms`;
    return [l, track, n];
  }));
  const spill = d.spillGB > 0 ? ` Não coube na VRAM: ${num(wl.assetsGB - d.vramGB, 1)} GB moram na RAM do PC e ${num(d.spillGB, 2)} GB por ${wl.unidade.replace(/s$/, '')} vêm pelo PCIe.` : ` Cabe na VRAM: a carga precisa de ${num(wl.assetsGB, 1)} GB e a placa tem ${num(d.vramGB, d.vramGB % 1 ? 1 : 0)} GB.`;
  $('g-facts').textContent = `Cada ${wl.unidade.replace(/s$/, '')} leva ${num(d.tUnit, d.tUnit < 10 ? 2 : 1)} ms: o maior dos três tempos acima, porque as três coisas acontecem ao mesmo tempo e a mais lenta segura as outras. ${num(d.tflops, 1)} TFLOPS de cálculo.${spill}`;
}
