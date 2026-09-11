/* floorplan.ts — layout da planta + desenho + hit-test (BRIEF §5, §9, §10).
   Layout lógico de 900 px de largura, escalado para o container. Da esquerda para a direita,
   na ordem da distância: SSD, RAM, L3 (altura total), um barramento vertical, e uma linha por
   núcleo com L2, L1 e o bloco do núcleo, que contém uma faixa por thread de hardware.

   Níveis de detalhe:
   1 núcleo + RAM (caches escondidas) · 2 + caches · 3 + vários núcleos e SMT ·
   4 + pipeline de 5 estágios, registradores e L1i · 5 + fila do escalonador do SO */
import { STAGES, STAGE_NAMES, type Simulator, type Level, type LRU, type PipeSlot } from '../sim/engine';
import { pathFor, pointAt, progress } from './particles';

export const COLORS: Record<Level, string> = { L1: '#1d9e75', L2: '#378add', L3: '#7f77dd', RAM: '#ef9f27', SSD: '#e24b4a' };
const INK = '#1b2430', MUTED = '#5b6675', LINE = '#dde3ea', BG = '#eef1f5';
const CHIP_BG = '#f4f7fa', CHIP_EDGE = '#e4eaf1';
const GREEN_FILL = '#dff3ec', ORANGE_FILL = '#fdf1dc', IDLE_FILL = '#eceff3';
const SANS = "'IBM Plex Sans', system-ui, sans-serif";
const MONO = "'IBM Plex Mono', ui-monospace, monospace";

export const BASE_W = 900;
const COL = { ssd: { x: 20, w: 76 }, ram: { x: 120, w: 104 }, l3: { x: 250, w: 84 }, l2: { x: 362, w: 64 }, l1: { x: 448, w: 46 }, core: { x: 520, w: 360 } };
const ROW_GAP = 14, TOP = 46, QUEUE_H = 44;
const RECENT_CYCLES = 40; // o bloco de origem de um acesso recente ganha borda na sua cor
const REG_RECENT = 30;    // registrador escrito há menos de N ciclos acende

export interface Rect { x: number; y: number; w: number; h: number }
export interface Lane extends Rect { key: string; stages?: Rect[] }
export interface Row { y: number; h: number; mid: number; l2: Rect; l1: Rect; l1i?: Rect; core: Rect; core3d: Rect; regs?: Rect; lanes: Lane[] }
export interface Geometry {
  h: number; rows: Row[]; busX: number; midAll: number; ssd: Rect; ram: Rect; l3: Rect;
  /** selo "ver em 3D" no canto da RAM */
  ram3d: Rect;
  showCaches: boolean; showPipeline: boolean;
  /** fila do escalonador (nível 5) */
  queue?: { label: Rect; chips: Rect[] };
}

/** nível de detalhe (BRIEF §10) */
export type DetailLevel = 1 | 2 | 3 | 4 | 5;

/** chave de seleção: 'ssd' | 'ram' | 'l3' | 'l2:i' | 'l1:i' | 'l1i:i' | 'core:i' | 'thread:i:t' | 'stage:i:t:k' | 'regs:i' | 'sched' | 'task:k' */
export type HitKey = string;

export const fmtBytes = (lines: number): string => {
  const b = lines * 64;
  return b >= 1048576 ? (b / 1048576).toFixed(b % 1048576 ? 1 : 0) + ' MB' : b >= 1024 ? (b / 1024) + ' KB' : b + ' B';
};
const fmtK = (n: number): string => n >= 10000 ? (n / 1000).toFixed(0) + 'k' : n >= 1000 ? (n / 1000).toFixed(1) + 'k' : String(n);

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
      const rowH = showPipeline ? 34 + threads * 40 + 30 : 100;
      const lanes: Lane[] = [];
      if (showPipeline) {
        for (let t = 0; t < threads; t++) {
          const lane: Lane = { x: coreX + 12, y: y + 34 + t * 40, w: coreW - 24, h: 36, key: `thread:${i}:${t}`, stages: [] };
          const bx = lane.x + 24, bw = (lane.w - 24 - 4 * 4) / 5;
          for (let k = 0; k < 5; k++) lane.stages!.push({ x: bx + k * (bw + 4), y: lane.y + 2, w: bw, h: 32 });
          lanes.push(lane);
        }
      } else {
        // as faixas começam abaixo do subtítulo do bloco (baseline em y+32) para não cobri-lo
        const laneH = (rowH - 44) / threads - 4;
        for (let t = 0; t < threads; t++) lanes.push({ x: coreX + 12, y: y + 36 + t * (laneH + 4), w: coreW - 24, h: laneH, key: `thread:${i}:${t}` });
      }
      const row: Row = {
        y, h: rowH, mid: y + rowH / 2,
        l2: { x: COL.l2.x, y: y + 8, w: COL.l2.w, h: rowH - 16 },
        l1: { x: COL.l1.x, y: y + 8, w: COL.l1.w, h: rowH - 16 },
        core: { x: coreX, y, w: coreW, h: rowH },
        core3d: { x: coreX + coreW - 50, y: y + 6, w: 44, h: 18 },
        lanes,
      };
      if (showPipeline) {
        const half = (rowH - 16 - 6) / 2;
        row.l1 = { x: COL.l1.x, y: y + 8, w: COL.l1.w, h: half };
        row.l1i = { x: COL.l1.x, y: y + 8 + half + 6, w: COL.l1.w, h: half };
        row.regs = { x: coreX + 12, y: y + 34 + threads * 40 + 2, w: coreW - 24, h: 22 };
      }
      rows.push(row);
      y += rowH + ROW_GAP;
    }
    const stackH = y - ROW_GAP - top;
    const h = y - ROW_GAP + 18;
    this.geo = {
      h, rows, showCaches, showPipeline, busX: showCaches ? COL.l3.x + COL.l3.w + 14 : coreX - 14, midAll: top + stackH / 2,
      ssd: { x: COL.ssd.x, y: top, w: COL.ssd.w, h: stackH },
      ram: { x: COL.ram.x, y: top, w: COL.ram.w, h: stackH },
      l3: { x: COL.l3.x, y: top, w: COL.l3.w, h: stackH },
      ram3d: { x: COL.ram.x + COL.ram.w - 50, y: top + 6, w: 44, h: 18 },
    };
    if (showQueue) {
      const chips: Rect[] = [];
      const cw = 52, gap = 6, x0 = 232;
      for (let k = 0; k < this.sim.tasks.length; k++) chips.push({ x: x0 + k * (cw + gap), y: 12, w: cw, h: 20 });
      this.geo.queue = { label: { x: COL.ssd.x, y: 8, w: 200, h: 28 }, chips };
    }
    this.laidOutAt = performance.now();
    this.shownFill.clear();
    this.resize();
  }

  resize(): void {
    const parent = this.canvas.parentElement as HTMLElement;
    const cssW = Math.max(200, parent.clientWidth - 16);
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
    if (inside(g.ssd)) return 'ssd';
    if (inside(g.ram3d)) return 'ram3d';
    if (inside(g.ram)) return 'ram';
    if (g.showCaches && inside(g.l3)) return 'l3';
    return null;
  }

  // ---------- primitivas ----------
  private rrect(x: number, y: number, w: number, h: number, r: number): void {
    this.ctx.beginPath(); this.ctx.roundRect(x, y, w, h, r);
  }

  private block(b: Rect, key: HitKey, title: string, sub: string, color: string, active: boolean): void {
    const ctx = this.ctx;
    this.rrect(b.x, b.y, b.w, b.h, 8);
    ctx.fillStyle = '#fff'; ctx.fill();
    ctx.lineWidth = active ? 2 : 1;
    ctx.strokeStyle = active ? color : (this.hot === key ? MUTED : LINE);
    ctx.stroke();
    ctx.fillStyle = INK; ctx.font = '600 13px ' + SANS; ctx.textBaseline = 'alphabetic';
    ctx.fillText(title, b.x + 10, b.y + 18);
    if (sub) { ctx.fillStyle = MUTED; ctx.font = '11px ' + SANS; ctx.fillText(sub, b.x + 10, b.y + 32); }
  }

  /** grade de ocupação com envelhecimento LRU: a mais recente é a mais escura */
  private cells(lru: LRU, b: Rect, color: string, maxCells: number): void {
    const ctx = this.ctx;
    const lines = lru.size, shown = Math.min(lines, maxCells), per = lines / shown;
    const areaH = Math.max(8, b.h - 46);
    const cols = Math.max(1, Math.ceil(Math.sqrt(shown * (b.w - 20) / areaH))), rows = Math.ceil(shown / cols);
    const cw = Math.min((b.w - 20) / cols, areaH / rows);
    const filled = Math.round(lru.count / per);
    for (let i = 0; i < shown; i++) {
      const x = b.x + 10 + (i % cols) * cw, y = b.y + 40 + Math.floor(i / cols) * cw;
      ctx.fillStyle = i < filled ? color : BG;
      ctx.globalAlpha = i < filled ? 0.3 + 0.7 * (i / Math.max(1, filled)) : 1;
      this.rrect(x + 1, y + 1, cw - 2, cw - 2, 2); ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  /** barra de ocupação (L3, RAM), caminhando até o valor real em vez de saltar */
  private fillbar(lru: LRU, b: Rect, color: string, key: string, label?: string): void {
    const ctx = this.ctx;
    const bx = b.x + 10, by = b.y + 44, bw = b.w - 20, bh = b.h - 66;
    this.rrect(bx, by, bw, bh, 4); ctx.fillStyle = BG; ctx.fill();
    const real = Math.min(1, lru.count / lru.size);
    const prev = this.shownFill.get(key);
    const f = prev == null ? real : prev + (real - prev) * 0.12;
    this.shownFill.set(key, f);
    if (f > 0) { this.rrect(bx, by + bh * (1 - f), bw, bh * f, 4); ctx.fillStyle = color; ctx.globalAlpha = 0.55; ctx.fill(); ctx.globalAlpha = 1; }
    ctx.fillStyle = MUTED; ctx.font = '11px ' + SANS;
    ctx.fillText(Math.round(f * 100) + '% ' + (label ?? 'cheia'), bx, b.y + b.h - 8);
  }

  /** selo "3D" com um mini pente de memória: abre o inspetor 3D */
  private badge3d(b: Rect, key: HitKey): void {
    const ctx = this.ctx, hot = this.hot === key;
    this.rrect(b.x, b.y, b.w, b.h, 9);
    ctx.fillStyle = hot ? INK : '#fff'; ctx.fill();
    ctx.strokeStyle = hot ? INK : '#aab4c2'; ctx.lineWidth = 1; ctx.stroke();
    // mini DIMM: placa, 3 chips e a fileira de contatos
    const px = b.x + 6, py = b.y + 4, fg = hot ? '#fff' : INK;
    this.rrect(px, py, 16, 10, 1.5); ctx.fillStyle = hot ? '#fff' : '#dfe5ec'; ctx.fill();
    ctx.fillStyle = hot ? INK : '#5b6675';
    for (let i = 0; i < 3; i++) ctx.fillRect(px + 2 + i * 4.5, py + 2, 3.5, 3.5);
    ctx.fillStyle = COLORS.RAM;
    for (let i = 0; i < 6; i++) ctx.fillRect(px + 1.5 + i * 2.4, py + 7.5, 1.6, 2);
    ctx.fillStyle = fg; ctx.font = '600 10px ' + SANS; ctx.textBaseline = 'middle';
    ctx.fillText('3D', b.x + 26, b.y + b.h / 2 + 0.5);
    ctx.textBaseline = 'alphabetic';
  }

  /** selo "3D" no bloco do núcleo: abre o inspetor do processador */
  private badgeCpu3d(b: Rect, key: HitKey): void {
    const ctx = this.ctx, hot = this.hot === key;
    this.rrect(b.x, b.y, b.w, b.h, 9);
    ctx.fillStyle = hot ? INK : '#fff'; ctx.fill();
    ctx.strokeStyle = hot ? INK : '#aab4c2'; ctx.lineWidth = 1; ctx.stroke();
    // mini chip: pacote quadrado, die no meio e as perninhas nas bordas
    const px = b.x + 7, py = b.y + 4, fg = hot ? '#fff' : INK;
    this.rrect(px, py, 10, 10, 1.5); ctx.fillStyle = hot ? '#fff' : '#dfe5ec'; ctx.fill();
    ctx.fillStyle = COLORS.L1; ctx.fillRect(px + 3, py + 3, 4, 4);
    ctx.fillStyle = hot ? '#fff' : '#5b6675';
    for (let i = 0; i < 3; i++) {
      ctx.fillRect(px - 2, py + 2 + i * 3, 1.5, 1.5);
      ctx.fillRect(px + 10.5, py + 2 + i * 3, 1.5, 1.5);
    }
    ctx.fillStyle = fg; ctx.font = '600 10px ' + SANS; ctx.textBaseline = 'middle';
    ctx.fillText('3D', b.x + 24, b.y + b.h / 2 + 0.5);
    ctx.textBaseline = 'alphabetic';
  }

  /** um estágio do pipeline com a instrução que está nele */
  private stageBox(b: Rect, key: HitKey, k: number, slot: PipeSlot | null, cyc: number): void {
    const ctx = this.ctx;
    let fill = '#f5f7fa', stroke = LINE, chip = '', chipColor = MUTED;
    if (slot) {
      const stalled = slot.progressAt < cyc - 1 || (slot.left > 0 && (k === 3 || k === 0));
      fill = stalled ? ORANGE_FILL : GREEN_FILL;
      stroke = stalled ? (slot.level ? COLORS[slot.level] : COLORS.RAM) : COLORS.L1;
      chipColor = INK;
      const ins = slot.ins;
      if (k === 3 && slot.left > 0 && ins.type === 'load') chip = `${slot.level} · ${slot.left}`;
      else if (k === 0 && slot.left > 0) chip = `${slot.level} · ${slot.left}`;
      else if (k === 2 && ins.type === 'compute') chip = `calc · ${slot.left}`;
      else chip = ins.type === 'compute' ? 'calc' : 'load';
    }
    this.rrect(b.x, b.y, b.w, b.h, 4); ctx.fillStyle = fill; ctx.fill();
    ctx.strokeStyle = this.hot === key ? MUTED : stroke; ctx.lineWidth = this.hot === key ? 1.5 : 1; ctx.stroke();
    ctx.fillStyle = MUTED; ctx.font = '9px ' + SANS; ctx.textBaseline = 'alphabetic';
    ctx.fillText(STAGE_NAMES[STAGES[k]], b.x + 5, b.y + 11);
    if (chip) { ctx.fillStyle = chipColor; ctx.font = '10px ' + MONO; ctx.fillText(chip, b.x + 5, b.y + 25); }
  }

  // ---------- desenho ----------
  draw(): void {
    const ctx = this.ctx, g = this.geo, sim = this.sim, c = sim.config, cyc = sim.cycle;
    ctx.clearRect(0, 0, BASE_W, g.h);
    const top = g.ssd.y;

    // entrada suave: depois de mudar o layout, a planta aparece em vez de saltar
    const age = (performance.now() - this.laidOutAt) / 260;
    const enter = age >= 1 ? 1 : 1 - Math.pow(1 - Math.max(0, age), 3);
    if (enter < 1) { ctx.save(); ctx.globalAlpha = enter; ctx.translate(0, (1 - enter) * 6); }

    // um fundo único agrupa tudo que está dentro do chip: menos bordas, mesma informação
    const chipX = (g.showCaches ? g.l3.x : g.rows[0].core.x) - 12;
    const chipR = g.rows[0].core.x + g.rows[0].core.w + 12;
    const chipY = top - 30, chipB = g.rows[g.rows.length - 1].core.y + g.rows[g.rows.length - 1].core.h + 10;
    this.rrect(chipX, chipY, chipR - chipX, chipB - chipY, 14);
    ctx.fillStyle = CHIP_BG; ctx.fill();
    ctx.strokeStyle = CHIP_EDGE; ctx.lineWidth = 1; ctx.stroke();

    // fila do escalonador (nível 5)
    if (g.queue) {
      ctx.fillStyle = this.hot === 'sched' ? INK : MUTED; ctx.font = '600 11px ' + SANS; ctx.textBaseline = 'alphabetic';
      ctx.fillText('Threads de software', g.queue.label.x, 20);
      ctx.font = '10px ' + SANS; ctx.fillStyle = MUTED;
      ctx.fillText(`fila do SO · quantum ${c.quantum} ciclos`, g.queue.label.x, 32);
      for (let k = 0; k < g.queue.chips.length; k++) {
        const chip = g.queue.chips[k], t = sim.tasks[k];
        const running = !!t.running;
        this.rrect(chip.x, chip.y, chip.w, chip.h, 5);
        ctx.fillStyle = running ? GREEN_FILL : IDLE_FILL; ctx.fill();
        ctx.strokeStyle = this.hot === `task:${k}` ? MUTED : running ? COLORS.L1 : LINE; ctx.lineWidth = 1; ctx.stroke();
        ctx.fillStyle = INK; ctx.font = '10px ' + MONO; ctx.textBaseline = 'middle';
        ctx.fillText(`T${k} ${running ? 'N' + t.running!.coreId : 'fila'}`, chip.x + 5, chip.y + chip.h / 2);
        ctx.textBaseline = 'alphabetic';
        ctx.fillStyle = MUTED; ctx.font = '9px ' + MONO;
        ctx.fillText(fmtK(t.instr), chip.x + 5, chip.y + chip.h + 10);
      }
    }

    // fios
    ctx.strokeStyle = LINE; ctx.lineWidth = 1; ctx.beginPath();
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

    // rótulos de distância (o de "dentro do chip" fica sobre o fundo agrupador)
    ctx.fillStyle = MUTED; ctx.font = '11px ' + SANS;
    const labelX = g.showCaches ? g.l3.x : g.rows[0].core.x;
    ctx.fillText('fora do chip', g.ssd.x, top - 24); ctx.fillText('dentro do chip', labelX, top - 24);
    ctx.fillText('mais longe do núcleo', g.ssd.x, top - 10); ctx.fillText('mais perto', g.showCaches ? COL.l1.x : labelX + 120, top - 10);

    // atividade recente por nível (para destacar o bloco de origem)
    const recent: Record<Level, number> = { L1: 0, L2: 0, L3: 0, RAM: 0, SSD: 0 };
    for (const p of sim.particles) if (cyc - p.start < RECENT_CYCLES) recent[p.level]++;

    this.block(g.ssd, 'ssd', 'SSD', c.ssdNs + ' ns', COLORS.SSD, recent.SSD > 0);
    ctx.fillStyle = MUTED; ctx.font = '11px ' + SANS;
    ctx.fillText('tudo cabe', g.ssd.x + 10, g.ssd.y + 52); ctx.fillText('aqui', g.ssd.x + 10, g.ssd.y + 66);
    this.block(g.ram, 'ram', 'RAM', c.ramNs + ' ns', COLORS.RAM, recent.RAM > 0);
    this.fillbar(sim.ram, g.ram, COLORS.RAM, 'ram', 'de ' + fmtBytes(c.ramLines));
    this.badge3d(g.ram3d, 'ram3d');
    if (g.showCaches) {
      this.block(g.l3, 'l3', 'L3', fmtBytes(c.l3Lines) + ' · ' + sim.latencyFor('L3') + ' cic', COLORS.L3, recent.L3 > 0);
      this.fillbar(sim.l3, g.l3, COLORS.L3, 'l3');
    }

    for (let i = 0; i < g.rows.length; i++) {
      const r = g.rows[i], core = sim.cores[i];
      if (g.showCaches) {
        this.block(r.l2, `l2:${i}`, 'L2', fmtBytes(c.l2Lines), COLORS.L2, recent.L2 > 0); this.cells(core.l2, r.l2, COLORS.L2, 64);
        this.block(r.l1, `l1:${i}`, r.l1i ? 'L1d' : 'L1', '', COLORS.L1, recent.L1 > 0); this.cells(core.l1, r.l1, COLORS.L1, r.l1i ? 16 : 32);
        if (r.l1i) { this.block(r.l1i, `l1i:${i}`, 'L1i', '', COLORS.L1, false); this.cells(core.l1i, r.l1i, COLORS.L1, 16); }
      }
      const smt = core.threads.length === 2 ? 'SMT ligado (2 threads)' : '1 thread';
      const sub = c.clockGHz.toFixed(1) + ' GHz · ' + smt + (g.showCaches ? '' : ' · caches escondidas (nível de detalhe 1)') + (g.showPipeline ? ' · pipeline de 5 estágios' : '');
      this.block(r.core, `core:${i}`, 'Núcleo ' + i, sub, INK, false);
      if (i === 0) this.badgeCpu3d(r.core3d, 'cpu3d');
      for (let t = 0; t < r.lanes.length; t++) {
        const lane = r.lanes[t], th = core.threads[t];
        if (lane.stages) {
          ctx.fillStyle = MUTED; ctx.font = '10px ' + MONO; ctx.textBaseline = 'middle';
          ctx.fillText('T' + t, lane.x, lane.y + lane.h / 2);
          ctx.textBaseline = 'alphabetic';
          for (let k = 0; k < 5; k++) this.stageBox(lane.stages[k], `stage:${i}:${t}:${k}`, k, th.task ? th.pipe[k] : null, cyc);
          continue;
        }
        let fill = IDLE_FILL, stroke = LINE, label = 'sem tarefa (ociosa)';
        if (th.state === 'compute') {
          fill = GREEN_FILL; stroke = COLORS.L1;
          label = `executando · ${th.remaining} ciclo${th.remaining === 1 ? '' : 's'} restante${th.remaining === 1 ? '' : 's'}`;
        } else if (th.state === 'wait') {
          fill = ORANGE_FILL; stroke = th.lastLevel ? COLORS[th.lastLevel] : COLORS.RAM;
          label = `esperando dado da ${th.lastLevel} · chega em ${Math.max(0, th.doneAt - cyc)} ciclos`;
        }
        this.rrect(lane.x, lane.y, lane.w, lane.h, 5); ctx.fillStyle = fill; ctx.fill();
        ctx.strokeStyle = this.hot === lane.key ? MUTED : stroke; ctx.lineWidth = 1; ctx.stroke();
        ctx.fillStyle = INK; ctx.font = '12px ' + SANS; ctx.textBaseline = 'middle';
        const who = th.task && c.scheduler ? `T${th.task.id} ` : '';
        ctx.fillText(`Thread ${t}  ${who}${label}`, lane.x + 8, lane.y + lane.h / 2);
        ctx.textBaseline = 'alphabetic';
      }
      // registradores (latência 0): acendem quando uma instrução termina em "escrever"
      if (r.regs) {
        const n = core.regWritten.length, gap = 3, w = (r.regs.w - 30 - gap * (n - 1)) / n;
        ctx.fillStyle = this.hot === `regs:${i}` ? INK : MUTED; ctx.font = '9px ' + SANS; ctx.textBaseline = 'middle';
        ctx.fillText('regs', r.regs.x, r.regs.y + r.regs.h / 2);
        for (let k = 0; k < n; k++) {
          const x = r.regs.x + 30 + k * (w + gap), age = cyc - core.regWritten[k];
          const lit = core.regWritten[k] >= 0 && age < REG_RECENT;
          this.rrect(x, r.regs.y + 2, w, r.regs.h - 4, 3);
          ctx.fillStyle = lit ? COLORS.L1 : '#f5f7fa'; ctx.globalAlpha = lit ? 0.25 + 0.75 * (1 - age / REG_RECENT) : 1; ctx.fill(); ctx.globalAlpha = 1;
          ctx.strokeStyle = lit ? COLORS.L1 : LINE; ctx.lineWidth = 1; ctx.stroke();
          ctx.fillStyle = INK; ctx.font = '9px ' + MONO;
          ctx.fillText('r' + k, x + 4, r.regs.y + r.regs.h / 2);
        }
        ctx.textBaseline = 'alphabetic';
      }
    }

    // partículas
    for (const p of sim.particles) {
      const f = progress(p, cyc);
      if (f === null) continue;
      const pos = pointAt(pathFor(g, p), f);
      ctx.beginPath(); ctx.arc(pos.x, pos.y, p.kind === 'instr' ? 4 : 5, 0, Math.PI * 2);
      ctx.fillStyle = COLORS[p.level]; ctx.fill();
      ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.5; ctx.stroke();
      if (p.kind === 'instr') { ctx.beginPath(); ctx.arc(pos.x, pos.y, 1.5, 0, Math.PI * 2); ctx.fillStyle = '#fff'; ctx.fill(); }
    }

    if (enter < 1) ctx.restore();
  }
}
