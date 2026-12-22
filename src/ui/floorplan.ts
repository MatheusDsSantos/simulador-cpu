/* floorplan.ts — prancha 2: o processador e a memória (BRIEF §5, §9, §10).
   Layout lógico de 900 px de largura, escalado para o container. Da esquerda para a direita,
   na ordem da distância: armazenamento, RAM, L3 (altura total), um barramento vertical, e uma linha
   por núcleo com L2, L1 e o bloco do núcleo, que contém uma faixa por thread de hardware.
   Embaixo, as cotas: uma linha de medida de cada nível até o núcleo, com a latência. Quanto mais
   comprida a cota, mais longe o dado, mais tempo o núcleo espera. Ao lado, o carimbo da prancha.

   Níveis de detalhe:
   1 núcleo + RAM (caches escondidas) · 2 + caches · 3 + vários núcleos e SMT ·
   4 + pipeline de 5 estágios, registradores e L1i · 5 + fila do escalonador do SO */
import { STAGES, STAGE_NAMES, STORAGE, type Simulator, type Level, type LRU, type PipeSlot } from '../sim/engine';
import { pathFor, pointAt, progress } from './particles';
import {
  COLORS, INK, GRAPHITE, RULE, RULE_STRONG, SHEET, WASH, GREEN_FILL, ORANGE_FILL, IDLE_FILL,
  font, rrect, cota, hatch, carimbo, blockBox, blockLabel, num, type Rect,
} from './theme';

export { COLORS } from './theme';
export type { Rect } from './theme';

export const BASE_W = 900;
const COL = { ssd: { x: 20, w: 82 }, ram: { x: 122, w: 104 }, l3: { x: 252, w: 86 }, l2: { x: 364, w: 64 }, l1: { x: 450, w: 48 }, core: { x: 522, w: 358 } };
const ROW_GAP = 14, TOP = 54, QUEUE_H = 48, COTA_GAP = 21;
const RECENT_CYCLES = 40; // o bloco de origem de um acesso recente ganha borda na sua cor
const REG_RECENT = 30;    // registrador escrito há menos de N ciclos acende

export interface Lane extends Rect { key: string; stages?: Rect[] }
export interface Row { y: number; h: number; mid: number; l2: Rect; l1: Rect; l1i?: Rect; core: Rect; core3d: Rect; regs?: Rect; lanes: Lane[] }
export interface Geometry {
  h: number; rows: Row[]; busX: number; midAll: number; ssd: Rect; ram: Rect; l3: Rect;
  /** selos "ver em 3D" */
  ram3d: Rect; ssd3d: Rect;
  showCaches: boolean; showPipeline: boolean;
  /** fila do escalonador (nível 5) */
  queue?: { label: Rect; chips: Rect[] };
  /** faixa das cotas e carimbo */
  cotasY: number; carimbo: Rect;
  chip: Rect;
}

/** nível de detalhe (BRIEF §10) */
export type DetailLevel = 1 | 2 | 3 | 4 | 5;

/** chave de seleção: 'ssd' | 'ram' | 'l3' | 'l2:i' | 'l1:i' | 'l1i:i' | 'core:i' | 'thread:i:t' | 'stage:i:t:k' | 'regs:i' | 'sched' | 'task:k' */
export type HitKey = string;

export const fmtBytes = (lines: number): string => {
  const b = lines * 64;
  return b >= 1048576 ? (b / 1048576).toFixed(b % 1048576 ? 1 : 0).replace('.', ',') + ' MB' : b >= 1024 ? (b / 1024) + ' KB' : b + ' B';
};
const fmtK = (n: number): string => n >= 10000 ? (n / 1000).toFixed(0) + 'k' : n >= 1000 ? (n / 1000).toFixed(1).replace('.', ',') + 'k' : String(n);

export class Floorplan {
  geo!: Geometry;
  hot: HitKey | null = null;
  level: DetailLevel = 3;
  private ctx: CanvasRenderingContext2D;
  private scale = 1;
  /** quando o layout mudou pela ultima vez, para a planta entrar suave em vez de saltar */
  private laidOutAt = 0;
  /** fracao de ocupacao mostrada em cada barra, para ela nao pular de um quadro para o outro */
  private shownFill = new Map<string, number>();
  /** HD: raio mostrado da cabeça (caminha até a trilha pedida) */
  private headR = 0.5;

  constructor(private canvas: HTMLCanvasElement, private sim: Simulator) {
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas 2D indisponível');
    this.ctx = ctx;
    this.layout();
    new ResizeObserver(() => this.resize()).observe(canvas.parentElement as HTMLElement);
  }

  /** recalcula a geometria (chamar quando núcleos, threads ou nível mudam) */
  layout(): void {
    const c = this.sim.config, n = c.cores;
    const showCaches = this.level >= 2, showPipeline = this.level >= 4 && c.pipeline, showQueue = this.level >= 5 && c.scheduler;
    const top = TOP + (showQueue ? QUEUE_H : 0);
    // sem caches na tela, o bloco do núcleo ocupa o lugar delas
    const coreX = showCaches ? COL.core.x : COL.l3.x;
    const coreW = COL.core.x + COL.core.w - coreX;
    const rows: Row[] = [];
    let y = top;
    for (let i = 0; i < n; i++) {
      const threads = this.sim.cores[i].threads.length;
      // um núcleo só: linha mais alta, para o armazenamento caber com o seu desenho
      const rowH = showPipeline ? 42 + threads * 40 + 30 : n === 1 ? 176 : 108;
      const lanes: Lane[] = [];
      if (showPipeline) {
        for (let t = 0; t < threads; t++) {
          const lane: Lane = { x: coreX + 12, y: y + 42 + t * 40, w: coreW - 24, h: 36, key: `thread:${i}:${t}`, stages: [] };
          const bx = lane.x + 24, bw = (lane.w - 24 - 4 * 4) / 5;
          for (let k = 0; k < 5; k++) lane.stages!.push({ x: bx + k * (bw + 4), y: lane.y + 2, w: bw, h: 32 });
          lanes.push(lane);
        }
      } else {
        // as faixas começam abaixo do subtítulo do bloco para não cobri-lo
        const laneH = (rowH - 52) / threads - 4;
        for (let t = 0; t < threads; t++) lanes.push({ x: coreX + 12, y: y + 44 + t * (laneH + 4), w: coreW - 24, h: laneH, key: `thread:${i}:${t}` });
      }
      const row: Row = {
        y, h: rowH, mid: y + rowH / 2,
        l2: { x: COL.l2.x, y: y + 8, w: COL.l2.w, h: rowH - 16 },
        l1: { x: COL.l1.x, y: y + 8, w: COL.l1.w, h: rowH - 16 },
        core: { x: coreX, y, w: coreW, h: rowH },
        core3d: { x: coreX + coreW - 50, y: y + 7, w: 44, h: 18 },
        lanes,
      };
      if (showPipeline) {
        const half = (rowH - 16 - 6) / 2;
        row.l1 = { x: COL.l1.x, y: y + 8, w: COL.l1.w, h: half };
        row.l1i = { x: COL.l1.x, y: y + 8 + half + 6, w: COL.l1.w, h: half };
        row.regs = { x: coreX + 12, y: y + 42 + threads * 40 + 2, w: coreW - 24, h: 22 };
      }
      rows.push(row);
      y += rowH + ROW_GAP;
    }
    const stackH = y - ROW_GAP - top;
    const bottom = y - ROW_GAP;
    const nCotas = showCaches ? 5 : 2;
    const cotasY = bottom + 34;
    const carH = 4 * 19;
    const h = Math.max(cotasY + (nCotas - 1) * COTA_GAP + 22, cotasY - 8 + carH + 12);
    const chipX = (showCaches ? COL.l3.x : coreX) - 12;
    this.geo = {
      h, rows, showCaches, showPipeline, busX: showCaches ? COL.l3.x + COL.l3.w + 14 : coreX - 14, midAll: top + stackH / 2,
      ssd: { x: COL.ssd.x, y: top, w: COL.ssd.w, h: stackH },
      ram: { x: COL.ram.x, y: top, w: COL.ram.w, h: stackH },
      l3: { x: COL.l3.x, y: top, w: COL.l3.w, h: stackH },
      ram3d: { x: COL.ram.x + COL.ram.w - 50, y: top + 7, w: 44, h: 18 },
      ssd3d: { x: COL.ssd.x + COL.ssd.w - 50, y: top + stackH - 26, w: 44, h: 18 },
      cotasY,
      carimbo: { x: 572, y: cotasY - 8, w: 308, h: carH },
      chip: { x: chipX, y: top - 30, w: COL.core.x + COL.core.w + 12 - chipX, h: bottom + 10 - (top - 30) },
    };
    if (showQueue) {
      const chips: Rect[] = [];
      const cw = 52, gap = 6, x0 = 236;
      for (let k = 0; k < this.sim.tasks.length; k++) chips.push({ x: x0 + k * (cw + gap), y: 12, w: cw, h: 22 });
      this.geo.queue = { label: { x: COL.ssd.x, y: 8, w: 210, h: 30 }, chips };
    }
    this.laidOutAt = performance.now();
    this.shownFill.clear();
    this.resize();
  }

  resize(): void {
    const parent = this.canvas.parentElement as HTMLElement;
    // aba escondida: largura 0. Não redimensiona agora; a aba chama resize() quando aparece.
    if (!parent.clientWidth) return;
    const cssW = Math.max(200, parent.clientWidth - 22);
    this.scale = cssW / BASE_W;
    const cssH = this.geo.h * this.scale, dpr = window.devicePixelRatio || 1;
    this.canvas.style.height = cssH + 'px';
    this.canvas.width = Math.round(cssW * dpr);
    this.canvas.height = Math.round(cssH * dpr);
    this.ctx.setTransform(dpr * this.scale, 0, 0, dpr * this.scale, 0, 0);
  }

  /** qual peça está sob o ponteiro (coordenadas do evento) */
  hitTest(ev: MouseEvent): HitKey | null {
    const rect = this.canvas.getBoundingClientRect();
    const x = (ev.clientX - rect.left) / this.scale, y = (ev.clientY - rect.top) / this.scale;
    const inside = (b: Rect) => x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h;
    const g = this.geo;
    if (g.queue) {
      for (let k = 0; k < g.queue.chips.length; k++) if (inside(g.queue.chips[k])) return `task:${k}`;
      if (inside(g.queue.label)) return 'sched';
    }
    for (let i = 0; i < g.rows.length; i++) {
      const r = g.rows[i];
      for (let t = 0; t < r.lanes.length; t++) {
        const lane = r.lanes[t];
        if (lane.stages) for (let k = 0; k < 5; k++) if (inside(lane.stages[k])) return `stage:${i}:${t}:${k}`;
        if (inside(lane)) return lane.key;
      }
      if (r.regs && inside(r.regs)) return `regs:${i}`;
      if (inside(r.core3d)) return 'cpu3d';
      if (inside(r.core)) return `core:${i}`;
      if (g.showCaches && inside(r.l2)) return `l2:${i}`;
      if (g.showCaches && inside(r.l1)) return `l1:${i}`;
      if (r.l1i && inside(r.l1i)) return `l1i:${i}`;
    }
    if (inside(g.ssd3d)) return 'storage3d';
    if (inside(g.ssd)) return 'ssd';
    if (inside(g.ram3d)) return 'ram3d';
    if (inside(g.ram)) return 'ram';
    if (g.showCaches && inside(g.l3)) return 'l3';
    if (y >= g.cotasY - 12 && x < g.carimbo.x - 10) return 'bus';
    return null;
  }

  // ---------- primitivas ----------
  private block(b: Rect, key: HitKey, title: string, sub: string, color: string, active: boolean): void {
    blockBox(this.ctx, b, { active, color, hot: this.hot === key });
    blockLabel(this.ctx, b, title, sub);
  }

  /** grade de ocupação com envelhecimento LRU: a mais recente é a mais escura */
  private cells(lru: LRU, b: Rect, color: string, maxCells: number): void {
    const ctx = this.ctx;
    const lines = lru.size, shown = Math.min(lines, maxCells), per = lines / shown;
    const areaH = Math.max(8, b.h - 50);
    const cols = Math.max(1, Math.ceil(Math.sqrt(shown * (b.w - 20) / areaH))), rows = Math.ceil(shown / cols);
    const cw = Math.min((b.w - 20) / cols, areaH / rows);
    const filled = Math.round(lru.count / per);
    for (let i = 0; i < shown; i++) {
      const x = b.x + 10 + (i % cols) * cw, y = b.y + 42 + Math.floor(i / cols) * cw;
      ctx.fillStyle = i < filled ? color : WASH;
      ctx.globalAlpha = i < filled ? 0.3 + 0.7 * (i / Math.max(1, filled)) : 1;
      ctx.fillRect(x + 1, y + 1, cw - 2, cw - 2);
    }
    ctx.globalAlpha = 1;
  }

  /** barra de ocupação (L3, RAM), caminhando até o valor real em vez de saltar */
  private fillbar(lru: LRU, b: Rect, color: string, key: string, label?: string): void {
    const ctx = this.ctx;
    const bx = b.x + 10, by = b.y + 46, bw = b.w - 20, bh = b.h - 70;
    ctx.fillStyle = WASH; ctx.fillRect(bx, by, bw, bh);
    const real = Math.min(1, lru.count / lru.size);
    const prev = this.shownFill.get(key);
    const f = prev == null ? real : prev + (real - prev) * 0.12;
    this.shownFill.set(key, f);
    if (f > 0) { ctx.fillStyle = color; ctx.globalAlpha = 0.55; ctx.fillRect(bx, by + bh * (1 - f), bw, bh * f); ctx.globalAlpha = 1; }
    // marcas de escala a cada 25%, como numa régua
    ctx.strokeStyle = RULE_STRONG; ctx.lineWidth = 0.75; ctx.beginPath();
    for (let k = 1; k < 4; k++) { const yy = by + bh * k / 4; ctx.moveTo(bx + bw - 5, yy); ctx.lineTo(bx + bw, yy); }
    ctx.stroke();
    font(ctx, 12, 400, 'semi-condensed'); ctx.fillStyle = GRAPHITE;
    ctx.fillText(Math.round(f * 100) + '% ' + (label ?? 'cheia'), bx, b.y + b.h - 9);
  }

  /** selo "3D": abre o inspetor da peça */
  private badge(b: Rect, key: HitKey, icon: (x: number, y: number, fg: string) => void): void {
    const ctx = this.ctx, hot = this.hot === key;
    rrect(ctx, b.x, b.y, b.w, b.h, 3);
    ctx.fillStyle = hot ? INK : SHEET; ctx.fill();
    ctx.strokeStyle = INK; ctx.lineWidth = 1; ctx.stroke();
    const fg = hot ? SHEET : INK;
    icon(b.x + 6, b.y + 4, fg);
    font(ctx, 11, 650); ctx.fillStyle = fg; ctx.textBaseline = 'middle';
    ctx.fillText('3D', b.x + 25, b.y + b.h / 2 + 0.5);
    ctx.textBaseline = 'alphabetic';
  }

  private dimmIcon = (x: number, y: number, fg: string): void => {
    const ctx = this.ctx;
    ctx.strokeStyle = fg; ctx.lineWidth = 1; ctx.strokeRect(x + 0.5, y + 0.5, 15, 9);
    ctx.fillStyle = fg; for (let i = 0; i < 3; i++) ctx.fillRect(x + 2.5 + i * 4.3, y + 2.5, 3, 3);
    ctx.fillStyle = COLORS.RAM; for (let i = 0; i < 6; i++) ctx.fillRect(x + 1.8 + i * 2.3, y + 7, 1.4, 2);
  };

  private chipIcon = (x: number, y: number, fg: string): void => {
    const ctx = this.ctx;
    ctx.strokeStyle = fg; ctx.lineWidth = 1; ctx.strokeRect(x + 2.5, y + 0.5, 10, 10);
    ctx.fillStyle = COLORS.L1; ctx.fillRect(x + 5.5, y + 3.5, 4, 4);
    ctx.fillStyle = fg; for (let i = 0; i < 3; i++) { ctx.fillRect(x, y + 2 + i * 3, 1.6, 1.4); ctx.fillRect(x + 13.4, y + 2 + i * 3, 1.6, 1.4); }
  };

  private diskIcon = (x: number, y: number, fg: string): void => {
    const ctx = this.ctx;
    ctx.strokeStyle = fg; ctx.lineWidth = 1; ctx.strokeRect(x + 0.5, y + 0.5, 15, 9);
    ctx.beginPath(); ctx.arc(x + 6, y + 5, 3.2, 0, Math.PI * 2); ctx.stroke();
    ctx.fillStyle = COLORS.SSD; ctx.fillRect(x + 11, y + 3, 2.5, 4);
  };

  /** um estágio do pipeline com a instrução que está nele */
  private stageBox(b: Rect, key: HitKey, k: number, slot: PipeSlot | null, cyc: number): void {
    const ctx = this.ctx;
    let fill = SHEET, stroke = RULE, chip = '';
    if (slot) {
      const stalled = slot.progressAt < cyc - 1 || (slot.left > 0 && (k === 3 || k === 0));
      fill = stalled ? ORANGE_FILL : GREEN_FILL;
      stroke = stalled ? (slot.level ? COLORS[slot.level] : COLORS.RAM) : COLORS.L1;
      const ins = slot.ins;
      if (k === 3 && slot.left > 0 && ins.type === 'load') chip = `${slot.level} · ${slot.left}`;
      else if (k === 0 && slot.left > 0) chip = `${slot.level} · ${slot.left}`;
      else if (k === 2 && ins.type === 'compute') chip = `calc · ${slot.left}`;
      else chip = ins.type === 'compute' ? 'calc' : 'load';
    }
    rrect(ctx, b.x, b.y, b.w, b.h, 2); ctx.fillStyle = fill; ctx.fill();
    ctx.strokeStyle = this.hot === key ? INK : stroke; ctx.lineWidth = this.hot === key ? 1.5 : 1; ctx.stroke();
    font(ctx, 10.5, 400, 'semi-condensed'); ctx.fillStyle = GRAPHITE; ctx.textBaseline = 'alphabetic';
    ctx.fillText(STAGE_NAMES[STAGES[k]], b.x + 5, b.y + 12, b.w - 8);
    if (chip) { font(ctx, 11.5, 560, 'semi-condensed'); ctx.fillStyle = INK; ctx.fillText(chip.replace('SSD', this.sim.config.storage === 'hdd' ? 'HD' : 'SSD'), b.x + 5, b.y + 26, b.w - 8); }
  }

  /** desenho do armazenamento: prato e braço no HD, chips de NAND nos SSDs */
  private storageGlyph(b: Rect): void {
    const ctx = this.ctx, sim = this.sim, c = sim.config;
    const R = Math.max(14, Math.min(34, (b.w - 20) / 2, (b.h - 110) / 2.4));
    const cx = b.x + b.w / 2, cy = b.y + 50 + R;
    let used = b.y + 50;
    if (c.storage === 'hdd') {
      ctx.strokeStyle = INK; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.arc(cx, cy, R, 0, Math.PI * 2); ctx.stroke();
      ctx.strokeStyle = RULE; ctx.beginPath(); ctx.arc(cx, cy, R * 0.66, 0, Math.PI * 2); ctx.arc(cx, cy, R * 0.36, 0, Math.PI * 2); ctx.stroke();
      // o prato gira: 7200 rpm (aqui, no ritmo dos ciclos simulados)
      const ang = (sim.cycle / 9000) * Math.PI * 2;
      ctx.strokeStyle = RULE_STRONG; ctx.beginPath();
      for (let k = 0; k < 3; k++) { const a = ang + k * 2.094; ctx.moveTo(cx + Math.cos(a) * R * 0.2, cy + Math.sin(a) * R * 0.2); ctx.lineTo(cx + Math.cos(a) * R * 0.95, cy + Math.sin(a) * R * 0.95); }
      ctx.stroke();
      ctx.fillStyle = INK; ctx.beginPath(); ctx.arc(cx, cy, 2.5, 0, Math.PI * 2); ctx.fill();
      // o braço: a cabeça vai até a trilha da última página pedida
      const page = sim.lastDiskPage === -Infinity ? 0 : sim.lastDiskPage;
      const target = 0.3 + ((Math.floor(page / c.pageLines) * 37) % 100) / 100 * 0.62;
      this.headR += (target - this.headR) * 0.08;
      const px = cx + R * 0.95, py = cy + R + 6;
      const hx = cx + Math.cos(-2.2) * R * this.headR * 1.05, hy = cy + Math.sin(-2.2) * R * this.headR * 0.4 + R * this.headR * 0.3;
      const seeking = sim.cycle - sim.lastSeekAt < sim.latencyFor('SSD');
      ctx.strokeStyle = seeking ? COLORS.SSD : INK; ctx.lineWidth = 2.2;
      ctx.beginPath(); ctx.moveTo(px, py); ctx.lineTo(hx, hy); ctx.stroke();
      ctx.fillStyle = seeking ? COLORS.SSD : INK; ctx.beginPath(); ctx.arc(px, py, 3.2, 0, Math.PI * 2); ctx.fill();
      ctx.fillRect(hx - 2, hy - 2, 4, 4);
      font(ctx, 11.5, seeking ? 600 : 400, 'semi-condensed'); ctx.fillStyle = seeking ? COLORS.SSD : GRAPHITE;
      ctx.fillText(seeking ? 'buscando…' : 'cabeça parada', b.x + 10, cy + R + 24, b.w - 16);
      used = cy + R + 28;
    } else {
      // SSD: chips de NAND e a controladora
      const w = (b.w - 26) / 2, h = 14;
      ctx.lineWidth = 1;
      for (let k = 0; k < 4; k++) {
        const x = b.x + 10 + (k % 2) * (w + 6), y = b.y + 48 + Math.floor(k / 2) * (h + 5);
        ctx.fillStyle = WASH; ctx.fillRect(x, y, w, h); ctx.strokeStyle = RULE_STRONG; ctx.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);
      }
      used = b.y + 48 + 2 * (h + 5);
      if (b.h > 150) {
        font(ctx, 11.5, 400, 'semi-condensed'); ctx.fillStyle = GRAPHITE;
        ctx.fillText('NAND: nada', b.x + 10, used + 12); ctx.fillText('se move', b.x + 10, used + 25);
        used += 28;
      }
    }
    font(ctx, 11.5, 400, 'semi-condensed'); ctx.fillStyle = GRAPHITE;
    const tail = b.y + b.h - 44;
    if (tail - 6 > used) { ctx.fillText('tudo cabe', b.x + 10, tail); ctx.fillText('aqui', b.x + 10, tail + 13); }
  }

  // ---------- desenho ----------
  draw(): void {
    const ctx = this.ctx, g = this.geo, sim = this.sim, c = sim.config, cyc = sim.cycle;
    if (!this.canvas.width || !(this.canvas.parentElement as HTMLElement).clientWidth) return;
    ctx.clearRect(0, 0, BASE_W, g.h);
    const top = g.ssd.y;

    // entrada suave: depois de mudar o layout, a planta aparece em vez de saltar
    const age = (performance.now() - this.laidOutAt) / 260;
    const enter = age >= 1 ? 1 : 1 - Math.pow(1 - Math.max(0, age), 3);
    if (enter < 1) { ctx.save(); ctx.globalAlpha = enter; ctx.translate(0, (1 - enter) * 6); }

    // fora do chip: hachura atrás do armazenamento e da RAM (como parede numa planta)
    hatch(ctx, { x: 10, y: g.chip.y, w: g.chip.x - 20, h: g.chip.h }, 10);
    // o contorno do chip (o die): tudo que está dentro anda no ritmo do clock
    ctx.fillStyle = SHEET; ctx.fillRect(g.chip.x, g.chip.y, g.chip.w, g.chip.h);
    ctx.strokeStyle = INK; ctx.lineWidth = 1.5; ctx.strokeRect(g.chip.x, g.chip.y, g.chip.w, g.chip.h);

    // fila do escalonador (nível 5)
    if (g.queue) {
      font(ctx, 13, 620); ctx.fillStyle = this.hot === 'sched' ? INK : INK; ctx.textBaseline = 'alphabetic';
      ctx.fillText('Threads de software', g.queue.label.x, 22);
      font(ctx, 11.5, 400, 'semi-condensed'); ctx.fillStyle = GRAPHITE;
      ctx.fillText(`fila do SO, quantum de ${num(c.quantum)} ciclos`, g.queue.label.x, 36);
      for (let k = 0; k < g.queue.chips.length; k++) {
        const chip = g.queue.chips[k], t = sim.tasks[k];
        const running = !!t.running;
        rrect(ctx, chip.x, chip.y, chip.w, chip.h, 2);
        ctx.fillStyle = running ? GREEN_FILL : IDLE_FILL; ctx.fill();
        ctx.strokeStyle = this.hot === `task:${k}` ? INK : running ? COLORS.L1 : RULE; ctx.lineWidth = 1; ctx.stroke();
        font(ctx, 11.5, 560, 'semi-condensed'); ctx.fillStyle = INK; ctx.textBaseline = 'middle';
        ctx.fillText(`T${k} ${running ? 'N' + t.running!.coreId : 'fila'}`, chip.x + 6, chip.y + chip.h / 2);
        ctx.textBaseline = 'alphabetic';
        font(ctx, 10.5, 400, 'semi-condensed'); ctx.fillStyle = GRAPHITE;
        ctx.fillText(fmtK(t.instr), chip.x + 6, chip.y + chip.h + 11);
      }
    }

    // fios
    ctx.strokeStyle = RULE_STRONG; ctx.lineWidth = 1; ctx.beginPath();
    ctx.moveTo(g.ssd.x + g.ssd.w, g.midAll); ctx.lineTo(g.ram.x, g.midAll);
    if (g.showCaches) {
      ctx.moveTo(g.ram.x + g.ram.w, g.midAll); ctx.lineTo(g.l3.x, g.midAll);
      ctx.moveTo(g.l3.x + g.l3.w, g.midAll); ctx.lineTo(g.busX, g.midAll);
    } else {
      ctx.moveTo(g.ram.x + g.ram.w, g.midAll); ctx.lineTo(g.busX, g.midAll);
    }
    ctx.moveTo(g.busX, g.rows[0].mid); ctx.lineTo(g.busX, g.rows[g.rows.length - 1].mid);
    for (const r of g.rows) {
      if (g.showCaches) {
        ctx.moveTo(g.busX, r.mid); ctx.lineTo(r.l2.x, r.mid);
        ctx.moveTo(r.l2.x + r.l2.w, r.mid); ctx.lineTo(r.l1.x, r.mid);
        const l1mid = r.l1.y + r.l1.h / 2;
        ctx.moveTo(r.l1.x + r.l1.w, l1mid); ctx.lineTo(r.core.x, l1mid);
        if (r.l1i) { const im = r.l1i.y + r.l1i.h / 2; ctx.moveTo(r.l2.x + r.l2.w, im); ctx.lineTo(r.l1i.x, im); ctx.moveTo(r.l1i.x + r.l1i.w, im); ctx.lineTo(r.core.x, im); }
      } else {
        ctx.moveTo(g.busX, r.mid); ctx.lineTo(r.core.x, r.mid);
      }
    }
    ctx.stroke();

    // rótulos de zona
    font(ctx, 12.5, 600, 'semi-condensed'); ctx.fillStyle = INK; ctx.textBaseline = 'alphabetic';
    ctx.fillText('fora do chip', g.ssd.x, top - 12);
    ctx.fillText('dentro do chip (o die)', g.chip.x + 10, top - 12);
    font(ctx, 11.5, 400, 'semi-condensed'); ctx.fillStyle = GRAPHITE;
    ctx.fillText('mais longe do núcleo', g.ssd.x + 72, top - 12);
    ctx.fillText('mais perto →', g.showCaches ? COL.l1.x - 22 : g.chip.x + 150, top - 12);

    // atividade recente por nível (para destacar o bloco de origem)
    const recent: Record<Level, number> = { L1: 0, L2: 0, L3: 0, RAM: 0, SSD: 0 };
    for (const p of sim.particles) if (cyc - p.start < RECENT_CYCLES) recent[p.level]++;

    const st = STORAGE[c.storage];
    const ssdTitle = c.storage === 'hdd' ? 'HD' : 'SSD';
    const ssdSub = (c.storage === 'nvme' ? 'NVMe, ' : c.storage === 'sata' ? 'SATA, ' : '') + `${num(c.ssdNs)} ns`;
    this.block(g.ssd, 'ssd', ssdTitle, ssdSub, COLORS.SSD, recent.SSD > 0);
    this.storageGlyph(g.ssd);
    this.badge(g.ssd3d, 'storage3d', this.diskIcon);
    this.block(g.ram, 'ram', 'RAM', c.ramNs + ' ns', COLORS.RAM, recent.RAM > 0);
    this.fillbar(sim.ram, g.ram, COLORS.RAM, 'ram', 'de ' + fmtBytes(c.ramLines));
    this.badge(g.ram3d, 'ram3d', this.dimmIcon);
    if (g.showCaches) {
      this.block(g.l3, 'l3', 'L3', fmtBytes(c.l3Lines), COLORS.L3, recent.L3 > 0);
      this.fillbar(sim.l3, g.l3, COLORS.L3, 'l3');
    }

    for (let i = 0; i < g.rows.length; i++) {
      const r = g.rows[i], core = sim.cores[i];
      if (g.showCaches) {
        this.block(r.l2, `l2:${i}`, 'L2', fmtBytes(c.l2Lines), COLORS.L2, recent.L2 > 0); this.cells(core.l2, r.l2, COLORS.L2, 64);
        this.block(r.l1, `l1:${i}`, r.l1i ? 'L1d' : 'L1', '', COLORS.L1, recent.L1 > 0); this.cells(core.l1, r.l1, COLORS.L1, r.l1i ? 16 : 32);
        if (r.l1i) { this.block(r.l1i, `l1i:${i}`, 'L1i', '', COLORS.L1, false); this.cells(core.l1i, r.l1i, COLORS.L1, 16); }
      }
      const smt = core.threads.length === 2 ? 'SMT ligado, 2 threads' : '1 thread';
      const sub = c.clockGHz.toFixed(1).replace('.', ',') + ' GHz, ' + smt + (g.showCaches ? '' : ', caches escondidas') + (g.showPipeline ? ', pipeline de 5 estágios' : '');
      this.block(r.core, `core:${i}`, 'Núcleo ' + i, sub, INK, false);
      if (i === 0) this.badge(r.core3d, 'cpu3d', this.chipIcon);
      for (let t = 0; t < r.lanes.length; t++) {
        const lane = r.lanes[t], th = core.threads[t];
        if (lane.stages) {
          font(ctx, 11.5, 600, 'semi-condensed'); ctx.fillStyle = GRAPHITE; ctx.textBaseline = 'middle';
          ctx.fillText('T' + t, lane.x, lane.y + lane.h / 2);
          ctx.textBaseline = 'alphabetic';
          for (let k = 0; k < 5; k++) this.stageBox(lane.stages[k], `stage:${i}:${t}:${k}`, k, th.task ? th.pipe[k] : null, cyc);
          continue;
        }
        let fill = IDLE_FILL, stroke = RULE, label = th.task ? 'pegando a próxima instrução' : 'sem tarefa (ociosa)';
        if (th.state === 'compute') {
          fill = GREEN_FILL; stroke = COLORS.L1;
          label = `executando, ${th.remaining} ciclo${th.remaining === 1 ? '' : 's'} restante${th.remaining === 1 ? '' : 's'}`;
        } else if (th.state === 'wait') {
          fill = ORANGE_FILL; stroke = th.lastLevel ? COLORS[th.lastLevel] : COLORS.RAM;
          const from = th.lastLevel === 'SSD' ? st.curto : th.lastLevel;
          label = `esperando dado ${th.lastLevel === 'SSD' ? 'do' : 'da'} ${from}, chega em ${num(Math.max(0, th.doneAt - cyc))} ciclos`;
        }
        rrect(ctx, lane.x, lane.y, lane.w, lane.h, 2); ctx.fillStyle = fill; ctx.fill();
        ctx.strokeStyle = this.hot === lane.key ? INK : stroke; ctx.lineWidth = 1; ctx.stroke();
        ctx.fillStyle = INK; ctx.textBaseline = 'middle';
        const who = th.task && c.scheduler ? `T${th.task.id} ` : '';
        font(ctx, 13, 600, 'semi-condensed'); ctx.fillText(`Thread ${t}`, lane.x + 9, lane.y + lane.h / 2);
        font(ctx, 13, 400, 'semi-condensed'); ctx.fillText(`${who}${label}`, lane.x + 70, lane.y + lane.h / 2);
        ctx.textBaseline = 'alphabetic';
      }
      // registradores (latência 0): acendem quando uma instrução termina em "escrever"
      if (r.regs) {
        const n = core.regWritten.length, gap = 3, w = (r.regs.w - 34 - gap * (n - 1)) / n;
        font(ctx, 11, 600, 'semi-condensed'); ctx.fillStyle = this.hot === `regs:${i}` ? INK : GRAPHITE; ctx.textBaseline = 'middle';
        ctx.fillText('regs', r.regs.x, r.regs.y + r.regs.h / 2);
        for (let k = 0; k < n; k++) {
          const x = r.regs.x + 34 + k * (w + gap), age = cyc - core.regWritten[k];
          const lit = core.regWritten[k] >= 0 && age < REG_RECENT;
          rrect(ctx, x, r.regs.y + 2, w, r.regs.h - 4, 2);
          ctx.fillStyle = lit ? COLORS.L1 : SHEET; ctx.globalAlpha = lit ? 0.25 + 0.75 * (1 - age / REG_RECENT) : 1; ctx.fill(); ctx.globalAlpha = 1;
          ctx.strokeStyle = lit ? COLORS.L1 : RULE; ctx.lineWidth = 1; ctx.stroke();
          font(ctx, 10.5, 500, 'semi-condensed'); ctx.fillStyle = INK;
          ctx.fillText('r' + k, x + 4, r.regs.y + r.regs.h / 2);
        }
        ctx.textBaseline = 'alphabetic';
      }
    }

    // cotas: de cada nível até o núcleo, com a latência total
    this.drawCotas();
    carimbo(ctx, g.carimbo, [
      ['Prancha 2 de 3', 'Processador e memória'],
      ['Escala', '1 linha = 64 bytes, capacidades reduzidas'],
      ['Disco', `${st.curto} ${c.storage === 'hdd' ? '150' : '50'} vezes mais rápido que o real`],
      ['Relógio', `${c.clockGHz.toFixed(1).replace('.', ',')} GHz, ciclo ${num(cyc)}, ${num(cyc / (c.clockGHz * 1000), 1)} µs`],
    ]);

    // partículas
    for (const p of sim.particles) {
      const f = progress(p, cyc);
      if (f === null) continue;
      const pos = pointAt(pathFor(g, p), f);
      ctx.beginPath(); ctx.arc(pos.x, pos.y, p.kind === 'instr' ? 4 : 5, 0, Math.PI * 2);
      ctx.fillStyle = COLORS[p.level]; ctx.fill();
      ctx.strokeStyle = SHEET; ctx.lineWidth = 1.5; ctx.stroke();
      if (p.kind === 'instr') { ctx.beginPath(); ctx.arc(pos.x, pos.y, 1.5, 0, Math.PI * 2); ctx.fillStyle = SHEET; ctx.fill(); }
    }

    if (enter < 1) ctx.restore();
  }

  private drawCotas(): void {
    const ctx = this.ctx, g = this.geo, sim = this.sim, c = sim.config;
    const coreX = g.rows[0].core.x;
    const lat = sim.latencies();
    const st = STORAGE[c.storage];
    const storageLabel = c.storage === 'hdd'
      ? `${st.curto} até o núcleo: ${num(lat.SSD)} ciclos com busca, ${num(sim.latencyFor('RAM') + Math.round(c.hddSeqNs * c.clockGHz))} sem`
      : `${st.curto} até o núcleo: ${num(lat.SSD)} ciclos (${num(c.ssdNs)} ns no disco)`;
    const items: Array<{ x: number; label: string; short?: string; color: string }> = [
      { x: g.ssd.x, label: storageLabel, short: `${st.curto}: ${num(lat.SSD)} ciclos`, color: COLORS.SSD },
      { x: g.ram.x, label: `RAM: ${num(lat.RAM)} ciclos (${c.ramNs} ns, não encolhe com o clock)`, short: `RAM: ${num(lat.RAM)} ciclos (${c.ramNs} ns)`, color: COLORS.RAM },
    ];
    if (g.showCaches) items.push(
      { x: g.l3.x, label: `L3: ${lat.L3} ciclos`, color: COLORS.L3 },
      { x: g.rows[0].l2.x, label: `L2: ${lat.L2}`, color: COLORS.L2 },
      { x: g.rows[0].l1.x, label: `L1: ${lat.L1}`, color: COLORS.L1 },
    );
    // traço de chamada vertical na borda do núcleo, onde todas as cotas terminam
    const y0 = g.cotasY - 10, y1 = g.cotasY + (items.length - 1) * COTA_GAP + 8;
    ctx.strokeStyle = RULE_STRONG; ctx.lineWidth = 0.75; ctx.setLineDash([3, 3]);
    ctx.beginPath(); ctx.moveTo(coreX, g.chip.y + g.chip.h); ctx.lineTo(coreX, y1); ctx.stroke();
    ctx.setLineDash([]);
    font(ctx, 11.5, 400, 'semi-condensed'); ctx.fillStyle = GRAPHITE;
    ctx.fillText('até o núcleo', coreX + 6, y0 - 4);
    items.forEach((it, k) => {
      const hot = this.hot === 'bus';
      font(ctx, 12, k === 0 ? 600 : 500, 'semi-condensed');
      const label = it.short && ctx.measureText(it.label).width > coreX - it.x - 16 ? it.short : it.label;
      cota(ctx, it.x, coreX, g.cotasY + k * COTA_GAP, label, hot ? INK : it.color === COLORS.SSD ? '#b8322f' : INK, { strong: k === 0 });
      ctx.fillStyle = it.color; ctx.fillRect(it.x - 1, g.cotasY + k * COTA_GAP - 2.5, 4, 5);
    });
  }
}
