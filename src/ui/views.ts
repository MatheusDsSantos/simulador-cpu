/* views.ts — as três pranchas (abas do topo). Mostra só os elementos [data-view] da aba atual
   e avisa quem precisa redimensionar o canvas que acabou de aparecer (escondido, ele tem largura 0). */

export type ViewId = 'pc' | 'cpu' | 'gpu';
export const VIEW_IDS: readonly ViewId[] = ['pc', 'cpu', 'gpu'];

const LEDE: Record<ViewId, string> = {
  pc: 'A placa-mãe vista de cima: a fonte alimenta cada peça, e cada ligação tem a sua largura. Clique em qualquer coisa.',
  cpu: 'Veja os dados viajarem do armazenamento até o núcleo. Mude o hardware, mude a carga, clique em qualquer peça.',
  gpu: 'Milhares de CUDA cores, a memória de vídeo e o PCIe. Mude a ficha técnica e veja quem vira o gargalo.',
};

export interface Views {
  readonly current: ViewId;
  set(v: ViewId): void;
  /** reaplica a prancha atual (ao entrar na visualização técnica: o canvas estava escondido) */
  refresh(): void;
}

export function createViews(onChange: (v: ViewId) => void, initial: ViewId = 'cpu'): Views {
  let current: ViewId = initial;
  const tabs = [...document.querySelectorAll<HTMLButtonElement>('[data-view-tab]')];

  function apply(v: ViewId, focus = false): void {
    current = v;
    for (const t of tabs) {
      const on = t.dataset.viewTab === v;
      t.setAttribute('aria-selected', String(on));
      t.tabIndex = on ? 0 : -1;
      if (on && focus) t.focus();
    }
    document.querySelectorAll<HTMLElement>('[data-view]').forEach(el => {
      // data-hidden-by-level: o nível de detalhe também pode esconder; não reexibir o que ele escondeu
      el.classList.toggle('view-off', el.dataset.view !== v);
    });
    // o letreiro só fala da prancha dentro da visualização técnica; os outros modos têm o seu
    const lede = document.getElementById('lede');
    if (lede && document.body.classList.contains('mode-tecnica')) lede.textContent = LEDE[v];
    onChange(v);
  }

  for (const t of tabs) {
    t.addEventListener('click', () => apply(t.dataset.viewTab as ViewId));
    t.addEventListener('keydown', e => {
      const i = tabs.indexOf(t);
      if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
        e.preventDefault();
        const n = tabs[(i + (e.key === 'ArrowRight' ? 1 : tabs.length - 1)) % tabs.length];
        apply(n.dataset.viewTab as ViewId, true);
      }
    });
  }
  apply(initial);

  return {
    get current() { return current; },
    set(v) { if (v !== current) apply(v); },
    refresh() { apply(current); },
  };
}
