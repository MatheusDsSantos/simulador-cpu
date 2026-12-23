/* modes.ts — os três modos do topo: Explorar em 3D (a porta de entrada), Visualização técnica (as três
   pranchas) e Lições. Mostra só os elementos [data-mode] do modo atual, marca o <body> com mode-<id>
   (o CSS usa isso para tirar a lateral fora da visualização técnica) e avisa quem precisa redesenhar. */

export type Mode = 'explorar' | 'tecnica' | 'licoes';

export interface Modes {
  readonly current: Mode;
  set(m: Mode): void;
}

export function createModes(onChange: (m: Mode, from: Mode | null) => void, initial: Mode): Modes {
  let current: Mode | null = null;
  const tabs = [...document.querySelectorAll<HTMLButtonElement>('[data-mode-tab]')];

  function apply(m: Mode, focus = false): void {
    const from = current;
    current = m;
    for (const t of tabs) {
      const on = t.dataset.modeTab === m;
      t.setAttribute('aria-selected', String(on));
      t.tabIndex = on ? 0 : -1;
      if (on && focus) t.focus();
    }
    document.querySelectorAll<HTMLElement>('[data-mode]').forEach(el => el.classList.toggle('mode-off', el.dataset.mode !== m));
    for (const id of ['explorar', 'tecnica', 'licoes']) document.body.classList.toggle(`mode-${id}`, id === m);
    onChange(m, from);
  }

  for (const t of tabs) {
    t.addEventListener('click', () => apply(t.dataset.modeTab as Mode));
    t.addEventListener('keydown', e => {
      if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
      e.preventDefault();
      const i = tabs.indexOf(t);
      const n = tabs[(i + (e.key === 'ArrowRight' ? 1 : tabs.length - 1)) % tabs.length];
      apply(n.dataset.modeTab as Mode, true);
    });
  }
  apply(initial);

  return {
    get current() { return current as Mode; },
    set(m) { if (m !== current) apply(m); },
  };
}

/** o navegador desenha 3D? Sem WebGL, o simulador abre direto na visualização técnica */
export function hasWebGL(): boolean {
  try {
    const c = document.createElement('canvas');
    return !!(c.getContext('webgl2') || c.getContext('webgl'));
  } catch { return false; }
}
