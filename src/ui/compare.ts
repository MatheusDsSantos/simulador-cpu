/* compare.ts — comparação lado a lado (BRIEF §8, v3).
   "A" é uma cópia congelada da configuração no momento em que o usuário clicou em "Fixar como A";
   "B" é o simulador ao vivo. Os dois rodam a mesma carga, com a mesma semente e o mesmo número de
   ciclos por quadro, e o cartão mostra as métricas lado a lado. Quando B é reconfigurado, A reinicia
   do zero também, para a comparação continuar justa (mesmos ciclos). Mudar a carga em B muda em A. */
import { Simulator, LEVELS, type ConfigPatch, type Config } from '../sim/engine';
import { COLORS } from './floorplan';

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

/** descrição curta de um hardware, para o cabeçalho de cada coluna */
export function describeHw(c: Config): string {
  const parts = [
    `${c.cores} núcleo${c.cores > 1 ? 's' : ''}${c.smt ? ' · SMT' : ''}`,
    `${c.clockGHz.toFixed(1)} GHz`,
    `L1 ${c.l1Lines} · L2 ${c.l2Lines} · L3 ${c.l3Lines}`,
    `RAM ${c.ramLines} lin. · ${c.ramNs} ns`,
    `prefetch ${c.prefetch ? 'on' : 'off'}`,
  ];
  if (c.pipeline) parts.push(`L1i ${c.l1iLines}`);
  if (c.scheduler) parts.push(`${c.swThreads} thr. sw · quantum ${c.quantum}`);
  return parts.join(' · ');
}

export interface Compare {
  /** A existe? */
  readonly active: boolean;
  /** avança A o mesmo tanto que B avançou neste quadro */
  run(cycles: number): void;
  /** B foi reconfigurado: A reinicia do zero (e segue a carga de B) */
  onReconfigure(patch: ConfigPatch): void;
  /** atualiza o cartão */
  render(): void;
}

export function createCompare(sim: Simulator): Compare {
  let simA: Simulator | null = null;
  const card = $('compare');
  const btnPin = $('compare-pin') as HTMLButtonElement;
  const btnClear = $('compare-clear') as HTMLButtonElement;

  function pin(): void {
    simA = new Simulator({ ...sim.config });
    // A começa exatamente de onde B está, para os dois estarem no mesmo ciclo
    simA.run(sim.cycle);
    card.hidden = false; btnClear.hidden = false;
    btnPin.textContent = 'Fixar A de novo';
    render();
  }
  function clear(): void { simA = null; card.hidden = true; btnClear.hidden = true; btnPin.textContent = 'Fixar como A'; }
  btnPin.addEventListener('click', pin);
  btnClear.addEventListener('click', clear);

  function row(label: string, a: string, b: string, better?: 'a' | 'b' | null): HTMLElement {
    const tr = el('tr');
    tr.append(el('th', undefined, label));
    const ta = el('td', better === 'a' ? 'better' : undefined, a);
    const tb = el('td', better === 'b' ? 'better' : undefined, b);
    tr.append(ta, tb);
    return tr;
  }

  function render(): void {
    if (!simA) return;
    const a = simA.metrics(), b = sim.metrics();
    const table = el('table', 'cmp');
    const head = el('tr');
    head.append(el('th'), el('th', undefined, 'A (fixado)'), el('th', undefined, 'B (atual)'));
    table.append(head);
    const hw = el('tr');
    hw.append(el('th', undefined, 'hardware'), el('td', 'hw', describeHw(simA.config)), el('td', 'hw', describeHw(sim.config)));
    table.append(hw);
    const ipus = (x: number) => x >= 100 ? String(Math.round(x)) : x.toFixed(1);
    const pick = (x: number, y: number, hi = true): 'a' | 'b' | null => Math.abs(x - y) < 1e-9 ? null : (x > y) === hi ? 'a' : 'b';
    table.append(
      row('instruções por µs', ipus(a.instrPerUs), ipus(b.instrPerUs), pick(a.instrPerUs, b.instrPerUs)),
      row('executando', pct(a.utilization), pct(b.utilization), pick(a.utilization, b.utilization)),
      row('esperando memória', pct(a.waitFraction), pct(b.waitFraction), pick(a.waitFraction, b.waitFraction, false)),
      row('ocioso', pct(a.idleFraction), pct(b.idleFraction), pick(a.idleFraction, b.idleFraction, false)),
    );
    for (const l of LEVELS) {
      const tr = row(`veio da ${l}`, pct(a.hitRate[l]), pct(b.hitRate[l]), null);
      (tr.firstChild as HTMLElement).style.color = COLORS[l];
      table.append(tr);
    }
    if (sim.config.pipeline || simA.config.pipeline) table.append(row('hit rate L1i', pct(a.l1iHitRate), pct(b.l1iHitRate), pick(a.l1iHitRate, b.l1iHitRate)));
    if (sim.config.scheduler || simA.config.scheduler) table.append(row('trocas de contexto (janela)', String(a.switches), String(b.switches), null));
    const delta = a.instrPerUs ? (b.instrPerUs / a.instrPerUs - 1) : 0;
    const summary = el('div', 'cmp-summary',
      `B faz ${delta >= 0 ? '+' : ''}${Math.round(delta * 100)}% instruções por µs em relação a A · mesma carga (${sim.workload.nome}), mesma semente, ciclo ${sim.cycle.toLocaleString('pt-BR')}`);
    const body = $('compare-body');
    body.replaceChildren(summary, table);
  }

  return {
    get active() { return !!simA; },
    run(cycles) { if (simA) simA.run(cycles); },
    onReconfigure(patch) {
      if (!simA) return;
      // A segue a carga de B (a comparação é sempre "mesma carga, hardware diferente")
      const follow: ConfigPatch = {};
      if (patch.workload) follow.workload = patch.workload;
      simA.configure(follow);
      render();
    },
    render,
  };
}
