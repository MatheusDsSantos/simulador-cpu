/* main.ts — liga motor, planta, controles, métricas, painel de aprendizado e comparação. */
import './style.css';
import { Simulator, type ConfigPatch } from './sim/engine';
import { Floorplan, type DetailLevel } from './ui/floorplan';
import { createControls, createTransport, createLevelControl, speedFor } from './ui/controls';
import { GpuSim, type GpuConfig } from './sim/gpu';
import { GpuFloor } from './ui/gpufloor';
import { createGpuControls, renderGpuMetrics, resetGpuTweens } from './ui/gpucontrols';
import { renderMetrics, resetMetricTweens } from './ui/metrics';
import { createLearn } from './ui/learn';
import { createCompare } from './ui/compare';
import { createViews, type ViewId } from './ui/views';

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
/** câmera lenta da placa: ms simulados por segundo real (o slider vai de ~0,25 ms/s a ~500 ms/s) */
const gpuMsPerSec = (v: number): number => Math.pow(10, (v / 100) * 3.3 - 0.6);
const fmtMs = (ms: number): string => ms >= 10 ? Math.round(ms).toLocaleString('pt-BR') : ms.toLocaleString('pt-BR', { maximumFractionDigits: 2 });
const compare = createCompare(sim);
const transport = createTransport({
  onReset: () => { if (views.current === 'gpu') applyGpu({}); else apply({}); },
  onStep: n => { sim.run(n); compare.run(n); },
  label: v => views?.current === 'gpu' ? `${fmtMs(gpuMsPerSec(v))} ms por segundo` : speedFor(v) + ' ciclos/quadro',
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
  if (kind !== 'ram' && kind !== 'cpu') return;
  import('./ui/inspector3d')
    .then(m => m.openInspector(sim, kind))
    .catch(err => console.error('inspetor 3D indisponível', err));
}

// pranchas (abas do topo): a que aparece recalcula o tamanho do canvas, que estava com largura 0
// (var: o rótulo da velocidade consulta a prancha antes de ela existir)
// eslint-disable-next-line no-var
var views = createViews((v: ViewId) => {
  if (v === 'cpu') { floor.resize(); floor.layout(); }
  if (v === 'gpu') { gpuFloor.resize(); gpuFloor.layout(); }
  transport.refreshLabel();
});

const learn = createLearn(sim, {
  apply,
  setLevel,
  setSpeed: v => transport.setSpeed(v),
  setPlaying: p => transport.setPlaying(p),
  open3d,
});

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

// laço principal
let lastMetrics = 0, lastTs = 0;
function frame(ts: number): void {
  requestAnimationFrame(frame); // agendado antes: um erro num quadro não mata a animação
  const dt = lastTs ? Math.max(0, Math.min(0.1, (ts - lastTs) / 1000)) : 0; // nunca negativo (ver CLAUDE.md)
  lastTs = ts;
  if (transport.playing) {
    const n = transport.cyclesPerFrame(); sim.run(n); compare.run(n);
    gpu.step(dt * gpuMsPerSec(transport.speedValue()));
  }
  gpuFloor.playing = transport.playing;
  if (views.current === 'cpu') floor.draw();
  else if (views.current === 'gpu') gpuFloor.draw(ts);
  if (ts - lastMetrics > 120) {
    if (views.current === 'gpu') renderGpuMetrics(gpu); else renderMetrics(sim, floor.level === 1);
    learn.tick(); compare.render(); lastMetrics = ts;
  }
}
renderMetrics(sim);
requestAnimationFrame(frame);
