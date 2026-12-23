/* gpu.ts — simulador da placa de vídeo (sem DOM; não importa nada de src/ui).

   Não é ciclo a ciclo como o processador: uma placa de vídeo é uma máquina de VAZÃO. Milhares de
   CUDA cores fazem a mesma conta em dados diferentes, e a pergunta é quantos quadros (ou tokens, ou
   lotes) por segundo saem. Cada unidade de trabalho precisa de três coisas, que acontecem ao mesmo
   tempo e se sobrepõem:
     cálculo  = TFLOP da unidade / TFLOPS da placa            (CUDA cores × 2 × clock)
     memória  = GB lidos da VRAM / banda da memória            (bits do barramento / 8 × Gbps por pino)
     PCIe     = (GB vindos da CPU + transbordo) / banda PCIe   (lanes × taxa por lane da geração)
   O tempo da unidade é o MAIOR dos três: o gargalo manda, os outros esperam. Isso é um modelo
   "roofline" simplificado, e é por isso que "192 bits" importa muito para uma carga e nada para outra.

   Transbordo: se os dados da carga (texturas, pesos do modelo) não cabem na VRAM, a parte que não coube
   mora na RAM do sistema e é buscada pelo PCIe toda vez que é usada. É a versão da placa de vídeo do
   "quando a RAM acaba" do processador. */

export type MemType = 'ddr4' | 'ddr5' | 'gddr5' | 'gddr6' | 'gddr6x' | 'gddr7';

export interface MemTypeInfo {
  nome: string;
  /** taxa por pino, Gbps (bilhões de bits por segundo em cada fio de dados) */
  gbps: number;
  /** largura de cada chip: GDDR tem 32 bits por chip; DDR, 16 */
  bitsPorChip: 16 | 32;
  /** consumo relativo por chip (GDDR6 = 1) */
  fatorEnergia: number;
}

export const MEM_TYPES: Record<MemType, MemTypeInfo> = {
  ddr4: { nome: 'DDR4', gbps: 3.2, bitsPorChip: 16, fatorEnergia: 0.4 },
  ddr5: { nome: 'DDR5', gbps: 6.4, bitsPorChip: 16, fatorEnergia: 0.45 },
  gddr5: { nome: 'GDDR5', gbps: 8, bitsPorChip: 32, fatorEnergia: 0.9 },
  gddr6: { nome: 'GDDR6', gbps: 17, bitsPorChip: 32, fatorEnergia: 1 },
  gddr6x: { nome: 'GDDR6X', gbps: 21, bitsPorChip: 32, fatorEnergia: 1.3 },
  gddr7: { nome: 'GDDR7', gbps: 28, bitsPorChip: 32, fatorEnergia: 1.1 },
};
export const MEM_TYPE_IDS = Object.keys(MEM_TYPES) as MemType[];

export type GpuWorkloadId = 'jogo1080' | 'jogo4k' | 'llm' | 'render' | 'treino';

export interface GpuWorkload {
  nome: string;
  /** nome da unidade de trabalho, no plural ("quadros") e a taxa curta ("fps") */
  unidade: string;
  unidadeCurta: string;
  /** trilhões de operações de ponto flutuante por unidade */
  tflop: number;
  /** GB lidos/escritos na VRAM por unidade */
  vramGB: number;
  /** GB que vêm da CPU pelo PCIe por unidade */
  uploadGB: number;
  /** GB que precisam caber na VRAM (texturas, pesos do modelo) */
  assetsGB: number;
  desc: string;
}

export const GPU_WORKLOADS: Record<GpuWorkloadId, GpuWorkload> = {
  jogo1080: {
    nome: 'Jogo em 1080p', unidade: 'quadros', unidadeCurta: 'fps',
    tflop: 0.15, vramGB: 2.2, uploadGB: 0.04, assetsGB: 6,
    desc: 'Cada quadro calcula a luz de 2 milhões de pixels e lê texturas da VRAM. Cálculo e memória pesam parecido.',
  },
  jogo4k: {
    nome: 'Jogo em 4K', unidade: 'quadros', unidadeCurta: 'fps',
    tflop: 0.42, vramGB: 6, uploadGB: 0.06, assetsGB: 10,
    desc: 'Quatro vezes mais pixels que 1080p e texturas maiores: precisa de 10 GB na VRAM.',
  },
  llm: {
    nome: 'IA conversando (modelo de 7 bilhões de parâmetros)', unidade: 'tokens', unidadeCurta: 'tokens/s',
    tflop: 0.014, vramGB: 3.9, uploadGB: 0.0001, assetsGB: 4.5,
    desc: 'Para gerar cada palavra o modelo lê todos os pesos da VRAM. Pouca conta, muita leitura: a banda da memória manda.',
  },
  render: {
    nome: 'Renderizar uma cena 3D', unidade: 'amostras', unidadeCurta: 'amostras/s',
    tflop: 1.0, vramGB: 1.0, uploadGB: 0.001, assetsGB: 3,
    desc: 'Traçado de raios: bilhões de contas por amostra e pouca memória. Os CUDA cores e o clock mandam.',
  },
  treino: {
    nome: 'Treinar IA com dados vindos da RAM', unidade: 'lotes', unidadeCurta: 'lotes/s',
    tflop: 0.3, vramGB: 1.5, uploadGB: 0.6, assetsGB: 6,
    desc: 'Cada lote de imagens sai da RAM do PC e atravessa o PCIe. Se a ponte é estreita, a placa espera.',
  },
};
export const GPU_WORKLOAD_IDS = Object.keys(GPU_WORKLOADS) as GpuWorkloadId[];

export type PcieGen = 3 | 4 | 5;
export type PcieLanes = 4 | 8 | 16;

/** GB/s por lane, em cada sentido, já descontada a codificação (128b/130b) */
export const PCIE_LANE_GBS: Record<PcieGen, number> = { 3: 0.985, 4: 1.969, 5: 3.938 };

export interface GpuConfig {
  /** CUDA cores (128 por SM) */
  cudaCores: number;
  /** clock de boost, GHz */
  clockGHz: number;
  memType: MemType;
  /** taxa por pino que sobrescreve a do tipo (placas reais variam) */
  gbps?: number;
  /** largura do barramento de memória, bits */
  busBits: number;
  /** capacidade de cada chip, GB */
  chipGB: 0.5 | 1 | 2 | 4;
  /** geração e lanes do PCIe da placa */
  pcieGen: PcieGen;
  pcieLanes: PcieLanes;
  /** geração do slot da placa-mãe (o link usa a menor das duas) */
  slotGen: PcieGen;
  workload: GpuWorkloadId;
}

/** RTX 4070 */
export const DEFAULT_GPU: GpuConfig = {
  cudaCores: 5888, clockGHz: 2.5, memType: 'gddr6x', busBits: 192, chipGB: 2,
  pcieGen: 4, pcieLanes: 16, slotGen: 4, workload: 'jogo1080',
};

export const CORES_PER_SM = 128;
export const CUDA_OPTIONS = [384, 1536, 2560, 3072, 4352, 5888, 7680, 9728, 16384] as const;
export const BUS_OPTIONS = [64, 96, 128, 192, 256, 320, 384] as const;

/** placas reais, para começar de um ponto conhecido */
export const GPU_PRESETS: Array<{ id: string; nome: string; config: Partial<GpuConfig> }> = [
  { id: 'rtx4060', nome: 'RTX 4060 (8 GB, 128 bits)', config: { cudaCores: 3072, clockGHz: 2.46, memType: 'gddr6', gbps: undefined, busBits: 128, chipGB: 2, pcieGen: 4, pcieLanes: 8 } },
  { id: 'rtx4070', nome: 'RTX 4070 (12 GB, 192 bits)', config: { cudaCores: 5888, clockGHz: 2.5, memType: 'gddr6x', gbps: undefined, busBits: 192, chipGB: 2, pcieGen: 4, pcieLanes: 16 } },
  { id: 'rtx4090', nome: 'RTX 4090 (24 GB, 384 bits)', config: { cudaCores: 16384, clockGHz: 2.52, memType: 'gddr6x', gbps: undefined, busBits: 384, chipGB: 2, pcieGen: 4, pcieLanes: 16 } },
  { id: 'gt1030gddr5', nome: 'GT 1030 GDDR5 (2 GB, 64 bits)', config: { cudaCores: 384, clockGHz: 1.47, memType: 'gddr5', gbps: 6, busBits: 64, chipGB: 1, pcieGen: 3, pcieLanes: 4 } },
  { id: 'gt1030ddr4', nome: 'GT 1030 DDR4 (2 GB, 64 bits)', config: { cudaCores: 384, clockGHz: 1.38, memType: 'ddr4', gbps: 2.1, busBits: 64, chipGB: 0.5, pcieGen: 3, pcieLanes: 4 } },
];

export type Gargalo = 'calculo' | 'memoria' | 'pcie';

export interface GpuDerived {
  sms: number;
  tflops: number;
  /** taxa por pino efetiva, Gbps */
  gbps: number;
  /** banda da memória, GB/s */
  memGBs: number;
  chips: number;
  vramGB: number;
  pcieGenEf: PcieGen;
  pcieGBs: number;
  /** GB por unidade buscados pelo PCIe porque não couberam na VRAM */
  spillGB: number;
  /** tempos por unidade, ms */
  tCompute: number;
  tMem: number;
  tPcie: number;
  tUnit: number;
  gargalo: Gargalo;
  /** fração do tempo em que cada parte trabalha (o gargalo = 1) */
  occ: { sm: number; mem: number; pcie: number };
  /** unidades por segundo */
  porSegundo: number;
}

export function deriveGpu(c: GpuConfig): GpuDerived {
  const wl = GPU_WORKLOADS[c.workload], mt = MEM_TYPES[c.memType];
  const sms = Math.max(1, Math.round(c.cudaCores / CORES_PER_SM));
  const tflops = (c.cudaCores * 2 * c.clockGHz) / 1000;
  const gbps = c.gbps ?? mt.gbps;
  const memGBs = (c.busBits / 8) * gbps;
  const chips = Math.max(1, Math.round(c.busBits / mt.bitsPorChip));
  const vramGB = chips * c.chipGB;
  const pcieGenEf = Math.min(c.pcieGen, c.slotGen) as PcieGen;
  const pcieGBs = c.pcieLanes * PCIE_LANE_GBS[pcieGenEf];
  const excess = Math.max(0, wl.assetsGB - vramGB);
  const spillGB = excess > 0 ? wl.vramGB * (excess / wl.assetsGB) : 0;
  const tCompute = (wl.tflop / tflops) * 1000;
  const tMem = (wl.vramGB / memGBs) * 1000;
  const tPcie = ((wl.uploadGB + spillGB) / pcieGBs) * 1000;
  const tUnit = Math.max(tCompute, tMem, tPcie);
  const gargalo: Gargalo = tUnit === tCompute ? 'calculo' : tUnit === tMem ? 'memoria' : 'pcie';
  return {
    sms, tflops, gbps, memGBs, chips, vramGB, pcieGenEf, pcieGBs, spillGB,
    tCompute, tMem, tPcie, tUnit, gargalo,
    occ: { sm: tCompute / tUnit, mem: tMem / tUnit, pcie: tPcie / tUnit },
    porSegundo: 1000 / tUnit,
  };
}

export class GpuSim {
  config: GpuConfig;
  /** tempo simulado, ms */
  timeMs = 0;
  /** unidades de trabalho concluídas (fração incluída) */
  units = 0;
  private cache: GpuDerived;

  constructor(p?: Partial<GpuConfig>) {
    this.config = { ...DEFAULT_GPU, ...(p ?? {}) };
    this.cache = deriveGpu(this.config);
  }

  get workload(): GpuWorkload { return GPU_WORKLOADS[this.config.workload]; }

  derived(): GpuDerived { return this.cache; }

  /** fração da unidade atual já feita (0..1), para a planta mostrar o quadro andando */
  get progress(): number { return this.units - Math.floor(this.units); }

  reset(): void { this.timeMs = 0; this.units = 0; this.cache = deriveGpu(this.config); }

  configure(p: Partial<GpuConfig>): void { Object.assign(this.config, p); this.reset(); }

  /** avança `ms` milissegundos simulados */
  step(ms: number): void {
    if (!(ms > 0)) return;
    this.timeMs += ms;
    this.units += ms / this.cache.tUnit;
  }
}
