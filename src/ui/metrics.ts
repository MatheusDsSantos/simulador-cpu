/* metrics.ts — cartões de métricas, barra de hit rate, latências e contador de ciclos.
   Os números não saltam: cada cartão guarda o valor mostrado e caminha até o valor real,
   o que deixa a leitura calma mesmo com a simulação a mil ciclos por quadro. */
import { LEVELS, STORAGE, type Simulator } from '../sim/engine';
import { COLORS } from './floorplan';
import type { PowerReport } from '../sim/power';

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
  // contadas desde o início: uma busca dura mais que a janela recente inteira
  if (c.storage === 'hdd') extra.push(`buscas do HD desde o início: ${m.totals.seeks} em ${m.totals.hits.SSD} leituras do disco (cada busca move a cabeça de leitura)`);
  ex.textContent = extra.join('; ');
  ex.hidden = extra.length === 0;
  const st = STORAGE[c.storage].curto;
  $('lat').textContent = `Ciclo ${sim.cycle.toLocaleString('pt-BR')}, ${m.timeUs.toLocaleString('pt-BR', { maximumFractionDigits: 1 })} µs simulados. Latência total até o núcleo a ${c.clockGHz.toFixed(1).replace('.', ',')} GHz: L1 ${m.latencies.L1}, L2 ${m.latencies.L2}, L3 ${m.latencies.L3}, RAM ${m.latencies.RAM.toLocaleString('pt-BR')} (${c.ramNs} ns), ${st} ${m.latencies.SSD.toLocaleString('pt-BR')} ciclos.`;
}

/* ---------- prancha 1: energia ---------- */
const PARTES: Array<{ k: keyof PowerReport['partes']; label: string; color: string }> = [
  { k: 'gpu', label: 'placa de vídeo', color: '#c8651b' },
  { k: 'cpu', label: 'processador', color: COLORS.L1 },
  { k: 'placa', label: 'placa-mãe, ventoinhas, USB', color: '#9eadb2' },
  { k: 'ram', label: 'RAM', color: COLORS.RAM },
  { k: 'armazenamento', label: 'disco', color: COLORS.SSD },
];
const w0 = (v: number): string => Math.round(v).toLocaleString('pt-BR') + ' W';

export function renderPcMetrics(r: PowerReport): void {
  $('p-dc').textContent = w0(tween('p-dc', r.dc));
  $('p-wall').textContent = w0(tween('p-wall', r.tomada));
  $('p-load').textContent = pct(tween('p-load', r.carga));
  $('p-load').classList.toggle('bad', r.estado !== 'ok');
  $('p-heat').textContent = w0(tween('p-heat', r.calor));
  $('p-bar').replaceChildren(...PARTES.map(p => {
    const s = document.createElement('span');
    s.style.width = (r.partes[p.k] / r.dc * 100) + '%'; s.style.background = p.color; s.title = p.label;
    return s;
  }));
  $('p-list').replaceChildren(...PARTES.map(p => {
    const s = document.createElement('span');
    const i = document.createElement('i'); i.style.background = p.color;
    s.append(i, `${p.label} ${w0(r.partes[p.k])}`);
    return s;
  }));
  const ef = Math.round(r.dc / r.tomada * 100);
  $('p-note').textContent = (r.motivo ? r.motivo + ' ' : '') +
    `A fonte entrega ${w0(r.dc)} às peças e puxa ${w0(r.tomada)} da tomada (${ef}% de eficiência); a diferença, ${w0(r.calor)}, vira calor dentro dela. ` +
    `Nos picos, a placa de vídeo chega a ${w0(r.pico - r.dc + r.partes.gpu)}; no máximo da configuração, ${w0(r.gpuMax)}, o que pede ${r.conectoresGpu}.`;
}
