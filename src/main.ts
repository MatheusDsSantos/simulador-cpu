/* main.ts — liga motor, planta, controles, métricas, painel de aprendizado e comparação. */
import './style.css';
import { Simulator, type ConfigPatch } from './sim/engine';
import { Floorplan, type DetailLevel } from './ui/floorplan';
import { createControls, createTransport, createLevelControl } from './ui/controls';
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
const compare = createCompare(sim);
const transport = createTransport({
  onReset: () => apply({}),
  onStep: n => { sim.run(n); compare.run(n); },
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
const views = createViews((v: ViewId) => {
  if (v === 'cpu') { floor.resize(); floor.layout(); }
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

// laço principal
let lastMetrics = 0;
function frame(ts: number): void {
  requestAnimationFrame(frame); // agendado antes: um erro num quadro não mata a animação
  if (transport.playing) { const n = transport.cyclesPerFrame(); sim.run(n); compare.run(n); }
  if (views.current === 'cpu') floor.draw();
  if (ts - lastMetrics > 120) { renderMetrics(sim, floor.level === 1); learn.tick(); compare.render(); lastMetrics = ts; }
}
renderMetrics(sim);
requestAnimationFrame(frame);
