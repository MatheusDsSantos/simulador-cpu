/* explore.ts — o modo Explorar em 3D: o cartão de cada peça, o botão Voltar, o nome sob o mouse.
   A cena (Three.js) chega por import dinâmico na primeira vez que o modo aparece; até lá o palco mostra
   "montando o computador". A navegação é a de tourstate.ts; os textos, os de content/tour.ts. */
import { STORAGE, type Simulator, type ConfigPatch, type StorageId } from '../sim/engine';
import { GPU_PRESETS, GPU_WORKLOADS, GPU_WORKLOAD_IDS, type GpuConfig, type GpuSim } from '../sim/gpu';
import type { PowerReport } from '../sim/power';
import { TOUR_PIECES, type PieceId, type TourInspector } from '../content/tour';
import { tourStep, type TourEvent, type TourState } from './tourstate';
import type { Hit, TourHandle } from './three/tour';

export interface ExploreDeps {
  sim: Simulator;
  gpu: GpuSim;
  report(): PowerReport;
  off(): boolean;
  psuWatts(): number;
  open3d(kind: TourInspector): void;
  toTecnica(view: 'pc' | 'cpu' | 'gpu', kind: string): void;
  apply(p: ConfigPatch): void;
  applyGpu(p: Partial<GpuConfig>): void;
  setPsu(w: number): void;
  setStorage(id: StorageId): void;
}

export interface Explore { show(): void; hide(): void }

const $ = (id: string) => document.getElementById(id) as HTMLElement;
const el = (tag: string, cls?: string, text?: string): HTMLElement => {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text != null) e.textContent = text;
  return e;
};

const WL_SHORT: Record<string, string> = { jogo1080: 'Jogo em 1080p', jogo4k: 'Jogo em 4K', llm: 'IA conversando', render: 'Renderizando 3D', treino: 'Treinando IA' };
const PRESET_SHORT: Record<string, string> = { rtx4060: 'RTX 4060', rtx4070: 'RTX 4070', rtx4090: 'RTX 4090', gt1030gddr5: 'GT 1030' };
const STORAGE_OF: Partial<Record<PieceId, StorageId>> = { nvme: 'nvme', 'ssd-sata': 'sata', hd: 'hdd' };

export function createExplore(deps: ExploreDeps): Explore {
  const stage = $('explore-stage'), canvas = $('tour') as HTMLCanvasElement;
  const card = $('tour-card'), back = $('tour-back'), label = $('tour-label'), intro = $('explore-intro'), hint = $('explore-hint');
  let handle: TourHandle | null = null, loading = false, visible = false;
  let state: TourState = { kind: 'mesa' };
  let agoraEl: HTMLElement | null = null, timer = 0;

  function dispatch(e: TourEvent): void {
    const next = tourStep(state, e);
    if (JSON.stringify(next) === JSON.stringify(state)) return;
    state = next;
    render();
    handle?.go(state);
  }

  function render(): void {
    intro.classList.toggle('gone', state.kind !== 'mesa');
    hint.hidden = state.kind !== 'aberto';
    back.hidden = state.kind === 'mesa';
    back.textContent = state.kind === 'foco' && state.id !== 'monitor' ? 'Voltar ao gabinete' : 'Voltar à mesa';
    if (state.kind !== 'foco') { card.hidden = true; agoraEl = null; return; }
    renderCard(state.id);
  }

  function choose(title: string, options: Array<{ label: string; on: boolean; go(): void }>): HTMLElement {
    const box = el('div');
    box.append(el('h4', undefined, title));
    const row = el('div', 'choose');
    for (const o of options) {
      const b = el('button', undefined, o.label) as HTMLButtonElement;
      b.setAttribute('aria-pressed', String(o.on));
      b.addEventListener('click', () => { o.go(); renderCard(id()); });
      row.appendChild(b);
    }
    box.appendChild(row);
    return box;
  }
  const id = (): PieceId => (state as { id: PieceId }).id;

  /** o que dá para mexer direto no cartão: o suficiente para ver a cena reagir */
  function controlsFor(p: PieceId): HTMLElement | null {
    const g = deps.gpu.config;
    if (p === 'monitor') return choose('O que o computador está fazendo', GPU_WORKLOAD_IDS.map(w => ({
      label: WL_SHORT[w] ?? GPU_WORKLOADS[w].nome, on: g.workload === w, go: () => deps.applyGpu({ workload: w }),
    })));
    if (p === 'placa-de-video') return choose('Trocar a placa', GPU_PRESETS.filter(pr => PRESET_SHORT[pr.id]).map(pr => ({
      label: PRESET_SHORT[pr.id], on: pr.config.cudaCores === g.cudaCores && pr.config.busBits === g.busBits && pr.config.memType === g.memType,
      go: () => deps.applyGpu({ ...pr.config }),
    })));
    if (p === 'fonte') return choose('Trocar a fonte', [450, 550, 650, 850, 1000].map(w => ({
      label: `${w} W`, on: deps.psuWatts() === w, go: () => deps.setPsu(w),
    })));
    if (p === 'processador') return choose('Clock do processador', [3, 4, 5].map(f => ({
      label: `${f} GHz`, on: deps.sim.config.clockGHz === f, go: () => deps.apply({ clockGHz: f }),
    })));
    const st = STORAGE_OF[p];
    if (st && deps.sim.config.storage !== st) {
      const b = el('button', undefined, `Usar o ${STORAGE[st].nome} como disco do computador`) as HTMLButtonElement;
      b.addEventListener('click', () => { deps.setStorage(st); renderCard(p); });
      const box = el('div', 'acts'); box.appendChild(b);
      return box;
    }
    return null;
  }

  function renderCard(p: PieceId): void {
    const t = TOUR_PIECES[p];
    agoraEl = el('div', 'agora', t.agora(ctx()));
    const acts = el('div', 'acts');
    if (t.inspector) {
      const b = el('button', 'primary', 'Ver por dentro em 3D') as HTMLButtonElement;
      const kind = t.inspector;
      b.addEventListener('click', () => deps.open3d(kind));
      acts.appendChild(b);
    }
    const tec = el('button', undefined, 'Ver na visualização técnica') as HTMLButtonElement;
    tec.addEventListener('click', () => deps.toTecnica(t.tecnica.view, t.tecnica.kind));
    acts.appendChild(tec);
    const extra = controlsFor(p);
    card.replaceChildren(
      el('h3', undefined, t.nome), el('p', 'frase', t.frase),
      el('h4', undefined, 'No dia a dia'), el('p', 'dia', t.diaADia),
      el('h4', undefined, 'Agora, neste computador'), agoraEl,
      ...(extra ? [extra] : []), acts,
    );
    card.hidden = false;
  }

  const ctx = () => ({ sim: deps.sim, gpu: deps.gpu, report: deps.report() });

  back.addEventListener('click', () => dispatch({ type: 'voltar' }));
  document.addEventListener('keydown', e => {
    if (!visible || e.key !== 'Escape' || document.querySelector('.modal-backdrop')) return;
    dispatch({ type: 'voltar' });
  });

  function onHover(h: Hit | null, x: number, y: number): void {
    if (!h) { label.hidden = true; return; }
    label.textContent = h === 'gabinete' ? 'Gabinete · clique para abrir' : TOUR_PIECES[h].nome;
    label.style.left = `${x}px`; label.style.top = `${y}px`;
    label.hidden = false;
  }
  function onPick(h: Hit | null): void {
    if (!h) return;
    label.hidden = true;
    dispatch(h === 'gabinete' ? { type: 'gabinete' } : { type: 'peca', id: h });
  }

  function load(): void {
    if (handle || loading) return;
    loading = true;
    import('./three/tour').then(m => {
      handle = m.mountTour(canvas, stage, {
        sim: deps.sim, gpu: deps.gpu, report: deps.report, off: deps.off,
        cardWidth: () => (card.hidden ? 0 : card.offsetWidth + 24),
        onHover, onPick,
      });
      handle.setActive(visible);
      handle.go(state);
      $('explore-loading').hidden = true;
    }).catch(err => {
      $('explore-loading').textContent = 'Não foi possível montar o 3D neste navegador. A visualização técnica e as lições funcionam normalmente.';
      console.error('tour 3D indisponível', err);
    });
  }

  render();
  // só no servidor de desenvolvimento: os testes de navegador andam pelo tour sem mirar pixels
  if (import.meta.env.DEV) (window as unknown as { __tour: unknown }).__tour = { dispatch, state: () => state };
  return {
    show() {
      visible = true;
      load();
      handle?.setActive(true);
      clearInterval(timer);
      timer = window.setInterval(() => { if (agoraEl && state.kind === 'foco') agoraEl.textContent = TOUR_PIECES[state.id].agora(ctx()); }, 500);
    },
    hide() { visible = false; handle?.setActive(false); clearInterval(timer); label.hidden = true; },
  };
}
