/* power.ts — energia de cada peça e a fonte que alimenta tudo (sem DOM).

   Consumo dinâmico de um chip ≈ capacitância × tensão² × frequência. E a tensão precisa subir para o
   clock subir (transistores mais rápidos precisam de mais "empurrão"), então o consumo cresce bem mais
   que o clock: de 3 para 5 GHz o clock sobe 67% e o consumo mais que dobra. É por isso que os últimos
   centenas de MHz custam tanto calor.

   A fonte converte a tomada (127/220 V alternada) em 12 V, 5 V e 3,3 V contínuos. Ela não é perfeita:
   uma parte vira calor, e a eficiência depende da carga (pico perto de 50%, curva 80 Plus Gold).
   Se o consumo contínuo passa da capacidade, ou um pico passa de 125% dela, a proteção (OPP/OCP)
   desliga o computador. */

import type { Config, Metrics, Simulator } from './engine';
import { STORAGE, type StorageId } from './storage';
import { MEM_TYPES, deriveGpu, type GpuConfig, type GpuDerived, type GpuSim } from './gpu';

// ---------------------------------------------------------------- processador
const vCpu = (f: number): number => 0.75 + 0.12 * f;

/** watts do processador a partir da configuração e da atividade recente */
export function cpuWatts(c: Config, m: Metrics): number {
  const a = Math.min(1, m.utilization + 0.3 * m.waitFraction);
  const scale = (c.clockGHz / 3) * Math.pow(vCpu(c.clockGHz) / vCpu(3), 2);
  return 8 + c.cores * (0.6 + 9.5 * a) * scale;
}

// ---------------------------------------------------------------- placa de vídeo
const vGpu = (f: number): number => 0.7 + 0.16 * f;
const GPU_IDLE = 12;

function gpuDyn(c: GpuConfig, sms: number, chips: number, occSm: number, occMem: number): number {
  const scale = (c.clockGHz / 2.5) * Math.pow(vGpu(c.clockGHz) / vGpu(2.5), 2);
  return 3.6 * sms * occSm * scale + chips * (0.5 + 2 * occMem) * MEM_TYPES[c.memType].fatorEnergia;
}

/** consumo médio e pico transitório (os picos duram milissegundos, quando um quadro começa) */
export function gpuWatts(c: GpuConfig, d: GpuDerived): { medio: number; pico: number } {
  const dyn = gpuDyn(c, d.sms, d.chips, d.occ.sm, d.occ.mem);
  return { medio: GPU_IDLE + dyn, pico: GPU_IDLE + 1.5 * dyn };
}

/** potência máxima da placa (tudo 100% ocupado): é o que define os conectores */
export function gpuMaxWatts(c: GpuConfig): number {
  const d = deriveGpu(c);
  return GPU_IDLE + gpuDyn(c, d.sms, d.chips, 1, 1);
}

/** conectores de energia que a placa precisa, além do slot (75 W) */
export function conectoresGpu(maxW: number): string {
  if (maxW <= 75) return 'só o slot (até 75 W)';
  if (maxW <= 225) return '1 × PCIe 8 pinos';
  if (maxW <= 375) return '2 × PCIe 8 pinos';
  return '12V-2x6 (até 600 W)';
}

// ---------------------------------------------------------------- fonte
export const PSU_SIZES = [350, 450, 550, 650, 750, 850, 1000, 1200] as const;

/** curva 80 Plus Gold: (fração da capacidade, eficiência) */
const CURVA: Array<[number, number]> = [[0, 0.8], [0.1, 0.8], [0.2, 0.87], [0.5, 0.9], [1, 0.87], [1.5, 0.83]];

/** eficiência da fonte para uma carga (0..1 da capacidade) */
export function eficiencia(carga: number): number {
  const x = Math.max(0, carga);
  for (let i = 1; i < CURVA.length; i++) {
    const [x0, y0] = CURVA[i - 1], [x1, y1] = CURVA[i];
    if (x <= x1) return y0 + ((x - x0) / (x1 - x0)) * (y1 - y0);
  }
  return CURVA[CURVA.length - 1][1];
}

export type PowerState = 'ok' | 'pico' | 'desarmou';

export interface PowerReport {
  /** watts DC de cada parte */
  partes: { cpu: number; gpu: number; ram: number; armazenamento: number; placa: number };
  /** consumo contínuo total (DC, saída da fonte) */
  dc: number;
  /** pico transitório (DC) */
  pico: number;
  /** consumo na tomada (entrada da fonte) */
  tomada: number;
  /** o que a fonte perde em calor */
  calor: number;
  /** fração da capacidade em uso (dc / capacidade) */
  carga: number;
  capacidade: number;
  /** potência máxima da placa de vídeo e os conectores que ela pede */
  gpuMax: number;
  conectoresGpu: string;
  estado: PowerState;
  motivo: string;
}

const PLACA_W = 25;
const fmtW = (w: number): string => Math.round(w) + ' W';

export function powerReport(cpu: Simulator, gpu: GpuSim, psuW: number): PowerReport {
  const m = cpu.metrics(), c = cpu.config, st = STORAGE[c.storage];
  const g = gpuWatts(gpu.config, gpu.derived());
  // armazenamento: ocioso, a não ser que a simulação tenha lido dele recentemente
  const ativo = m.window.hits.SSD > 0 ? Math.min(1, 0.3 + m.hitRate.SSD * 10) : 0;
  const armazenamento = st.watts.idle + (st.watts.ativo - st.watts.idle) * ativo;
  const ram = 4 + 2 * Math.min(1, (m.hitRate.RAM + m.hitRate.SSD) * 2);
  const partes = { cpu: cpuWatts(c, m), gpu: g.medio, ram, armazenamento, placa: PLACA_W };
  const dc = partes.cpu + partes.gpu + partes.ram + partes.armazenamento + partes.placa;
  const pico = dc - g.medio + g.pico;
  const carga = dc / psuW;
  const tomada = dc / eficiencia(carga);
  const gpuMax = gpuMaxWatts(gpu.config);
  let estado: PowerState = 'ok', motivo = '';
  if (dc > psuW) { estado = 'desarmou'; motivo = `O consumo contínuo (${fmtW(dc)}) passou da capacidade da fonte (${fmtW(psuW)}). A proteção contra sobrecarga desligou o computador.`; }
  else if (pico > 1.25 * psuW) { estado = 'desarmou'; motivo = `A média cabia (${fmtW(dc)}), mas um pico da placa de vídeo chegou a ${fmtW(pico)}, mais de 125% da fonte (${fmtW(psuW)}). A proteção desligou o computador no meio do jogo.`; }
  else if (pico > psuW) { estado = 'pico'; motivo = `Os picos (${fmtW(pico)}) passam da capacidade (${fmtW(psuW)}). Uma fonte boa aguenta picos curtos, mas está no limite.`; }
  return { partes, dc, pico, tomada, calor: tomada - dc, carga, capacidade: psuW, gpuMax, conectoresGpu: conectoresGpu(gpuMax), estado, motivo };
}

/** a fonte: guarda se a proteção desarmou e só religa se a configuração couber */
export class Psu {
  desarmada = false;
  motivo = '';
  constructor(public watts: number) {}
  check(r: PowerReport): void {
    if (!this.desarmada && r.estado === 'desarmou') { this.desarmada = true; this.motivo = r.motivo; }
  }
  /** tenta religar; devolve se ligou */
  religar(r: PowerReport): boolean {
    if (r.estado === 'desarmou') { this.desarmada = true; this.motivo = r.motivo; return false; }
    this.desarmada = false; this.motivo = '';
    return true;
  }
}

/** watts em cada cabo da fonte. O slot PCIe entrega até 75 W (66 W deles em 12 V); o resto
    da placa de vídeo vem pelo cabo PCIe. O NVMe se alimenta pela placa-mãe (cabo de 24 pinos). */
export function cableWatts(r: PowerReport, storage: StorageId): { atx: number; eps: number; pcie: number; sata: number } {
  const slot = Math.min(66, r.partes.gpu * 0.3);
  const disco = r.partes.armazenamento;
  return {
    eps: r.partes.cpu,
    pcie: r.partes.gpu - slot,
    atx: r.partes.placa + r.partes.ram + slot + (storage === 'nvme' ? disco : 0),
    sata: storage === 'nvme' ? 0 : disco,
  };
}
