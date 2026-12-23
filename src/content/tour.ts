/* tour.ts — o que o cartão de cada peça diz no modo Explorar.
   Curto de propósito: é a versão para mostrar a alguém, sem números soltos. Uma frase do que a peça é,
   um exemplo do dia a dia e uma linha "agora" com o que a simulação está fazendo de fato.
   Os textos completos (os sete itens do §7 do brief) continuam na visualização técnica. */
import { STORAGE, type Simulator } from '../sim/engine';
import { GPU_WORKLOADS, type GpuSim } from '../sim/gpu';
import { cableWatts, type PowerReport } from '../sim/power';

export type PieceId =
  | 'monitor' | 'placa-mae' | 'processador' | 'ram' | 'placa-de-video' | 'fonte'
  | 'nvme' | 'ssd-sata' | 'hd' | 'ventoinhas' | 'cabos';

/** os inspetores 3D que um cartão pode abrir */
export type TourInspector = 'ram' | 'cpu' | 'gpu' | 'nvme' | 'sata' | 'hdd' | 'psu';

export interface TourCtx { sim: Simulator; gpu: GpuSim; report: PowerReport }

export interface TourPiece {
  nome: string;
  /** o que a peça é, em até 300 caracteres */
  frase: string;
  /** um exemplo do dia a dia */
  diaADia: string;
  /** o que a simulação está fazendo nela agora */
  agora(c: TourCtx): string;
  inspector?: TourInspector;
  /** onde ela aparece na visualização técnica: a prancha e a peça a selecionar */
  tecnica: { view: 'pc' | 'cpu' | 'gpu'; kind: string };
}

/** quadros que o monitor consegue mostrar: no máximo a taxa de atualização dele */
export const monitorRate = (porSegundo: number, hz = 60): number => Math.min(porSegundo, hz);

const n0 = (v: number): string => Math.round(v).toLocaleString('pt-BR');
const pct = (v: number): string => Math.round(v * 100) + '%';
const W = (v: number): string => `${n0(v)} W`;

function disco(id: 'nvme' | 'sata' | 'hdd') {
  return (c: TourCtx): string => {
    const st = STORAGE[id], uso = c.sim.config.storage;
    if (uso !== id) return `Parado: o disco que o computador está usando agora é o ${STORAGE[uso].nome}. Dá para trocar na visualização técnica.`;
    const m = c.sim.metrics();
    const base = `Em uso: ${pct(m.hitRate.SSD)} das leituras recentes do processador tiveram de vir até aqui, gastando ${W(c.report.partes.armazenamento)}.`;
    return id === 'hdd' ? `${base} O braço já se moveu ${n0(m.totals.seeks)} vezes.` : `${base} ${st.realNs} por leitura.`;
  };
}

export const TOUR_PIECES: Record<PieceId, TourPiece> = {
  monitor: {
    nome: 'Monitor',
    frase: 'Mostra as imagens que a placa de vídeo desenha. Ele troca a imagem um número fixo de vezes por segundo (60 Hz é o comum): se a placa faz mais quadros que isso, o excesso nem aparece.',
    diaADia: 'É como um projetor de cinema: o filme pode ter mais fotos, mas o projetor só passa uma por vez, no ritmo dele.',
    agora(c) {
      const d = c.gpu.derived(), wl = GPU_WORKLOADS[c.gpu.config.workload];
      if (wl.unidadeCurta !== 'fps') return `Na tela: ${wl.nome.toLowerCase()}, ${n0(d.porSegundo)} ${wl.unidadeCurta}. O monitor de 60 Hz mostra o andamento.`;
      const fps = d.porSegundo, mostra = monitorRate(fps);
      return fps >= 60
        ? `A placa de vídeo faz ${n0(fps)} quadros por segundo; o monitor de 60 Hz mostra ${n0(mostra)} deles.`
        : `A placa de vídeo faz só ${n0(fps)} quadros por segundo, menos que os 60 que o monitor consegue mostrar: a imagem engasga.`;
    },
    tecnica: { view: 'gpu', kind: 'gpucarga' },
  },
  'placa-mae': {
    nome: 'Placa-mãe',
    frase: 'A placa grande onde tudo se encaixa. Ela não calcula nada: é a rede de estradas (trilhas de cobre) que liga o processador à memória, à placa de vídeo e aos discos, e distribui a energia da fonte.',
    diaADia: 'É o mapa de ruas de uma cidade: as casas são as peças, e a placa-mãe decide quem fica perto de quem.',
    agora(c) {
      return `Ligando o processador a um ${STORAGE[c.sim.config.storage].nome} e a placa de vídeo por PCIe ${c.gpu.derived().pcieGenEf}.0 ×${c.gpu.config.pcieLanes}. Ela mesma gasta uns ${W(c.report.partes.placa)}.`;
    },
    tecnica: { view: 'pc', kind: 'board' },
  },
  processador: {
    nome: 'Processador (debaixo do cooler)',
    frase: 'O cérebro que executa os programas, uma instrução depois da outra, bilhões por segundo. Ele fica escondido debaixo do cooler, o bloco de metal com ventoinha que tira o calor dele.',
    diaADia: 'É um cozinheiro muito rápido: o problema quase nunca é a velocidade das mãos, é esperar os ingredientes chegarem da despensa (a memória).',
    agora(c) {
      const cf = c.sim.config, m = c.sim.metrics();
      return `${cf.cores} ${cf.cores > 1 ? 'núcleos' : 'núcleo'} a ${cf.clockGHz.toLocaleString('pt-BR')} GHz: ${pct(m.utilization)} do tempo calculando e ${pct(m.waitFraction)} esperando a memória.`;
    },
    inspector: 'cpu',
    tecnica: { view: 'cpu', kind: 'core' },
  },
  ram: {
    nome: 'Memória RAM',
    frase: 'Guarda os programas e os dados que estão em uso agora. É muito mais rápida que o disco, mas esquece tudo quando o computador desliga. Quando ela enche, o computador começa a usar o disco e fica lento.',
    diaADia: 'É a mesa de trabalho: o que está em cima dela você pega na hora; o que está no armário (o disco) dá trabalho buscar.',
    agora(c) {
      const m = c.sim.metrics();
      const ram = m.hitRate.RAM < 0.01 && m.hitRate.RAM > 0 ? 'menos de 1%' : pct(m.hitRate.RAM);
      return `${ram} dos dados que o processador pediu vieram da RAM; quase todo o resto já estava nas caches, dentro do próprio processador.`;
    },
    inspector: 'ram',
    tecnica: { view: 'cpu', kind: 'ram' },
  },
  'placa-de-video': {
    nome: 'Placa de vídeo',
    frase: 'Um segundo computador, especializado em fazer a mesma conta milhares de vezes ao mesmo tempo: os pixels de um jogo, as contas de uma IA. Tem o próprio chip (GPU), a própria memória (VRAM) e ventoinhas.',
    diaADia: 'Se o processador é um cozinheiro genial, a placa de vídeo é um refeitório com milhares de ajudantes, cada um descascando uma batata.',
    agora(c) {
      const d = c.gpu.derived(), wl = GPU_WORKLOADS[c.gpu.config.workload];
      const quem = d.gargalo === 'calculo' ? 'o cálculo' : d.gargalo === 'memoria' ? 'a memória de vídeo' : 'a ligação com a placa-mãe (PCIe)';
      return `${wl.nome}: ${n0(d.porSegundo)} ${wl.unidadeCurta}, gastando ${W(c.report.partes.gpu)}. Quem limita agora é ${quem}.`;
    },
    inspector: 'gpu',
    tecnica: { view: 'gpu', kind: 'gpu' },
  },
  fonte: {
    nome: 'Fonte de alimentação',
    frase: 'Transforma a energia da tomada (alternada, 127 ou 220 V) na energia contínua e baixa (12, 5 e 3,3 V) que as peças usam. Uma parte vira calor. Se as peças pedem mais do que ela aguenta, ela se desliga para se proteger.',
    diaADia: 'É o carregador do celular, só que bem maior e com vários cabos, um para cada peça.',
    agora(c) {
      const r = c.report;
      if (r.estado === 'desarmou') return `A proteção desligou tudo: as peças pedem ${W(r.dc)} e a fonte é de ${W(r.capacidade)}.`;
      return `As peças pedem ${W(r.dc)} de uma fonte de ${W(r.capacidade)}; da tomada saem ${W(r.tomada)}, e ${W(r.calor)} viram calor dentro dela.`;
    },
    inspector: 'psu',
    tecnica: { view: 'pc', kind: 'psu' },
  },
  nvme: {
    nome: 'SSD NVMe',
    frase: 'O disco moderno: um pente pequeno encaixado direto na placa-mãe, sem partes móveis, que fala com o processador pela mesma estrada rápida da placa de vídeo (PCIe). É onde os arquivos ficam guardados quando o PC desliga.',
    diaADia: 'É um armário com gavetas que abrem sozinhas: qualquer gaveta, na mesma hora.',
    agora: disco('nvme'),
    inspector: 'nvme',
    tecnica: { view: 'pc', kind: 'storage-nvme' },
  },
  'ssd-sata': {
    nome: 'SSD SATA',
    frase: 'Também é um SSD, sem partes móveis, mas no formato antigo de 2,5 polegadas e ligado por cabo SATA, uma estrada mais estreita. Bem mais rápido que um HD, mais lento que o NVMe.',
    diaADia: 'O mesmo armário de gavetas rápidas, mas atrás de uma porta estreita: passa uma caixa por vez.',
    agora: disco('sata'),
    inspector: 'sata',
    tecnica: { view: 'pc', kind: 'storage-sata' },
  },
  hd: {
    nome: 'HD (disco rígido)',
    frase: 'Pratos de metal girando a 7200 voltas por minuto e um braço com uma cabeça de leitura. Para ler um arquivo espalhado, o braço precisa se mover: cada movimento custa milissegundos, uma eternidade para o processador.',
    diaADia: 'É um toca-discos: tocar a faixa seguinte é rápido; pular para outra música exige levantar a agulha e procurar.',
    agora: disco('hdd'),
    inspector: 'hdd',
    tecnica: { view: 'pc', kind: 'storage-hdd' },
  },
  ventoinhas: {
    nome: 'Ventoinhas do gabinete',
    frase: 'Toda a energia que o computador usa acaba virando calor. As ventoinhas da frente puxam ar frio, as de trás e de cima empurram o ar quente para fora. Aqui elas giram mais rápido quando o PC gasta mais.',
    diaADia: 'É o exaustor da cozinha: quanto mais panelas no fogo, mais forte ele precisa puxar.',
    agora(c) {
      return `O computador inteiro está gastando ${W(c.report.dc)}, e praticamente tudo isso vira calor que precisa sair do gabinete.`;
    },
    tecnica: { view: 'pc', kind: 'energia' },
  },
  cabos: {
    nome: 'Cabos de energia',
    frase: 'Saem da fonte e levam energia a cada peça: o cabo grande de 24 pinos alimenta a placa-mãe, o de 8 pinos no alto alimenta o processador, e o da placa de vídeo leva a maior parte da energia do PC. O brilho anda mais rápido quando passa mais energia.',
    diaADia: 'São os canos de água de uma casa: o chuveiro (a placa de vídeo) precisa de um cano mais grosso que a torneira.',
    agora(c) {
      const w = cableWatts(c.report, c.sim.config.storage);
      return `${W(w.eps)} pelo cabo do processador, ${W(w.pcie)} pelo cabo da placa de vídeo e ${W(w.atx)} pelo cabo da placa-mãe.`;
    },
    tecnica: { view: 'pc', kind: 'cable' },
  },
};

export const PIECE_IDS = Object.keys(TOUR_PIECES) as PieceId[];
