/* metrics.ts — cartões de métricas, barra de hit rate, latências e contador de ciclos.
   Os números não saltam: cada cartão guarda o valor mostrado e caminha até o valor real,
   o que deixa a leitura calma mesmo com a simulação a mil ciclos por quadro. */
import { LEVELS, STORAGE, type Simulator } from '../sim/engine';
import { COLORS } from './floorplan';

const $ = (id: string): HTMLElement => {
  const el = document.getElementById(id);
  if (!el) throw new Error(`#${id} não existe`);
  return el;
};
const pct = (v: number): string => Math.round(v * 100) + '%';

/** valor mostrado em cada cartão, para a transição */
const shown = new Map<string, number>();
const EASE = 0.28; // fração do caminho percorrida a cada atualização (~8/s)

/** aproxima o número mostrado do real e devolve o valor a exibir */
function tween(id: string, value: number): number {
  const cur = shown.get(id);
  // primeira vez, ou salto grande demais (troca de carga/hardware): assume o valor na hora
  const next = cur == null || Math.abs(value - cur) > Math.max(4, Math.abs(value) * 0.8)
    ? value
    : cur + (value - cur) * EASE;
  shown.set(id, next);
  return next;
}

/** zera as transições (ao reconfigurar, para não animar a partir do estado antigo) */
export function resetMetricTweens(): void { shown.clear(); }

/** @param collapseCaches nível de detalhe 1: L1+L2+L3 aparecem como uma só "cache" */
export function renderMetrics(sim: Simulator, collapseCaches = false): void {
  const m = sim.metrics(), c = sim.config;
  const ipus = tween('ipus', m.instrPerUs);
  $('m-ipus').textContent = ipus >= 100 ? Math.round(ipus).toLocaleString('pt-BR') : ipus.toFixed(1).replace('.', ',');
  $('m-util').textContent = pct(tween('util', m.utilization));
  $('m-wait').textContent = pct(tween('wait', m.waitFraction));
  $('m-idle').textContent = pct(tween('idle', m.idleFraction));

  const bar = $('hitbar');
  bar.replaceChildren(...LEVELS.map(l => {
    const s = document.createElement('span');
    s.style.width = (m.hitRate[l] * 100) + '%'; s.style.background = COLORS[l]; s.title = l;
    return s;
  }));
  const list = $('hitlist');
  const items: Array<{ label: string; color: string; v: number }> = collapseCaches
    ? [{ label: 'cache (dentro do chip)', color: COLORS.L2, v: m.hitRate.L1 + m.hitRate.L2 + m.hitRate.L3 },
       { label: 'RAM', color: COLORS.RAM, v: m.hitRate.RAM }, { label: STORAGE[c.storage].curto, color: COLORS.SSD, v: m.hitRate.SSD }]
    : LEVELS.map(l => ({ label: l === 'SSD' ? STORAGE[c.storage].curto : l, color: COLORS[l], v: m.hitRate[l] }));
  list.replaceChildren(...items.map(it => {
    const s = document.createElement('span');
    const dot = document.createElement('i'); dot.style.background = it.color;
    s.append(dot, `${it.label} ${pct(it.v)}`);
    return s;
  }));

  // extras dos níveis 4 e 5
  const extra: string[] = [];
  if (c.pipeline) extra.push(`instruções: ${pct(m.l1iHitRate)} vindas da L1i`);
  if (c.scheduler) extra.push(`trocas de contexto na janela: ${m.switches}`);
  const ex = $('extra');
  if (c.storage === 'hdd') extra.push(`buscas do HD na janela: ${m.seeks} (cada uma move a cabeça de leitura)`);
  ex.textContent = extra.join('; ');
  ex.hidden = extra.length === 0;
  const st = STORAGE[c.storage].curto;
  $('lat').textContent = `Ciclo ${sim.cycle.toLocaleString('pt-BR')}, ${m.timeUs.toLocaleString('pt-BR', { maximumFractionDigits: 1 })} µs simulados. Latência total até o núcleo a ${c.clockGHz.toFixed(1).replace('.', ',')} GHz: L1 ${m.latencies.L1}, L2 ${m.latencies.L2}, L3 ${m.latencies.L3}, RAM ${m.latencies.RAM.toLocaleString('pt-BR')} (${c.ramNs} ns), ${st} ${m.latencies.SSD.toLocaleString('pt-BR')} ciclos.`;
}
