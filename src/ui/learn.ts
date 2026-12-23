/* learn.ts — painel "Peça selecionada" (BRIEF §7) e lições guiadas (§8). */
import { WORKLOADS, STAGES, STAGE_NAMES, type Simulator, type ConfigPatch, type Level } from '../sim/engine';
import { CONTENT, type ComponentKind } from '../content/components';
import { LESSONS, stepState, type LessonView } from '../content/lessons';
import { fmtBytes, type DetailLevel } from './floorplan';
import { STORAGE } from '../sim/storage';
import { MEM_TYPES, GPU_WORKLOADS, PCIE_LANE_GBS, CORES_PER_SM, DEFAULT_GPU, type GpuSim, type GpuConfig } from '../sim/gpu';
import { eficiencia, cableWatts, type PowerReport } from '../sim/power';

/** chaves da prancha que falam de uma peça com outro nome */
const ALIAS: Record<string, string> = {
  m2: 'storage-nvme', 'sata-ssd': 'storage-sata', 'hdd-drive': 'storage-hdd', sata: 'storage-sata',
  'gpu-card': 'gpu', 'link:ram': 'dimm', 'link:gpu': 'pcie', 'link:nvme': 'storage-nvme',
  'link:dmi': 'chipset', 'link:sata': 'storage-sata',
};
/** peças da placa de vídeo e do PC: existem em qualquer configuração */
const ALWAYS = new Set(['storage-nvme', 'storage-sata', 'storage-hdd', 'gpu', 'sm', 'gpu-l2', 'memctl', 'gddr', 'membus', 'pcie',
  'gpucarga', 'gpuclock', 'psu', 'board', 'chipset', 'dimm', 'socket', 'cable', 'energia']);
const n0 = (v: number, d = 0): string => v.toLocaleString('pt-BR', { minimumFractionDigits: d, maximumFractionDigits: d });
const W = (v: number): string => n0(v) + ' W';
type Kind3d = 'ram' | 'cpu' | 'gpu' | 'storage' | 'psu';

const $ = (id: string): HTMLElement => {
  const el = document.getElementById(id);
  if (!el) throw new Error(`#${id} não existe`);
  return el;
};
const pct = (v: number): string => Math.round(v * 100) + '%';
const el = (tag: string, cls?: string, text?: string): HTMLElement => {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text != null) e.textContent = text;
  return e;
};

/** botão "ver em 3D" com um mini ícone da peça desenhado em SVG */
function make3dButton(kind: Kind3d, onClick: () => void): HTMLButtonElement {
  const b = document.createElement('button');
  b.className = 'btn-3d';
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', '0 0 18 14');
  svg.setAttribute('aria-hidden', 'true');
  const rect = (x: number, y: number, w: number, h: number, fill: string, rx = 0) => {
    const r = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
    r.setAttribute('x', String(x)); r.setAttribute('y', String(y));
    r.setAttribute('width', String(w)); r.setAttribute('height', String(h));
    r.setAttribute('fill', fill); if (rx) r.setAttribute('rx', String(rx));
    svg.appendChild(r);
  };
  if (kind === 'ram') {
    // pente de memória: placa, três chips e a fileira de contatos
    rect(1, 1, 16, 10, '#ffffff', 1.5);
    rect(3, 3, 3, 3, '#1b2430'); rect(7.5, 3, 3, 3, '#1b2430'); rect(12, 3, 3, 3, '#1b2430');
    rect(2, 9, 14, 1.5, '#ef9f27');
  } else if (kind === 'cpu') {
    // processador: pacote quadrado, die no meio e as perninhas nas bordas
    rect(4, 1, 10, 12, '#ffffff', 1.5);
    rect(6.5, 4, 5, 6, '#1d9e75', 0.5);
    for (let i = 0; i < 3; i++) { rect(1.5, 3 + i * 4, 2, 1.5, '#ef9f27'); rect(14.5, 3 + i * 4, 2, 1.5, '#ef9f27'); }
  } else if (kind === 'gpu') {
    // placa de vídeo: corpo escuro, duas ventoinhas e os contatos dourados
    rect(1, 2, 16, 8, '#2a2f36', 1.5);
    rect(3, 4, 4, 4, '#7d8893', 2); rect(9, 4, 4, 4, '#7d8893', 2);
    rect(4, 10.5, 9, 1.8, '#c8a24a');
  } else if (kind === 'storage') {
    // HD: caixa com o prato e o braço
    rect(2, 1, 14, 12, '#ffffff', 1.5);
    rect(4, 3, 8, 8, '#c4ccd2', 4);
    rect(12.5, 4, 1.5, 7, '#e24b4a');
  } else {
    // fonte: caixa com a grade da ventoinha
    rect(1, 2, 16, 10, '#2a2f36', 1.5);
    for (let i = 0; i < 3; i++) rect(4, 4 + i * 2.5, 7, 1, '#7d8893');
    rect(13, 4, 2, 6, '#1d9e75');
  }
  const LABEL: Record<Kind3d, string> = {
    ram: 'Ver a RAM em 3D', cpu: 'Ver o processador em 3D', gpu: 'Ver a placa de vídeo em 3D',
    storage: 'Ver o disco em 3D', psu: 'Ver a fonte em 3D',
  };
  b.append(svg, LABEL[kind]);
  b.addEventListener('click', onClick);
  return b;
}

export interface LearnPanel {
  /** seleciona uma peça e abre a aba "Peça selecionada" */
  select(key: string): void;
  /** atualiza o bloco "na simulação agora" da peça selecionada (chamar com as métricas) */
  tick(): void;
  /** re-renderiza o painel de detalhe após uma reconfiguração */
  refresh(): void;
}

export interface LearnDeps {
  apply(patch: ConfigPatch): void;
  /** fixa o nível de detalhe (sem reiniciar; o apply que vem em seguida reinicia) */
  setLevel(n: DetailLevel): void;
  setSpeed(v: number): void;
  setPlaying(p: boolean): void;
  /** abre o inspetor 3D de uma peça */
  open3d(kind: string): void;
  /** a placa de vídeo e o relatório de energia, para o "na simulação agora" das peças novas */
  gpu: GpuSim;
  report(): PowerReport;
  /** troca a prancha visível (a lição acontece na prancha dela) */
  setView(v: LessonView): void;
  /** reconfigura a placa de vídeo */
  applyGpu(p: Partial<GpuConfig>): void;
  /** troca a capacidade da fonte */
  setPsu(watts: number): void;
  /** troca o modo do topo: a lição acontece na visualização técnica; "outras lições" volta para a lista */
  setMode(m: 'tecnica' | 'licoes'): void;
}

export function createLearn(sim: Simulator, deps: LearnDeps): LearnPanel {
  let selected: string | null = null;
  let lesson: (typeof LESSONS)[number] | null = null;
  let stepIdx = 0;

  // ---------- abas ----------
  function showTab(which: 'lessons' | 'detail'): void {
    // a aba "Lição" só existe enquanto uma lição está aberta
    $('tab-lessons').hidden = !lesson;
    if (!lesson) which = 'detail';
    $('tab-lessons').setAttribute('aria-selected', String(which === 'lessons'));
    $('tab-detail').setAttribute('aria-selected', String(which === 'detail'));
    $('lessons').hidden = which !== 'lessons';
    $('detail').hidden = which !== 'detail';
  }
  $('tab-lessons').addEventListener('click', () => showTab('lessons'));
  $('tab-detail').addEventListener('click', () => showTab('detail'));

  // ---------- "na simulação agora" (gerado ao vivo) ----------
  function liveText(key: string): string {
    const c = sim.config, m = sim.metrics();
    // chaves sem índice (botões "?" da lateral) mostram o núcleo 0 / thread 0
    const parts = key.split(':');
    const kind = parts[0], ci = parts[1] ?? '0', ti = parts[2] ?? '0', ki = parts[3] ?? '0';
    const core = sim.cores[+ci] ?? sim.cores[0];
    const cyclesOf = (l: Level) => `${sim.latencyFor(l)} ciclos a ${c.clockGHz.toFixed(1)} GHz`;
    switch (kind as ComponentKind) {
      case 'ssd': return `latência: ${c.ssdNs} ns = ${cyclesOf('SSD')}\nacessos recentes que chegaram até aqui: ${pct(m.hitRate.SSD)}\ncada leitura traz uma página de ${c.pageLines} linhas para a RAM`;
      case 'ram': return `capacidade: ${c.ramLines} linhas (${fmtBytes(c.ramLines)}) · ${pct(sim.ram.count / c.ramLines)} ocupada\nlatência: ${c.ramNs} ns = ${cyclesOf('RAM')}\nacessos recentes atendidos aqui: ${pct(m.hitRate.RAM)}`;
      case 'l3': return `capacidade: ${c.l3Lines} linhas (${fmtBytes(c.l3Lines)}) · ${pct(sim.l3.count / c.l3Lines)} ocupada\nlatência: ${cyclesOf('L3')}\ncompartilhada por ${c.cores} núcleo${c.cores > 1 ? 's' : ''}\nacessos recentes atendidos aqui: ${pct(m.hitRate.L3)}`;
      case 'l2': return `núcleo ${ci} · capacidade: ${c.l2Lines} linhas (${fmtBytes(c.l2Lines)}) · ${pct(core.l2.count / c.l2Lines)} ocupada\nlatência: ${cyclesOf('L2')}\nacessos recentes atendidos aqui (todos os núcleos): ${pct(m.hitRate.L2)}`;
      case 'l1': return `núcleo ${ci} · capacidade: ${c.l1Lines} linhas (${fmtBytes(c.l1Lines)}) · ${pct(core.l1.count / c.l1Lines)} ocupada\nlatência: ${cyclesOf('L1')}\nacessos recentes atendidos aqui (todos os núcleos): ${pct(m.hitRate.L1)}`;
      case 'l1i': return `núcleo ${ci} · capacidade: ${c.l1iLines} linhas (${fmtBytes(c.l1iLines)}) · ${pct(core.l1i.count / c.l1iLines)} ocupada\ncódigo da carga atual: ${sim.workload.codeLines} linhas${sim.workload.codeLines > c.l1iLines ? ' (não cabe!)' : ' (cabe)'}\nbuscas de instrução atendidas aqui: ${pct(m.l1iHitRate)}`;
      case 'core': return `núcleo ${ci} · ${c.clockGHz.toFixed(1)} GHz · ${core.threads.length} thread${core.threads.length > 1 ? 's' : ''} de hardware\nciclos executando: ${core.busy} · esperando memória: ${core.wait} · ocioso: ${core.idle}\ninstruções concluídas: ${core.threads.reduce((a, t) => a + t.instr, 0)}`;
      case 'thread': {
        const th = core.threads[+ti] ?? core.threads[0];
        const estado = c.pipeline
          ? (th.task ? `${th.pipe.filter(Boolean).length} instruções no pipeline` : 'ociosa (sem tarefa de software)')
          : th.state === 'compute' ? 'executando' : th.state === 'wait' ? 'esperando a ' + th.lastLevel : 'ociosa (sem tarefa de software)';
        const task = th.task && c.scheduler ? `\nrodando a thread de software T${th.task.id} · fatia termina no ciclo ${th.sliceEnd.toLocaleString('pt-BR')}` : '';
        return `núcleo ${ci}, thread ${ti} · estado: ${estado}\ninstruções concluídas: ${th.instr}${th.lastAddr != null ? `\núltimo endereço pedido: ${th.lastAddr} (veio da ${th.lastLevel})` : ''}${task}`;
      }
      case 'stage': {
        const th = core.threads[+ti] ?? core.threads[0];
        const k = Math.min(4, +ki), slot = th.pipe[k];
        const name = STAGE_NAMES[STAGES[k]];
        if (!slot) return `núcleo ${ci}, thread ${ti}, estágio "${name}": vazio (bolha ou pipeline enchendo)\ninstruções no pipeline desta thread: ${th.pipe.filter(Boolean).length} de 5`;
        const ins = slot.ins;
        const what = ins.type === 'compute' ? `cálculo de ${ins.cycles} ciclos` : `load do endereço ${ins.addr}`;
        const stalled = slot.progressAt < sim.cycle - 1;
        let why = '';
        if (k === 3 && slot.left > 0) why = `\nesperando o dado: vem da ${slot.level}, chega em ${slot.left} ciclos. Os estágios anteriores estão parados (bolha).`;
        else if (k === 0 && slot.left > 0) why = `\nesperando a instrução: vem da ${slot.level} (miss na L1i), chega em ${slot.left} ciclos.`;
        else if (k === 2 && slot.left > 0) why = `\nna ALU: faltam ${slot.left} ciclos.`;
        else if (stalled) why = `\nparada: o estágio seguinte ainda está ocupado.`;
        return `núcleo ${ci}, thread ${ti}, estágio "${name}"\ninstrução: ${what} · escreve em r${ins.dst}${why}`;
      }
      case 'regs': {
        const lit = core.regWritten.filter(w => w >= 0 && sim.cycle - w < 30).length;
        const last = core.regWritten.reduce((best, w, i) => w > core.regWritten[best] ? i : best, 0);
        return `núcleo ${ci} · ${core.regWritten.length} registradores · latência 0\nescritos nos últimos 30 ciclos: ${lit}\núltimo escrito: r${last}${core.regWritten[last] >= 0 ? ` (ciclo ${core.regWritten[last].toLocaleString('pt-BR')})` : ' (nenhum ainda)'}`;
      }
      case 'sched': {
        const running = sim.tasks.filter(t => t.running).length;
        const hw = sim.cores.reduce((a, co) => a + co.threads.length, 0);
        return `${sim.tasks.length} thread${sim.tasks.length > 1 ? 's' : ''} de software para ${hw} de hardware\nrodando agora: ${running} · na fila: ${sim.runQueue.length}\nquantum: ${c.quantum.toLocaleString('pt-BR')} ciclos = ${(c.quantum / (c.clockGHz * 1000)).toFixed(1)} µs\ntrocas de contexto na janela recente: ${m.switches}`;
      }
      case 'task': {
        const t = sim.tasks[+ci] ?? sim.tasks[0];
        if (!t) return 'nenhuma thread de software';
        const pos = sim.runQueue.indexOf(t);
        const where = t.running ? `rodando no núcleo ${t.running.coreId}, thread ${t.running.id} · fatia termina no ciclo ${t.running.sliceEnd.toLocaleString('pt-BR')}` : `na fila, posição ${pos + 1} de ${sim.runQueue.length}`;
        return `T${t.id} · ${where}\ninstruções concluídas: ${t.instr.toLocaleString('pt-BR')}\ndados: ${t.wl.workingSet} linhas · código: ${t.wl.codeLines} linhas`;
      }
      case 'clock': return `${c.clockGHz.toFixed(1)} GHz = ${(c.clockGHz * 1e9).toLocaleString('pt-BR')} ciclos por segundo\nRAM em ciclos agora: ${sim.latencyFor('RAM')} (${c.ramNs} ns não mudam com o clock)`;
      case 'prefetch': return `prefetcher: ${c.prefetch ? `ligado, traz as próximas ${c.prefetchDepth} linhas` : 'desligado'}\nhit rate da L1 recente: ${pct(m.hitRate.L1)}`;
      case 'bus': return `latência total até o núcleo, em ciclos a ${c.clockGHz.toFixed(1)} GHz:\nL1 ${m.latencies.L1} · L2 ${m.latencies.L2} · L3 ${m.latencies.L3} · RAM ${m.latencies.RAM} · SSD ${m.latencies.SSD}\npartículas em voo agora: ${sim.particles.filter(p => sim.cycle - p.start <= p.lat).length}`;
      case 'storage-nvme': case 'storage-sata': case 'storage-hdd': {
        const id = kind.slice(8) as keyof typeof STORAGE, st = STORAGE[id], on = c.storage === id;
        if (!on) return `${st.nome}: não está em uso. O disco da simulação agora é o ${STORAGE[c.storage].nome}.\nescolha o disco na ficha técnica da prancha 1 ou 2`;
        const seek = id === 'hdd' ? `\nbuscas na janela recente: ${m.seeks} (cada uma custa ${n0(c.ssdNs)} ns; a página seguinte, ${n0(c.hddSeqNs)} ns)` : `\ncada leitura: ${n0(c.ssdNs)} ns = ${cyclesOf('SSD')}`;
        return `${st.nome}, em uso · ${st.interface}\nacessos recentes que chegaram até o disco: ${pct(m.hitRate.SSD)}${seek}\nconsumo agora: ${W(deps.report().partes.armazenamento)}`;
      }
      case 'gpu': {
        const g = deps.gpu, d = g.derived(), wl = GPU_WORKLOADS[g.config.workload];
        return `${n0(d.porSegundo, d.porSegundo < 100 ? 1 : 0)} ${wl.unidadeCurta} em "${wl.nome}" · gargalo: ${d.gargalo === 'calculo' ? 'cálculo' : d.gargalo === 'memoria' ? 'memória' : 'PCIe'}\ncada ${wl.unidade.replace(/s$/, '')}: cálculo ${n0(d.tCompute, 2)} ms, VRAM ${n0(d.tMem, 2)} ms, PCIe ${n0(d.tPcie, 2)} ms\n${n0(d.tflops, 1)} TFLOPS · ${n0(d.memGBs)} GB/s · ${n0(d.vramGB, d.vramGB % 1 ? 1 : 0)} GB · ${W(deps.report().partes.gpu)}`;
      }
      case 'sm': {
        const g = deps.gpu, d = g.derived();
        return `${d.sms} SMs × ${CORES_PER_SM} = ${n0(g.config.cudaCores)} CUDA cores\nocupação do cálculo: ${pct(d.occ.sm)} (verde nas warps)\ntempo de cálculo por unidade: ${n0(d.tCompute, 2)} ms`;
      }
      case 'gpu-l2': {
        const wl = GPU_WORKLOADS[deps.gpu.config.workload];
        return `tráfego que passa pela L2 em cada ${wl.unidade.replace(/s$/, '')}: ${n0(wl.vramGB, 2)} GB\n(a L2 não é simulada à parte; esse número já é o que chega à VRAM)`;
      }
      case 'memctl': case 'gddr': {
        const g = deps.gpu, d = g.derived(), mt = MEM_TYPES[g.config.memType];
        const porChip = d.gbps * mt.bitsPorChip / 8;
        return `${d.chips} chips ${mt.nome} de ${mt.bitsPorChip} bits e ${n0(g.config.chipGB, g.config.chipGB < 1 ? 1 : 0)} GB · ${n0(d.gbps, d.gbps % 1 ? 1 : 0)} Gbps por fio\ncada chip: ${n0(porChip, 1)} GB/s · todos juntos: ${n0(d.memGBs)} GB/s\nVRAM: ${n0(d.vramGB, d.vramGB % 1 ? 1 : 0)} GB; a carga precisa de ${n0(GPU_WORKLOADS[g.config.workload].assetsGB, 1)} GB`;
      }
      case 'membus': {
        const g = deps.gpu, d = g.derived();
        return `${g.config.busBits} bits ÷ 8 × ${n0(d.gbps, d.gbps % 1 ? 1 : 0)} Gbps = ${n0(d.memGBs)} GB/s\nocupação do barramento: ${pct(d.occ.mem)}\ntempo de VRAM por unidade: ${n0(d.tMem, 2)} ms`;
      }
      case 'pcie': {
        const g = deps.gpu, d = g.derived(), gc = g.config;
        const lim = gc.slotGen < gc.pcieGen ? ` (a placa é ${gc.pcieGen}.0, o slot é ${gc.slotGen}.0: vale o menor)` : '';
        return `PCIe ${d.pcieGenEf}.0 ×${gc.pcieLanes}${lim}: ${gc.pcieLanes} × ${n0(PCIE_LANE_GBS[d.pcieGenEf], 2)} = ${n0(d.pcieGBs, 1)} GB/s\npor unidade: ${n0(GPU_WORKLOADS[gc.workload].uploadGB + d.spillGB, 3)} GB pela estrada${d.spillGB > 0 ? ` (${n0(d.spillGB, 2)} GB porque a VRAM transbordou)` : ''}\nocupação: ${pct(d.occ.pcie)} · ${n0(d.tPcie, 2)} ms por unidade`;
      }
      case 'gpucarga': {
        const wl = GPU_WORKLOADS[deps.gpu.config.workload];
        return `${wl.nome}, por ${wl.unidade.replace(/s$/, '')}:\n${n0(wl.tflop, 3)} TFLOP · ${n0(wl.vramGB, 2)} GB lidos da VRAM · ${n0(wl.uploadGB, 4)} GB pelo PCIe\nprecisa caber na VRAM: ${n0(wl.assetsGB, 1)} GB`;
      }
      case 'gpuclock': {
        const g = deps.gpu, d = g.derived();
        return `${n0(g.config.clockGHz, 2)} GHz × ${n0(g.config.cudaCores)} cores × 2 = ${n0(d.tflops, 1)} TFLOPS\ncálculo por unidade: ${n0(d.tCompute, 2)} ms · placa: ${W(deps.report().partes.gpu)}`;
      }
      case 'psu': case 'energia': {
        const r = deps.report();
        const est = r.estado === 'desarmou' ? 'DESARMADA: ' + r.motivo : r.estado === 'pico' ? 'no limite: ' + r.motivo : 'funcionando com folga';
        return `fonte de ${W(r.capacidade)} · ${pct(r.carga)} de carga · ${pct(eficiencia(r.carga))} de eficiência\npeças: ${W(r.dc)} · tomada: ${W(r.tomada)} · calor na fonte: ${W(r.calor)}\npico da placa de vídeo: ${W(r.pico - r.dc + r.partes.gpu)}\n${est}`;
      }
      case 'board': case 'chipset': {
        const r = deps.report();
        return `placa-mãe e chipset: ${W(r.partes.placa)}\ndisco em uso: ${STORAGE[c.storage].nome}${c.storage === 'nvme' ? ' (direto no processador)' : ' (pelo chipset)'}\nplaca de vídeo: PCIe ${deps.gpu.derived().pcieGenEf}.0 ×${deps.gpu.config.pcieLanes}`;
      }
      case 'dimm': return `RAM: ${W(deps.report().partes.ram)} · latência ${c.ramNs} ns = ${cyclesOf('RAM')}\nacessos recentes atendidos na RAM: ${pct(m.hitRate.RAM)}\ncapacidade simulada: ${c.ramLines} linhas (${fmtBytes(c.ramLines)})`;
      case 'socket': return `processador: ${c.cores} núcleos a ${c.clockGHz.toFixed(1)} GHz · ${W(deps.report().partes.cpu)}\nocupação: ${pct(m.utilization)} calculando · ${pct(m.waitFraction)} esperando memória`;
      case 'cable': {
        const w = cableWatts(deps.report(), c.storage);
        const amp = (x: number) => n0(x / 12, 1) + ' A';
        return `24 pinos: ${W(w.atx)} · CPU (8 pinos): ${W(w.eps)} (${amp(w.eps)} em 12 V)\nPCIe: ${W(w.pcie)} (${amp(w.pcie)}) · SATA: ${W(w.sata)}\na placa de vídeo pede: ${deps.report().conectoresGpu}`;
      }
      case 'carga': return `carga atual: ${WORKLOADS[c.workload].nome}\n${WORKLOADS[c.workload].desc}\ndados: ${sim.workload.workingSet} linhas · código: ${sim.workload.codeLines} linhas · ${Math.round(sim.workload.memRatio * 100)}% das instruções acessam memória`;
      default: return '';
    }
  }

  function renderDetail(key: string): void {
    let kind = key.split(':')[0] as ComponentKind;
    // o disco da prancha 2 fala do tipo que está em uso
    if (kind === 'ssd') kind = `storage-${sim.config.storage}` as ComponentKind;
    const t = CONTENT[kind];
    if (!t) return;
    const box = $('detail');
    const live = el('div', 'live'); live.id = 'live';
    const ul = el('ul');
    for (const s of t.experimente) ul.appendChild(el('li', undefined, s));
    const head: HTMLElement[] = [el('h3', undefined, t.titulo)];
    if (kind === 'ram') head.push(make3dButton('ram', () => deps.open3d('ram')));
    if (kind === 'core' || kind === 'socket') head.push(make3dButton('cpu', () => deps.open3d('cpu')));
    if (kind === 'dimm') head.push(make3dButton('ram', () => deps.open3d('ram')));
    if (['gpu', 'sm', 'gddr', 'memctl', 'membus', 'gpu-l2'].includes(kind)) head.push(make3dButton('gpu', () => deps.open3d('gpu')));
    if (kind.startsWith('storage-')) head.push(make3dButton('storage', () => deps.open3d('storage')));
    if (kind === 'psu') head.push(make3dButton('psu', () => deps.open3d('psu')));
    box.replaceChildren(
      ...head, el('p', undefined, t.oQueE),
      el('h4', undefined, 'Na simulação agora'), live,
      el('h4', undefined, 'Analogia'), el('p', undefined, t.analogia),
      el('h4', undefined, 'Números reais'), el('p', undefined, t.numerosReais),
      el('h4', undefined, 'Experimente'), ul,
      el('h4', undefined, 'Erro comum'), el('p', undefined, t.erroComum),
    );
    live.textContent = liveText(key);
  }

  // ---------- lições ----------
  /** a tela "Lições": os grupos lado a lado, uma linha por lição */
  function renderLessonList(): void {
    const groups: HTMLElement[] = [];
    let group = '', list: HTMLElement | null = null;
    LESSONS.forEach((l, i) => {
      if (l.grupo !== group || !list) {
        group = l.grupo;
        const sec = el('section', 'lesson-group');
        list = el('div', 'lesson-items');
        sec.append(el('h3', undefined, group), list);
        groups.push(sec);
      }
      const card = el('div', 'lesson');
      card.setAttribute('role', 'button'); card.tabIndex = 0;
      const where = l.view === 'cpu' ? `Prancha 2, nível ${l.nivel}.` : l.view === 'gpu' ? 'Prancha 3.' : 'Prancha 1.';
      card.append(el('span', 'num', String(i + 1)), el('span', 't', l.titulo), el('div', 'sub', `${l.resumo} ${where}`));
      const go = () => startLesson(i);
      card.addEventListener('click', go);
      card.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); go(); } });
      list.appendChild(card);
    });
    $('lesson-list').replaceChildren(...groups);
  }

  function renderLessons(): void {
    const box = $('lessons');
    if (!lesson) { box.replaceChildren(); showTab('detail'); return; }
    const s = lesson.passos[stepIdx];
    const steps = el('div', 'steps');
    const nav = el('div', 'nav');
    const prev = el('button', undefined, 'Anterior') as HTMLButtonElement; prev.disabled = stepIdx === 0;
    const next = el('button', undefined, 'Próximo passo') as HTMLButtonElement; next.disabled = stepIdx === lesson.passos.length - 1;
    const exit = el('button', undefined, 'Sair da lição');
    const others = el('button', undefined, 'Outras lições');
    prev.addEventListener('click', () => gotoStep(stepIdx - 1));
    next.addEventListener('click', () => gotoStep(stepIdx + 1));
    exit.addEventListener('click', () => { lesson = null; renderLessons(); });
    others.addEventListener('click', () => { lesson = null; renderLessons(); deps.setMode('licoes'); });
    nav.append(prev, next, exit, others);
    steps.append(el('div', 'dots', `passo ${stepIdx + 1} de ${lesson.passos.length}`), el('div', 'text', s.texto), nav);
    box.replaceChildren(el('h3', undefined, lesson.titulo), steps);
  }

  function startLesson(i: number): void { lesson = LESSONS[i]; deps.setMode('tecnica'); gotoStep(0); }

  function gotoStep(i: number): void {
    if (!lesson) return;
    stepIdx = i;
    // aplica o estado acumulado até este passo (os passos são "patches"), na prancha da lição
    const st = stepState(lesson, i);
    deps.setView(lesson.view);
    if (lesson.nivel) deps.setLevel(lesson.nivel);
    if (lesson.passos.some(p => p.config)) {
      // nas lições da CPU, cada passo recomeça a contagem; nas outras, só se a CPU mudou de fato
      const c = sim.config as unknown as Record<string, unknown>;
      const changed = (Object.keys(st.config) as Array<keyof ConfigPatch>).some(k => c[k] !== st.config[k]);
      if (lesson.view === 'cpu' || changed) deps.apply(st.config);
    }
    if (lesson.passos.some(p => p.gpu)) deps.applyGpu({ ...DEFAULT_GPU, ...st.gpu });
    if (st.psu != null) deps.setPsu(st.psu);
    const speed = lesson.passos[i].speed;
    if (speed != null) deps.setSpeed(speed);
    deps.setPlaying(true);
    renderLessons();
    showTab('lessons');
  }

  document.querySelectorAll<HTMLElement>('[data-detail]').forEach(b => b.addEventListener('click', () => select(b.dataset.detail as string)));
  renderLessonList();
  renderLessons();

  function select(key: string): void { key = ALIAS[key] ?? key; selected = key; renderDetail(key); showTab('detail'); }

  /** a peça selecionada ainda existe nesta configuração? */
  function stillExists(key: string): boolean {
    const [kind, a, b, k] = key.split(':');
    if (ALWAYS.has(kind)) return true;
    if (kind === 'task') return a == null || !!sim.tasks[+a];
    if (kind === 'sched') return sim.config.scheduler;
    if (a == null) return true;
    const core = sim.cores[+a];
    if (!core) return false;
    if ((kind === 'l1i' || kind === 'regs' || kind === 'stage') && !sim.config.pipeline) return false;
    if (b != null && !core.threads[+b]) return false;
    if (k != null && +k > 4) return false;
    return true;
  }

  return {
    select,
    tick() {
      if (!selected || $('detail').hidden) return;
      const live = document.getElementById('live');
      if (live) live.textContent = liveText(selected);
    },
    refresh() {
      if (!selected) return;
      if (!stillExists(selected)) {
        selected = null;
        $('detail').replaceChildren(el('p', 'empty', 'A peça selecionada não existe mais nesta configuração. Clique em outro bloco da planta.'));
        return;
      }
      renderDetail(selected);
    },
  };
}
