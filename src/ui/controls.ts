/* controls.ts — painel de configuração (carga + hardware), nível de detalhe e transporte (BRIEF §6, §10). */
import { WORKLOADS, WORKLOAD_IDS, STORAGE, STORAGE_IDS, type Simulator, type ConfigPatch, type WorkloadId, type StorageId } from '../sim/engine';
import { fmtBytes, type DetailLevel } from './floorplan';

export const SIZES = {
  l1Lines: [4, 8, 16, 32, 64],
  l2Lines: [16, 32, 64, 128, 256, 512],
  l3Lines: [64, 128, 256, 512, 1024, 2048],
  ramLines: [1024, 2048, 4096, 8192, 16384, 32768],
  l1iLines: [4, 8, 16, 32, 64],
} as const;
type SizeKey = keyof typeof SIZES;
export const QUANTA = [200, 500, 1000, 2000, 5000, 10000] as const;

const $ = <T extends HTMLElement = HTMLElement>(id: string): T => {
  const el = document.getElementById(id);
  if (!el) throw new Error(`#${id} não existe`);
  return el as T;
};

/** velocidade: posição 0–100 do slider → 1..1000 ciclos por quadro (escala logarítmica) */
export const speedFor = (v: number): number => Math.round(Math.pow(10, (v / 100) * 3));

export interface Controls {
  sync(): void;
}

/** liga os controles de hardware/carga ao simulador; `apply` reinicia e redesenha */
export function createControls(sim: Simulator, apply: (patch: ConfigPatch) => void): Controls {
  const workloadSel = $<HTMLSelectElement>('workload');
  for (const k of WORKLOAD_IDS) {
    const o = document.createElement('option'); o.value = k; o.textContent = WORKLOADS[k].nome; workloadSel.appendChild(o);
  }
  for (const k of Object.keys(SIZES) as SizeKey[]) {
    const sel = $<HTMLSelectElement>(k);
    // só o número de linhas: a coluna da direita já mostra quantos bytes são
    for (const n of SIZES[k]) { const o = document.createElement('option'); o.value = String(n); o.textContent = n + ' lin.'; sel.appendChild(o); }
  }
  const storageSel = $<HTMLSelectElement>('storage');
  for (const k of STORAGE_IDS) { const o = document.createElement('option'); o.value = k; o.textContent = STORAGE[k].curto; storageSel.appendChild(o); }
  const quantumSel = $<HTMLSelectElement>('quantum');
  for (const q of QUANTA) { const o = document.createElement('option'); o.value = String(q); o.textContent = q.toLocaleString('pt-BR') + ' cic.'; quantumSel.appendChild(o); }

  function sync(): void {
    const c = sim.config;
    workloadSel.value = c.workload; $('workload-desc').textContent = WORKLOADS[c.workload].desc;
    $<HTMLInputElement>('cores').value = String(c.cores); $('cores-v').textContent = String(c.cores);
    $<HTMLInputElement>('smt').checked = c.smt; $('smt-v').textContent = c.smt ? '2 threads' : '1 thread';
    $<HTMLInputElement>('clockGHz').value = String(c.clockGHz); $('clockGHz-v').textContent = c.clockGHz.toFixed(1) + ' GHz';
    for (const k of Object.keys(SIZES) as SizeKey[]) { $<HTMLSelectElement>(k).value = String(c[k]); $(k + '-v').textContent = fmtBytes(c[k]); }
    $<HTMLInputElement>('ramNs').value = String(c.ramNs); $('ramNs-v').textContent = c.ramNs + ' ns';
    storageSel.value = c.storage; $('storage-v').textContent = STORAGE[c.storage].realNs.replace(' com busca', '');
    $<HTMLInputElement>('prefetch').checked = c.prefetch; $('prefetch-v').textContent = c.prefetch ? 'ligado' : 'desligado';
    $<HTMLInputElement>('swThreads').value = String(c.swThreads); $('swThreads-v').textContent = String(c.swThreads);
    quantumSel.value = String(c.quantum); $('quantum-v').textContent = `${(c.quantum / (c.clockGHz * 1000)).toFixed(1)} µs`;
  }

  workloadSel.addEventListener('change', () => apply({ workload: workloadSel.value as WorkloadId }));
  $<HTMLInputElement>('cores').addEventListener('input', e => apply({ cores: +(e.target as HTMLInputElement).value }));
  $<HTMLInputElement>('smt').addEventListener('change', e => apply({ smt: (e.target as HTMLInputElement).checked }));
  $<HTMLInputElement>('clockGHz').addEventListener('change', e => apply({ clockGHz: +(e.target as HTMLInputElement).value }));
  $<HTMLInputElement>('clockGHz').addEventListener('input', e => { $('clockGHz-v').textContent = (+(e.target as HTMLInputElement).value).toFixed(1) + ' GHz'; });
  for (const k of Object.keys(SIZES) as SizeKey[]) $<HTMLSelectElement>(k).addEventListener('change', e => apply({ [k]: +(e.target as HTMLSelectElement).value }));
  $<HTMLInputElement>('ramNs').addEventListener('change', e => apply({ ramNs: +(e.target as HTMLInputElement).value }));
  $<HTMLInputElement>('ramNs').addEventListener('input', e => { $('ramNs-v').textContent = (e.target as HTMLInputElement).value + ' ns'; });
  $<HTMLInputElement>('prefetch').addEventListener('change', e => apply({ prefetch: (e.target as HTMLInputElement).checked }));
  $<HTMLInputElement>('swThreads').addEventListener('change', e => apply({ swThreads: +(e.target as HTMLInputElement).value }));
  $<HTMLInputElement>('swThreads').addEventListener('input', e => { $('swThreads-v').textContent = (e.target as HTMLInputElement).value; });
  quantumSel.addEventListener('change', () => apply({ quantum: +quantumSel.value }));
  storageSel.addEventListener('change', () => apply(storagePatch(storageSel.value as StorageId)));

  sync();
  return { sync };
}

/** trocar o tipo de armazenamento também troca a latência do nível (ver sim/storage.ts) */
export function storagePatch(id: StorageId): ConfigPatch {
  return { storage: id, ssdNs: STORAGE[id].ssdNs, hddSeqNs: STORAGE.hdd.seqNs };
}

/** seletor de nível de detalhe (BRIEF §10), um grupo de botões de rádio.
    Esconde os controles e legendas que não fazem sentido no nível. */
export function createLevelControl(onChange: (n: DetailLevel) => void): { set(n: DetailLevel): void } {
  const buttons = [...document.querySelectorAll<HTMLButtonElement>('[data-level-btn]')];
  function applyVisibility(n: number): void {
    for (const b of buttons) { const on = +(b.dataset.levelBtn as string) === n; b.setAttribute('aria-checked', String(on)); b.tabIndex = on ? 0 : -1; }
    document.querySelectorAll<HTMLElement>('[data-level]').forEach(el => { el.hidden = n < +(el.dataset.level as string); });
    document.querySelectorAll<HTMLElement>('[data-level-only]').forEach(el => { el.hidden = n !== +(el.dataset.levelOnly as string); });
  }
  const pick = (n: DetailLevel, focus = false) => {
    applyVisibility(n); onChange(n);
    if (focus) buttons[n - 1]?.focus();
  };
  for (const b of buttons) {
    b.addEventListener('click', () => pick(+(b.dataset.levelBtn as string) as DetailLevel));
    b.addEventListener('keydown', e => {
      const n = +(b.dataset.levelBtn as string);
      if (e.key === 'ArrowRight' || e.key === 'ArrowDown') { e.preventDefault(); pick(Math.min(5, n + 1) as DetailLevel, true); }
      if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') { e.preventDefault(); pick(Math.max(1, n - 1) as DetailLevel, true); }
    });
  }
  return {
    set(n) { applyVisibility(n); },
  };
}

export interface Transport {
  readonly playing: boolean;
  setPlaying(p: boolean): void;
  /** ciclos por quadro na velocidade atual */
  cyclesPerFrame(): number;
  /** posição 0–100 do slider de velocidade */
  setSpeed(v: number): void;
  /** posição atual 0–100 do slider */
  speedValue(): number;
  /** reescreve o rótulo da velocidade (a unidade muda conforme a prancha) */
  refreshLabel(): void;
}

export interface TransportDeps {
  onReset(): void;
  /** avança N ciclos (o chamador avança também o simulador de comparação) */
  onStep(n: number): void;
  /** rótulo da velocidade na unidade da prancha visível; sem ele, ciclos por quadro */
  label?(v: number): string;
  /** os atalhos de teclado só valem quando isto devolve true (na visualização técnica) */
  keysEnabled?(): boolean;
}

/** Pausar/Continuar, 1 ciclo, 100 ciclos, Reiniciar, velocidade; atalhos espaço e ponto */
export function createTransport(deps: TransportDeps): Transport {
  const speed = $<HTMLInputElement>('speed');
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  let playing = !reduced; // BRIEF §12: com movimento reduzido, começa pausado

  function updateSpeedLabel(): void { $('speed-v').textContent = deps.label ? deps.label(+speed.value) : speedFor(+speed.value) + ' ciclos/quadro'; }
  function setPlaying(p: boolean): void { playing = p; $('play').textContent = p ? 'Pausar' : 'Continuar'; }

  speed.addEventListener('input', updateSpeedLabel); updateSpeedLabel();
  $('play').addEventListener('click', () => setPlaying(!playing));
  $('step1').addEventListener('click', () => { setPlaying(false); deps.onStep(1); });
  $('step100').addEventListener('click', () => { setPlaying(false); deps.onStep(100); });
  $('reset').addEventListener('click', deps.onReset);
  document.addEventListener('keydown', e => {
    if ((e.target as HTMLElement).matches('input, select, textarea, button')) return;
    if (deps.keysEnabled && !deps.keysEnabled()) return;
    if (e.key === ' ') { e.preventDefault(); setPlaying(!playing); }
    if (e.key === '.') { setPlaying(false); deps.onStep(1); }
  });
  setPlaying(playing);

  return {
    get playing() { return playing; },
    setPlaying,
    cyclesPerFrame: () => speedFor(+speed.value),
    setSpeed(v: number) { speed.value = String(v); updateSpeedLabel(); },
    speedValue: () => +speed.value,
    refreshLabel: updateSpeedLabel,
  };
}
