/* inspector3d.ts — o registro dos inspetores 3D: qual modelo, quais textos e o que mostrar
   "na simulação" para cada peça. Carregado sob demanda (import dinâmico) para o Three.js não
   pesar na abertura da página. O modal genérico está em three/modal.ts; cada modelo, em three/. */
import { RAM_PARTS } from '../content/ram3d';
import { CPU_PARTS } from '../content/cpu3d';
import { GPU_PARTS } from '../content/gpu3d';
import { HDD_PARTS, SATA_PARTS, NVME_PARTS } from '../content/storage3d';
import { PSU_PARTS } from '../content/psu3d';
import { STORAGE, type Simulator } from '../sim/engine';
import { GPU_WORKLOADS, MEM_TYPES, type GpuSim } from '../sim/gpu';
import { eficiencia, type PowerReport } from '../sim/power';
import { fmtBytes } from './floorplan';
import { openModal, type Spec } from './three/modal';
import { buildDimm } from './three/dimm';
import { buildCpu } from './three/cpu';
import { buildGpu } from './three/gpu';
import { buildHdd, buildSataSsd, buildNvme } from './three/storage';
import { buildPsu } from './three/psu';

/** 'storage' abre o disco em uso; 'nvme', 'sata' e 'hdd' abrem aquele disco (o tour mostra os três) */
export type InspectorKind = 'ram' | 'cpu' | 'gpu' | 'storage' | 'psu' | 'nvme' | 'sata' | 'hdd';
export const INSPECTOR_KINDS: InspectorKind[] = ['ram', 'cpu', 'gpu', 'storage', 'psu', 'nvme', 'sata', 'hdd'];

export interface InspectorContext { sim: Simulator; gpu: GpuSim; report: () => PowerReport }

const n0 = (v: number, d = 0): string => v.toLocaleString('pt-BR', { minimumFractionDigits: d, maximumFractionDigits: d });
const FLAT = { pulseSize: 0.035, targetY: 0.1, cam: [0.2, 0.55, 0.72] as [number, number, number], tilt: 0 };

function specFor(kind: InspectorKind, { sim, gpu, report }: InspectorContext): Spec {
  switch (kind) {
    case 'ram': return {
      titulo: 'Memória RAM · um pente DIMM',
      lead: 'O que a simulação chama de "RAM" é isto: uma placa com chips de memória que encaixa na placa-mãe. Passe o mouse ou clique numa parte.',
      parts: RAM_PARTS, build: () => buildDimm(), pulses: 14, pulseColor: 0x38bdf8, lineBase: 0xd9a066,
      pulseSize: 0.045, targetY: 0.25, cam: [0.2, 0.3, 0.93], tilt: -0.1,
      live() {
        const c = sim.config, m = sim.metrics();
        return `na simulação: ${c.ramLines} linhas (${fmtBytes(c.ramLines)}, escala reduzida) · ${c.ramNs} ns = ${sim.latencyFor('RAM')} ciclos a ${c.clockGHz.toFixed(1)} GHz
acessos recentes atendidos pela RAM: ${Math.round(m.hitRate.RAM * 100)}%
de verdade: 8 a 64 GB por pente · a latência é gasta dentro dos chips, não nas trilhas`;
      },
    };
    case 'cpu': return {
      titulo: 'Processador · o chip por dentro',
      lead: 'A tampa metálica está translúcida para você ver o die, o pedaço de silício onde tudo acontece. Passe o mouse ou clique numa parte.',
      parts: CPU_PARTS, build: () => buildCpu(sim.config.cores), pulses: 18, pulseColor: 0x7f77dd, lineBase: 0xa5a0ea, ...FLAT,
      live() {
        const c = sim.config, m = sim.metrics();
        return `na simulação: ${c.cores} núcleo${c.cores > 1 ? 's' : ''}${c.smt ? ' · SMT (2 threads cada)' : ''} · ${c.clockGHz.toFixed(1)} GHz
L3 ${fmtBytes(c.l3Lines)} compartilhada · L2 ${fmtBytes(c.l2Lines)} e L1 ${fmtBytes(c.l1Lines)} por núcleo
tempo executando: ${Math.round(m.utilization * 100)}% · esperando memória: ${Math.round(m.waitFraction * 100)}%`;
      },
    };
    case 'gpu': return {
      titulo: 'Placa de vídeo · com o cooler translúcido',
      lead: 'A placa da prancha 3, deitada: a GPU no centro, os chips de VRAM em volta (quantos a ficha técnica pede), o VRM, os contatos do PCIe e as ventoinhas. Passe o mouse ou clique numa parte.',
      parts: GPU_PARTS, build: () => buildGpu({ ...gpu.config }, () => report().partes.gpu), pulses: 26, pulseColor: 0xf0a060, lineBase: 0xd9a066,
      pulseSize: 0.06, targetY: 0.6, cam: [0.25, 0.6, 0.7], tilt: 0,
      live() {
        const c = gpu.config, d = gpu.derived(), mt = MEM_TYPES[c.memType], wl = GPU_WORKLOADS[c.workload];
        return `na simulação: ${d.sms} SMs (${n0(c.cudaCores)} CUDA cores) · ${d.chips} chips ${mt.nome} = ${c.busBits} bits, ${n0(d.memGBs)} GB/s
PCIe ${d.pcieGenEf}.0 ×${c.pcieLanes}: contatos com cobre só até o ×${c.pcieLanes}
${wl.nome}: ${n0(d.porSegundo, d.porSegundo < 100 ? 1 : 0)} ${wl.unidadeCurta} · ${n0(report().partes.gpu)} W (as ventoinhas giram conforme)`;
      },
    };
    case 'storage': case 'nvme': case 'sata': case 'hdd': {
      const st = kind === 'storage' ? sim.config.storage : kind;
      const live = () => {
        if (sim.config.storage !== st) return `na simulação: este disco não está em uso; o computador lê do ${STORAGE[sim.config.storage].nome}\nde verdade: ${STORAGE[st].realNs} por leitura · até ${n0(STORAGE[st].bandaMBs)} MB/s · ${STORAGE[st].interface}`;
        const m = sim.metrics(), t = m.totals;
        const seek = st === 'hdd' ? `\nbuscas desde o início: ${t.seeks} em ${t.hits.SSD} leituras · o braço salta a cada busca` : '';
        return `na simulação: ${STORAGE[st].nome} · ${STORAGE[st].interface}\nacessos recentes que chegaram ao disco: ${Math.round(m.hitRate.SSD * 100)}%${seek}\nde verdade: ${STORAGE[st].realNs} por leitura · até ${n0(STORAGE[st].bandaMBs)} MB/s`;
      };
      if (st === 'hdd') return {
        titulo: 'HD · aberto, com a tampa translúcida',
        lead: 'Pratos girando, o braço com a cabeça de leitura e o atuador. Quando a simulação faz uma busca, o braço salta para outra trilha. Passe o mouse ou clique numa parte.',
        parts: HDD_PARTS, build: () => buildHdd(sim), pulses: 8, pulseColor: 0xe24b4a, lineBase: 0xd9a066, ...FLAT, cam: [0.25, 0.65, 0.7], live,
      };
      if (st === 'sata') return {
        titulo: 'SSD SATA · 2,5 polegadas',
        lead: 'A carcaça está translúcida: por dentro há uma placa pequena com a controladora, a flash e a DRAM. Passe o mouse ou clique numa parte.',
        parts: SATA_PARTS, build: () => buildSataSsd(), pulses: 12, pulseColor: 0xe24b4a, lineBase: 0xd9a066, ...FLAT, live,
      };
      return {
        titulo: 'SSD NVMe · M.2 2280',
        lead: 'Um pente de 22 × 80 mm que encaixa direto na placa-mãe e fala com o processador pelo PCIe. Passe o mouse ou clique numa parte.',
        parts: NVME_PARTS, build: () => buildNvme(), pulses: 12, pulseColor: 0xe24b4a, lineBase: 0xd9a066, ...FLAT, pulseSize: 0.03, live,
      };
    }
    case 'psu': return {
      titulo: 'Fonte de alimentação · por dentro',
      lead: 'A caixa está translúcida. Os pulsos seguem o caminho da energia, da tomada até os cabos, e a ventoinha gira conforme a carga. Passe o mouse ou clique numa parte.',
      parts: PSU_PARTS, build: () => buildPsu(() => report().carga), pulses: 16, pulseColor: 0xe9a23b, lineBase: 0xe9a23b,
      pulseSize: 0.14, targetY: 0, cam: [0.85, 0.6, 0.4], tilt: 0,
      live() {
        const r = report();
        return `na simulação: fonte de ${n0(r.capacidade)} W com ${Math.round(r.carga * 100)}% de carga · ${Math.round(eficiencia(r.carga) * 100)}% de eficiência
peças: ${n0(r.dc)} W · tomada: ${n0(r.tomada)} W · calor dentro da fonte: ${n0(r.calor)} W
${r.estado === 'desarmou' ? 'desarmada pela proteção' : r.estado === 'pico' ? 'no limite: os picos passam da capacidade' : 'funcionando com folga'}`;
      },
    };
  }
}

export function openInspector(ctx: InspectorContext, kind: InspectorKind): void {
  openModal(specFor(kind, ctx));
}
