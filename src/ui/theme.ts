/* theme.ts — o vocabulário visual das três pranchas: cores, tipo e os elementos de desenho técnico
   (cota, carimbo, hachura). As pranchas desenham em Canvas 2D num espaço lógico de 900 px de largura.

   Cota: a linha de medida de uma planta baixa, com os traços de chamada nas pontas e o valor no
   meio. Aqui ela mede tempo (ns, ciclos) e largura (bits, GB/s): é o elemento que dá identidade às
   pranchas e diz, sem texto corrido, quanto custa ir de um lugar ao outro. */
import type { Level } from '../sim/engine';

export const INK = '#14202b';
export const GRAPHITE = '#55626d';
export const RULE = '#cdd6d8';
export const RULE_STRONG = '#9eadb2';
export const PAPER = '#edf1f0';
export const SHEET = '#fbfcfb';
export const WASH = '#e4eae9';
export const COLORS: Record<Level, string> = { L1: '#1d9e75', L2: '#378add', L3: '#7f77dd', RAM: '#ef9f27', SSD: '#e24b4a' };
export const GDDR = '#c8651b';
export const PCIE = '#4257b2';
export const WAIT = '#e9a23b';
export const GREEN_FILL = '#dff3ec';
export const ORANGE_FILL = '#fcefd9';
export const IDLE_FILL = '#e9eeed';
export const FONT = "'Archivo', system-ui, sans-serif";

export type Stretch = 'normal' | 'semi-condensed' | 'condensed' | 'semi-expanded' | 'expanded';

/** define a fonte; `stretch` usa o eixo de largura da Archivo onde o navegador suporta */
export function font(ctx: CanvasRenderingContext2D, size: number, weight = 400, stretch: Stretch = 'normal'): void {
  ctx.font = `${weight} ${size}px ${FONT}`;
  const c = ctx as CanvasRenderingContext2D & { fontStretch?: string };
  if ('fontStretch' in c) c.fontStretch = stretch;
}

export interface Rect { x: number; y: number; w: number; h: number }

export function rrect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number): void {
  ctx.beginPath(); ctx.roundRect(x, y, w, h, r);
}

export const inside = (b: Rect, x: number, y: number): boolean => x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h;

/** cota horizontal de x1 a x2 na altura y, com o texto centrado sobre a linha */
export function cota(ctx: CanvasRenderingContext2D, x1: number, x2: number, y: number, label: string, color = INK, opts: { below?: string; strong?: boolean } = {}): void {
  ctx.save();
  ctx.strokeStyle = color; ctx.fillStyle = color;
  ctx.lineWidth = opts.strong ? 1.25 : 0.9;
  ctx.beginPath();
  ctx.moveTo(x1, y); ctx.lineTo(x2, y);
  // traços de chamada e a "barra" de arquitetura nas pontas
  for (const x of [x1, x2]) {
    ctx.moveTo(x, y - 5); ctx.lineTo(x, y + 5);
    ctx.moveTo(x - 3, y + 3); ctx.lineTo(x + 3, y - 3);
  }
  ctx.stroke();
  font(ctx, 12, opts.strong ? 600 : 500, 'semi-condensed');
  const w = ctx.measureText(label).width;
  const cx = (x1 + x2) / 2;
  const tx = Math.min(Math.max(cx - w / 2, x1 + 4), Math.max(x1 + 4, x2 - w - 4));
  ctx.fillStyle = SHEET; ctx.fillRect(tx - 3, y - 8, w + 6, 16);
  ctx.fillStyle = color; ctx.textBaseline = 'middle';
  ctx.fillText(label, tx, y + 0.5);
  if (opts.below) { font(ctx, 11, 400, 'semi-condensed'); ctx.fillStyle = GRAPHITE; ctx.fillText(opts.below, tx, y + 13); }
  ctx.textBaseline = 'alphabetic';
  ctx.restore();
}

/** cota vertical de y1 a y2 na coordenada x, texto à direita */
export function cotaV(ctx: CanvasRenderingContext2D, x: number, y1: number, y2: number, label: string, color = INK): void {
  ctx.save();
  ctx.strokeStyle = color; ctx.lineWidth = 0.9;
  ctx.beginPath();
  ctx.moveTo(x, y1); ctx.lineTo(x, y2);
  for (const y of [y1, y2]) { ctx.moveTo(x - 5, y); ctx.lineTo(x + 5, y); ctx.moveTo(x - 3, y + 3); ctx.lineTo(x + 3, y - 3); }
  ctx.stroke();
  font(ctx, 12, 500, 'semi-condensed');
  ctx.fillStyle = color; ctx.textBaseline = 'middle';
  ctx.fillText(label, x + 8, (y1 + y2) / 2);
  ctx.textBaseline = 'alphabetic';
  ctx.restore();
}

/** hachura a 45° dentro de um retângulo (marca "fora do chip") */
export function hatch(ctx: CanvasRenderingContext2D, b: Rect, gap = 9, color = RULE): void {
  ctx.save();
  ctx.beginPath(); ctx.rect(b.x, b.y, b.w, b.h); ctx.clip();
  ctx.strokeStyle = color; ctx.lineWidth = 0.7; ctx.beginPath();
  for (let d = -b.h; d < b.w; d += gap) { ctx.moveTo(b.x + d, b.y + b.h); ctx.lineTo(b.x + d + b.h, b.y); }
  ctx.stroke();
  ctx.restore();
}

/** carimbo: o bloco de título do desenho técnico, no canto inferior direito.
    linhas = [rótulo, valor]; a primeira é o nome da prancha (em destaque). */
export function carimbo(ctx: CanvasRenderingContext2D, b: Rect, linhas: Array<[string, string]>): void {
  ctx.save();
  ctx.fillStyle = SHEET; ctx.fillRect(b.x, b.y, b.w, b.h);
  ctx.strokeStyle = INK; ctx.lineWidth = 1.25; ctx.strokeRect(b.x, b.y, b.w, b.h);
  const rowH = b.h / linhas.length;
  ctx.lineWidth = 0.75;
  for (let i = 0; i < linhas.length; i++) {
    const y = b.y + i * rowH;
    if (i) { ctx.beginPath(); ctx.moveTo(b.x, y); ctx.lineTo(b.x + b.w, y); ctx.stroke(); }
    const [k, v] = linhas[i];
    font(ctx, 10.5, 400, 'condensed'); ctx.fillStyle = GRAPHITE; ctx.textBaseline = 'middle';
    ctx.fillText(k, b.x + 7, y + rowH / 2);
    const kw = 72;
    if (i) { ctx.beginPath(); ctx.moveTo(b.x + kw, y); ctx.lineTo(b.x + kw, y + rowH); ctx.stroke(); }
    font(ctx, i === 0 ? 13 : 11.5, i === 0 ? 650 : 500, i === 0 ? 'semi-expanded' : 'semi-condensed'); ctx.fillStyle = INK;
    ctx.fillText(v, b.x + kw + 8, y + rowH / 2 + 0.5, b.w - kw - 14);
  }
  ctx.textBaseline = 'alphabetic';
  ctx.restore();
}

/** caixa de bloco: folha branca, traço fino; destaque no hover e quando ativo */
export function blockBox(ctx: CanvasRenderingContext2D, b: Rect, opts: { active?: boolean; color?: string; hot?: boolean; fill?: string; r?: number } = {}): void {
  rrect(ctx, b.x, b.y, b.w, b.h, opts.r ?? 3);
  ctx.fillStyle = opts.fill ?? SHEET; ctx.fill();
  ctx.lineWidth = opts.active ? 2 : opts.hot ? 1.5 : 1;
  ctx.strokeStyle = opts.active ? (opts.color ?? INK) : opts.hot ? INK : RULE_STRONG;
  ctx.stroke();
}

/** título + subtítulo de bloco, no canto superior esquerdo */
export function blockLabel(ctx: CanvasRenderingContext2D, b: Rect, title: string, sub = '', pad = 10): void {
  font(ctx, 14, 620); ctx.fillStyle = INK; ctx.textBaseline = 'alphabetic';
  ctx.fillText(title, b.x + pad, b.y + 19);
  if (sub) { font(ctx, 12, 400, 'semi-condensed'); ctx.fillStyle = GRAPHITE; ctx.fillText(sub, b.x + pad, b.y + 34); }
}

/** formata watts, GB/s etc. com vírgula decimal */
export const num = (v: number, digits = 0): string => v.toLocaleString('pt-BR', { minimumFractionDigits: digits, maximumFractionDigits: digits });
