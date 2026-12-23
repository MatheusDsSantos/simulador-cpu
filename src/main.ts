/* main.ts — liga motor, planta, controles, métricas, painel de aprendizado e comparação. */
import './style.css';
import { Simulator, type ConfigPatch } from './sim/engine';
import { Floorplan, type DetailLevel } from './ui/floorplan';
import { createControls, createTransport, createLevelControl, speedFor, storagePatch } from './ui/controls';
import { GpuSim, type GpuConfig } from './sim/gpu';
import { GpuFloor } from './ui/gpufloor';
import { createGpuControls, renderGpuMetrics, resetGpuTweens } from './ui/gpucontrols';
import { renderMetrics, renderPcMetrics, resetMetricTweens } from './ui/metrics';
import { Psu, powerReport, type PowerReport } from './sim/power';
import { PcFloor } from './ui/pcfloor';
import { createPcControls, fonteRecomendada } from './ui/pccontrols';
import type { StorageId } from './sim/engine';
import { createLearn } from './ui/learn';
import { createCompare } from './ui/compare';
import { createViews, type ViewId } from './ui/views';
import { createModes, hasWebGL, type Mode } from './ui/modes';
import { createExplore } from './ui/explore';
import type { InspectorKind } from './ui/inspector3d';

const sim = new Simulator({});
const canvas = document.getElementById('floor') as HTMLCanvasElement;
const floor = new Floorplan(canvas, sim);

// mudar hardware ou carga reinicia a simulação (a estrutura da memória depende disso)
function apply(patch: ConfigPatch): void {
  sim.configure(patch);
  resetMetricTweens();
  compare.onReconfigure(patch);
  controls.sync();
  floor.layout();
  learn.refresh();
}

const controls = createControls(sim, apply);

// placa de vídeo: simulação própria, em milissegundos de tempo simulado
const gpu = new GpuSim();
const gpuCanvas = document.getElementById('gpu-floor') as HTMLCanvasElement;
const gpuFloor = new GpuFloor(gpuCanvas, gpu);
function applyGpu(p: Partial<GpuConfig>): void {
  gpu.configure(p);
  resetGpuTweens();
  gpuControls.sync();
  gpuFloor.layout();
  learn.refresh();
}
const gpuControls = createGpuControls(gpu, applyGpu);

// energia: a fonte alimenta as duas simulações; desarmada, as duas param
const psu = new Psu(650);
let report: PowerReport = powerReport(sim, gpu, psu.watts);
const pcCanvas = document.getElementById('pc-floor') as HTMLCanvasElement;
const pcFloor = new PcFloor(pcCanvas, sim, gpu, () => report);
const tripped = document.getElementById('tripped') as HTMLElement;
function updatePower(): void {
  report = powerReport(sim, gpu, psu.watts);
  psu.check(report);
  showTripped();
}
function showTripped(): void {
  tripped.hidden = !psu.desarmada;
  if (!psu.desarmada) return;
  // a cobertura vai para o que está à vista: o palco 3D ou a prancha visível
  // (quem trocou a placa na prancha 3 vê ali o desligamento); na tela de lições, nada
  const mode = modes?.current ?? 'tecnica';
  const host = mode === 'explorar' ? document.getElementById('explore-stage')
    : mode === 'tecnica' ? document.getElementById(`sheet-${views?.current ?? 'cpu'}`) : null;
  if (!host) { tripped.hidden = true; return; }
  if (tripped.parentElement !== host) host.appendChild(tripped);
  (document.getElementById('tripped-why') as HTMLElement).textContent = psu.motivo + ' Diminua a carga (outra placa, menos núcleos ou clock) ou escolha uma fonte maior, e religue.';
  (document.getElementById('tripped-psu') as HTMLElement).textContent = `Trocar para uma fonte de ${fonteRecomendada(report)} W`;
}
function setPsu(watts: number): void {
  psu.watts = watts;
  report = powerReport(sim, gpu, psu.watts);
  if (psu.desarmada) psu.religar(report); // trocar a fonte já tenta religar
  else psu.check(report);
  showTripped();
  pcControls.sync(report);
}
const pcControls = createPcControls(psu, sim, gpu, {
  setPsu,
  setStorage: (id: StorageId) => apply(storagePatch(id)),
});
document.getElementById('religar')?.addEventListener('click', () => {
  report = powerReport(sim, gpu, psu.watts);
  psu.religar(report);
  showTripped();
});
document.getElementById('tripped-psu')?.addEventListener('click', () => setPsu(fonteRecomendada(report)));
/** câmera lenta da placa: ms simulados por segundo real (o slider vai de ~0,25 ms/s a ~500 ms/s) */
const gpuMsPerSec = (v: number): number => Math.pow(10, (v / 100) * 3.3 - 0.6);
const fmtMs = (ms: number): string => ms >= 10 ? Math.round(ms).toLocaleString('pt-BR') : ms.toLocaleString('pt-BR', { maximumFractionDigits: 2 });
const compare = createCompare(sim);
const transport = createTransport({
  onReset: () => { if (views.current === 'gpu') applyGpu({}); else apply({}); },
  onStep: n => { sim.run(n); compare.run(n); },
  label: v => views?.current === 'gpu' ? `${fmtMs(gpuMsPerSec(v))} ms por segundo` : speedFor(v) + ' ciclos/quadro',
  keysEnabled: () => modes?.current === 'tecnica',
});

// nível de detalhe (BRIEF §10): cada nível liga as partes do modelo que mostra
function setLevel(n: DetailLevel): void {
  floor.level = n;
  levelControl.set(n);
  const want: ConfigPatch = { pipeline: n >= 4, scheduler: n >= 5 };
  if (n < 3) { want.cores = 1; want.smt = false; }
  const c = sim.config;
  const changed = (Object.keys(want) as Array<keyof ConfigPatch>).some(k => c[k] !== want[k]);
  if (changed) apply(want);
  else floor.layout();
}
const levelControl = createLevelControl(setLevel);
setLevel(3); // o padrão ao abrir é o 3

// inspetor 3D (Three.js), carregado só quando alguém pede
function open3d(kind: string): void {
  import('./ui/inspector3d')
    .then(m => { if ((m.INSPECTOR_KINDS as string[]).includes(kind)) m.openInspector({ sim, gpu, report: () => report }, kind as InspectorKind); })
    .catch(err => console.error('inspetor 3D indisponível', err));
}

// pranchas (abas do topo): a que aparece recalcula o tamanho do canvas, que estava com largura 0
// (var: o rótulo da velocidade consulta a prancha antes de ela existir)
// eslint-disable-next-line no-var
var views = createViews((v: ViewId) => {
  if (v === 'cpu') { floor.resize(); floor.layout(); }
  if (v === 'gpu') { gpuFloor.resize(); gpuFloor.layout(); }
  if (v === 'pc') pcFloor.resize();
  showTripped();
  transport.refreshLabel();
});

// modos do topo: Explorar em 3D é a porta de entrada; sem WebGL, abre na visualização técnica
const LEDE: Record<Exclude<Mode, 'tecnica'>, string> = {
  explorar: 'Um simulador do computador inteiro: processador, memória, discos, placa de vídeo e energia.',
  licoes: 'Roteiros curtos, um assunto por vez, com os números da simulação confirmando cada passo.',
};
const webgl = hasWebGL();
// eslint-disable-next-line no-var
var modes = createModes(m => {
  const lede = document.getElementById('lede') as HTMLElement;
  if (m === 'tecnica') views.refresh();
  else lede.textContent = LEDE[m];
  if (m === 'explorar') explore?.show(); else explore?.hide();
  showTripped();
}, webgl ? 'explorar' : 'tecnica');
if (!webgl) (document.getElementById('explore-loading') as HTMLElement).textContent = 'Este navegador não desenha 3D (WebGL desligado). A visualização técnica e as lições funcionam normalmente.';

const learn = createLearn(sim, {
  apply,
  setLevel,
  setSpeed: v => transport.setSpeed(v),
  setPlaying: p => transport.setPlaying(p),
  open3d,
  gpu,
  report: () => report,
  setView: v => views.set(v),
  applyGpu,
  setPsu,
  setMode: m => modes.set(m),
});

// o PC em 3D: a porta de entrada
// eslint-disable-next-line no-var
var explore = webgl ? createExplore({
  sim, gpu, report: () => report, off: () => psu.desarmada, psuWatts: () => psu.watts,
  open3d,
  toTecnica: (v, kind) => { modes.set('tecnica'); views.set(v); learn.select(kind); },
  apply, applyGpu, setPsu,
  setStorage: id => apply(storagePatch(id)),
}) : null;
if (modes.current === 'explorar') explore?.show();

// clique / hover na planta
canvas.addEventListener('mousemove', ev => { floor.hot = floor.hitTest(ev); canvas.classList.toggle('hot', !!floor.hot); });
canvas.addEventListener('mouseleave', () => { floor.hot = null; canvas.classList.remove('hot'); });
canvas.addEventListener('click', ev => {
  const k = floor.hitTest(ev);
  if (k === 'ram3d') open3d('ram');
  else if (k === 'cpu3d') open3d('cpu');
  else if (k === 'storage3d') open3d('storage');
  else if (k) learn.select(k);
});

// clique / hover na placa de vídeo ('sm:3', 'gddr:2' viram a peça 'sm', 'gddr')
const gpuKind = (k: string): string => k.split(':')[0];
gpuCanvas.addEventListener('mousemove', ev => { gpuFloor.hot = gpuFloor.hitTest(ev); gpuCanvas.classList.toggle('hot', !!gpuFloor.hot); });
gpuCanvas.addEventListener('mouseleave', () => { gpuFloor.hot = null; gpuCanvas.classList.remove('hot'); });
gpuCanvas.addEventListener('click', ev => {
  const k = gpuFloor.hitTest(ev);
  if (k === 'gpu3d') open3d('gpu');
  else if (k) learn.select(gpuKind(k));
});

// clique / hover no PC inteiro
pcCanvas.addEventListener('mousemove', ev => { pcFloor.hot = pcFloor.hitTest(ev); pcCanvas.classList.toggle('hot', !!pcFloor.hot); });
pcCanvas.addEventListener('mouseleave', () => { pcFloor.hot = null; pcCanvas.classList.remove('hot'); });
pcCanvas.addEventListener('click', ev => {
  const k = pcFloor.hitTest(ev);
  if (k === 'psu3d') open3d('psu');
  else if (k === 'gpu3d') open3d('gpu');
  else if (k === 'storage3d') open3d('storage');
  else if (k) learn.select(k);
});

// laço principal
let lastMetrics = 0, lastTs = 0;
function frame(ts: number): void {
  requestAnimationFrame(frame); // agendado antes: um erro num quadro não mata a animação
  const dt = lastTs ? Math.max(0, Math.min(0.1, (ts - lastTs) / 1000)) : 0; // nunca negativo (ver CLAUDE.md)
  lastTs = ts;
  // no 3D o computador está sempre ligado (o botão Pausar é da visualização técnica), e a placa de
  // vídeo anda em tempo real; na prancha 3 ela anda na câmera lenta do controle de velocidade
  const tecnica = modes.current === 'tecnica', explorar = modes.current === 'explorar';
  const running = (explorar || transport.playing) && !psu.desarmada;
  if (running) {
    const n = transport.cyclesPerFrame(); sim.run(n); compare.run(n);
    gpu.step(dt * (explorar ? 1000 : gpuMsPerSec(transport.speedValue())));
  }
  gpuFloor.playing = running; pcFloor.playing = running;
  if (tecnica) {
    if (views.current === 'cpu') floor.draw();
    else if (views.current === 'gpu') gpuFloor.draw(ts);
    else pcFloor.draw(ts);
  }
  if (ts - lastMetrics > 120) {
    updatePower();
    if (tecnica) {
      if (views.current === 'gpu') renderGpuMetrics(gpu);
      else if (views.current === 'pc') { renderPcMetrics(report); pcControls.sync(report); }
      else renderMetrics(sim, floor.level === 1);
      learn.tick(); compare.render();
    }
    lastMetrics = ts;
  }
}
renderMetrics(sim);
requestAnimationFrame(frame);
