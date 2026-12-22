/* pcfloor.ts — prancha 1: o PC inteiro, a placa-mãe vista de cima.
   A fonte, embaixo à esquerda, manda energia por quatro cabos (24 pinos da placa-mãe, 8 pinos do
   processador, PCIe da placa de vídeo, SATA dos discos). O tracejado de cada cabo anda na
   proporção da corrente que passa por ele, e o rótulo diz quantos watts são. As ligações de dados
   (memória, PCIe, DMI, SATA) são linhas cheias com a banda escrita ao lado. Embaixo, a curva de
   eficiência da fonte com o ponto de carga de agora. */
import type { Simulator } from '../sim/engine';
import { STORAGE } from '../sim/engine';
import { GPU_PRESETS, type GpuSim } from '../sim/gpu';
import { eficiencia, type PowerReport } from '../sim/power';
import {
  INK, GRAPHITE, RULE, RULE_STRONG, SHEET, WASH, COLORS, PCIE, GDDR, GREEN_FILL, ORANGE_FILL, IDLE_FILL,
  font, rrect, carimbo, blockBox, hatch, num, inside, type Rect,
} from './theme';

export const PC_BASE_W = 900;

type Pt = { x: number; y: number };
interface Cable { key: 'atx' | 'eps' | 'pcie' | 'sata'; pts: Pt[]; label: Pt }
interface Link { key: 'ram' | 'gpu' | 'nvme' | 'dmi' | 'sata'; pts: Pt[]; color: string }

const BOARD: Rect = { x: 170, y: 40, w: 560, h: 520 };
const SOCKET: Rect = { x: 300, y: 84, w: 150, h: 146 };
const DIMMS: Rect[] = [{ x: 492, y: 70, w: 15, h: 190 }, { x: 517, y: 70, w: 15, h: 190 }];
const DIMM_AREA: Rect = { x: 484, y: 62, w: 56, h: 206 };
const ATX24: Rect = { x: 702, y: 110, w: 16, h: 110 };
const EPS8: Rect = { x: 206, y: 52, w: 46, h: 13 };
const SLOT16: Rect = { x: 214, y: 312, w: 370, h: 10 };
const GPU_CARD: Rect = { x: 192, y: 286, w: 430, h: 64 };
const GPU_PWR: Rect = { x: 592, y: 288, w: 22, h: 9 };
const M2: Rect = { x: 226, y: 392, w: 156, h: 26 };
const CHIPSET: Rect = { x: 466, y: 398, w: 74, h: 74 };
const SATA_PORTS: Rect = { x: 694, y: 414, w: 24, h: 48 };
const SATA_SSD: Rect = { x: 770, y: 352, w: 112, h: 74 };
const HDD: Rect = { x: 770, y: 446, w: 112, h: 114 };
const PSU: Rect = { x: 14, y: 410, w: 142, h: 150 };
const CHART: Rect = { x: 64, y: 626, w: 380, h: 104 };
const CARIMBO: Rect = { x: 572, y: 616, w: 308, h: 95 };
const H = 760;
const B3D = { psu: { x: PSU.x + PSU.w - 52, y: PSU.y + 8, w: 46, h: 18 }, gpu: { x: GPU_CARD.x + GPU_CARD.w - 104, y: GPU_CARD.y + 6, w: 46, h: 18 } };

const CABLES: Cable[] = [
  { key: 'eps', pts: [{ x: 40, y: PSU.y }, { x: 40, y: 58 }, { x: EPS8.x, y: 58 }], label: { x: 46, y: 150 } },
  { key: 'pcie', pts: [{ x: 118, y: PSU.y }, { x: 118, y: 274 }, { x: GPU_PWR.x + 11, y: 274 }, { x: GPU_PWR.x + 11, y: GPU_PWR.y }], label: { x: 124, y: 268 } },
  { key: 'atx', pts: [{ x: 70, y: PSU.y + PSU.h }, { x: 70, y: 580 }, { x: 748, y: 580 }, { x: 748, y: 165 }, { x: ATX24.x + ATX24.w, y: 165 }], label: { x: 300, y: 595 } },
  { key: 'sata', pts: [{ x: 132, y: PSU.y + PSU.h }, { x: 132, y: 590 }, { x: 760, y: 590 }, { x: 760, y: 389 }, { x: SATA_SSD.x, y: 389 }], label: { x: 520, y: 605 } },
];
const HDD_BRANCH: Pt[] = [{ x: 760, y: 503 }, { x: HDD.x, y: 503 }];

const LINKS: Link[] = [
  { key: 'ram', pts: [{ x: SOCKET.x + SOCKET.w, y: 150 }, { x: DIMMS[0].x, y: 150 }], color: COLORS.RAM },
  { key: 'gpu', pts: [{ x: 375, y: SOCKET.y + SOCKET.h }, { x: 375, y: SLOT16.y }], color: PCIE },
  { key: 'nvme', pts: [{ x: 320, y: SOCKET.y + SOCKET.h }, { x: 320, y: 370 }, { x: 300, y: 370 }, { x: 300, y: M2.y }], color: COLORS.SSD },
  { key: 'dmi', pts: [{ x: 430, y: SOCKET.y + SOCKET.h }, { x: 430, y: 370 }, { x: 503, y: 370 }, { x: 503, y: CHIPSET.y }], color: GRAPHITE },
  { key: 'sata', pts: [{ x: CHIPSET.x + CHIPSET.w, y: 438 }, { x: SATA_PORTS.x, y: 438 }], color: COLORS.SSD },
];

export class PcFloor {
  hot: string | null = null;
  playing = true;
  private ctx: CanvasRenderingContext2D;
  private scale = 1;
  private lastT = 0;
  private offs: Record<string, number> = { atx: 0, eps: 0, pcie: 0, sata: 0 };
  private dots: Record<string, number> = { ram: 0, gpu: 0, nvme: 0, dmi: 0, sata: 0 };
  private reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  constructor(private canvas: HTMLCanvasElement, private sim: Simulator, private gpu: GpuSim, private getReport: () => PowerReport) {
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas 2D indisponível');
    this.ctx = ctx;
    this.resize();
    new ResizeObserver(() => this.resize()).observe(canvas.parentElement as HTMLElement);
  }

  layout(): void { this.resize(); }

  resize(): void {
    const parent = this.canvas.parentElement as HTMLElement;
    if (!parent.clientWidth) return;
    const cssW = Math.max(200, parent.clientWidth - 22);
    this.scale = cssW / PC_BASE_W;
    const dpr = window.devicePixelRatio || 1;
    this.canvas.style.height = H * this.scale + 'px';
    this.canvas.width = Math.round(cssW * dpr);
    this.canvas.height = Math.round(H * this.scale * dpr);
    this.ctx.setTransform(dpr * this.scale, 0, 0, dpr * this.scale, 0, 0);
  }

  hitTest(ev: MouseEvent): string | null {
    const r = this.canvas.getBoundingClientRect();
    const x = (ev.clientX - r.left) / this.scale, y = (ev.clientY - r.top) / this.scale;
    const st = this.sim.config.storage;
    if (inside(B3D.psu, x, y)) return 'psu3d';
    if (inside(B3D.gpu, x, y)) return 'gpu3d';
    const sb = this.storageBadge();
    if (inside(sb, x, y)) return 'storage3d';
    if (inside(PSU, x, y)) return 'psu';
    if (inside(GPU_PWR, x, y)) return 'cable:pcie';
    if (inside(GPU_CARD, x, y)) return 'gpu-card';
    if (inside(M2, x, y)) return 'm2';
    if (inside(SATA_SSD, x, y)) return 'sata-ssd';
    if (inside(HDD, x, y)) return 'hdd-drive';
    if (inside(SOCKET, x, y)) return 'socket';
    if (inside(DIMM_AREA, x, y)) return 'dimm';
    if (inside(CHIPSET, x, y)) return 'chipset';
    if (inside(SATA_PORTS, x, y)) return 'sata';
    if (inside(ATX24, x, y)) return 'cable:atx';
    if (inside(EPS8, x, y)) return 'cable:eps';
    for (const c of CABLES) if (nearLine(c.pts, x, y, 6)) return `cable:${c.key}`;
    if (nearLine(HDD_BRANCH, x, y, 6)) return 'cable:sata';
    for (const l of LINKS) if (nearLine(l.pts, x, y, 6)) return `link:${l.key}`;
    if (inside(CHART, x, y)) return 'energia';
    if (inside(BOARD, x, y)) return 'board';
    void st;
    return null;
  }

  private storageBadge(): Rect {
    const st = this.sim.config.storage;
    const b = st === 'nvme' ? M2 : st === 'sata' ? SATA_SSD : HDD;
    return st === 'nvme' ? { x: b.x + b.w + 6, y: b.y + 4, w: 46, h: 18 } : { x: b.x + b.w - 52, y: b.y + b.h - 24, w: 46, h: 18 };
  }

  /** watts em cada cabo, a partir do relatório de energia */
  private cableWatts(r: PowerReport): Record<Cable['key'], number> {
    const st = this.sim.config.storage;
    const slot = Math.min(66, r.partes.gpu * 0.3); // o slot entrega até 75 W; o resto vem pelo cabo
    return {
      eps: r.partes.cpu,
      pcie: r.partes.gpu - slot,
      atx: r.partes.placa + r.partes.ram + slot + (st === 'nvme' ? r.partes.armazenamento : 0),
      sata: st === 'nvme' ? 0 : r.partes.armazenamento,
    };
  }

  draw(now: number): void {
    const ctx = this.ctx;
    if (!this.canvas.width || !(this.canvas.parentElement as HTMLElement).clientWidth) return;
    const r = this.getReport(), sim = this.sim, c = sim.config, m = sim.metrics(), g = this.gpu, gd = g.derived();
    const dt = Math.min(0.1, Math.max(0, (now - (this.lastT || now)) / 1000));
    this.lastT = now;
    const run = this.playing && !this.reduced;
    const cw = this.cableWatts(r);
    ctx.clearRect(0, 0, PC_BASE_W, H);

    // placa-mãe
    ctx.fillStyle = '#f4f6f5'; ctx.fillRect(BOARD.x, BOARD.y, BOARD.w, BOARD.h);
    hatch(ctx, BOARD, 14);
    ctx.strokeStyle = this.hot === 'board' ? INK : INK; ctx.lineWidth = this.hot === 'board' ? 2 : 1.25;
    ctx.strokeRect(BOARD.x, BOARD.y, BOARD.w, BOARD.h);
    font(ctx, 12.5, 600, 'semi-condensed'); ctx.fillStyle = INK;
    ctx.fillText('placa-mãe (ATX, vista de cima)', BOARD.x + 70, BOARD.y - 10);

    // ligações de dados (desenhadas antes: passam por baixo da placa de vídeo)
    const act = {
      ram: Math.min(1, (m.hitRate.RAM + m.hitRate.SSD) * 3),
      gpu: gd.occ.pcie,
      nvme: c.storage === 'nvme' ? Math.min(1, m.hitRate.SSD * 12) : 0,
      dmi: c.storage !== 'nvme' ? Math.min(1, m.hitRate.SSD * 12) : 0.05,
      sata: c.storage !== 'nvme' ? Math.min(1, m.hitRate.SSD * 12) : 0,
    };
    for (const l of LINKS) {
      const hot = this.hot === `link:${l.key}`;
      const idle = (l.key === 'nvme' && c.storage !== 'nvme') || (l.key === 'sata' && c.storage === 'nvme');
      ctx.strokeStyle = hot ? INK : l.color; ctx.globalAlpha = idle ? 0.3 : 1;
      ctx.lineWidth = l.key === 'ram' || l.key === 'gpu' ? 4 : l.key === 'sata' ? 1.6 : 2.6;
      poly(ctx, l.pts); ctx.globalAlpha = 1;
      if (run) this.dots[l.key] = (this.dots[l.key] + dt * (0.25 + act[l.key] * 1.2)) % 1;
      if (!this.reduced && act[l.key] > 0.02) {
        for (let k = 0; k < 3; k++) {
          const p = along(l.pts, (this.dots[l.key] + k / 3) % 1);
          ctx.beginPath(); ctx.arc(p.x, p.y, 2.8, 0, Math.PI * 2); ctx.fillStyle = l.color; ctx.fill();
          ctx.strokeStyle = SHEET; ctx.lineWidth = 1; ctx.stroke();
        }
      }
    }
    // dados dos discos SATA: das portas até os discos
    ctx.strokeStyle = COLORS.SSD; ctx.lineWidth = 1.4;
    ctx.globalAlpha = c.storage === 'sata' ? 1 : 0.3; poly(ctx, [{ x: 718, y: 424 }, { x: 734, y: 424 }, { x: 734, y: 372 }, { x: SATA_SSD.x, y: 372 }]);
    ctx.globalAlpha = c.storage === 'hdd' ? 1 : 0.3; poly(ctx, [{ x: 718, y: 452 }, { x: 738, y: 452 }, { x: 738, y: 476 }, { x: HDD.x, y: 476 }]);
    ctx.globalAlpha = 1;

    // soquete e processador com mini núcleos
    this.drawSocket(r);
    // memória
    for (const d of DIMMS) {
      blockBox(ctx, d, { hot: this.hot === 'dimm', fill: '#eaf0f3', r: 1.5 });
      for (let k = 0; k < 8; k++) { ctx.fillStyle = '#2a2f36'; ctx.fillRect(d.x + 3, d.y + 10 + k * 22, d.w - 6, 14); }
    }
    font(ctx, 12.5, 620, 'semi-condensed'); ctx.fillStyle = INK; ctx.fillText('RAM', 548, 84);
    font(ctx, 11.5, 400, 'semi-condensed'); ctx.fillStyle = GRAPHITE;
    ctx.fillText('2 pentes', 548, 100); ctx.fillText('DDR5', 548, 114); ctx.fillText(`${num(r.partes.ram, 1)} W`, 548, 128);
    ctx.fillText('2 canais', 548, 230); ctx.fillText('× 64 bits', 548, 244);

    // conectores de energia na placa
    for (const [b, k] of [[ATX24, 'atx'], [EPS8, 'eps']] as const) {
      rrect(ctx, b.x, b.y, b.w, b.h, 1.5); ctx.fillStyle = this.hot === `cable:${k}` ? INK : '#ece9df'; ctx.fill();
      ctx.strokeStyle = INK; ctx.lineWidth = 1; ctx.stroke();
    }
    font(ctx, 10.5, 500, 'semi-condensed'); ctx.fillStyle = GRAPHITE;
    ctx.fillText('24 pinos', ATX24.x - 44, ATX24.y + ATX24.h + 14);
    ctx.fillText('8 pinos (CPU)', EPS8.x + EPS8.w + 6, EPS8.y + 10);

    // slot PCIe ×16 e a placa de vídeo por cima dele
    ctx.fillStyle = '#2a2f36'; ctx.fillRect(SLOT16.x, SLOT16.y, SLOT16.w, SLOT16.h);
    this.drawGpuCard(r, now, run, dt);

    // M.2 com o NVMe
    const st = c.storage;
    const nvHot = this.hot === 'm2';
    rrect(ctx, M2.x, M2.y, M2.w, M2.h, 2); ctx.fillStyle = st === 'nvme' ? '#1e2730' : '#c9d2d4'; ctx.fill();
    ctx.lineWidth = st === 'nvme' ? 2 : nvHot ? 1.5 : 1; ctx.strokeStyle = st === 'nvme' ? COLORS.SSD : nvHot ? INK : RULE_STRONG; ctx.stroke();
    for (let k = 0; k < 3; k++) { ctx.fillStyle = st === 'nvme' ? '#3b4652' : '#b7c1c4'; ctx.fillRect(M2.x + 36 + k * 36, M2.y + 5, 28, M2.h - 10); }
    font(ctx, 12, 620, 'semi-condensed'); ctx.fillStyle = INK;
    ctx.fillText('SSD NVMe no slot M.2', M2.x, M2.y + M2.h + 16);
    font(ctx, 11, 400, 'semi-condensed'); ctx.fillStyle = GRAPHITE;
    ctx.fillText(st === 'nvme' ? `em uso: ${num(STORAGE.nvme.bandaMBs)} MB/s, PCIe ×4` : 'parado (o PC está usando outro disco)', M2.x, M2.y + M2.h + 30, 230);

    // chipset
    blockBox(ctx, CHIPSET, { hot: this.hot === 'chipset', fill: '#eef0f6' });
    font(ctx, 12.5, 620, 'semi-condensed'); ctx.fillStyle = INK; ctx.fillText('Chipset', CHIPSET.x + 8, CHIPSET.y + 18);
    font(ctx, 10.5, 400, 'semi-condensed'); ctx.fillStyle = GRAPHITE;
    ctx.fillText('USB, SATA,', CHIPSET.x + 8, CHIPSET.y + 34); ctx.fillText('rede, som', CHIPSET.x + 8, CHIPSET.y + 47);
    // portas SATA
    blockBox(ctx, SATA_PORTS, { hot: this.hot === 'sata', fill: '#2a2f36', r: 1 });
    font(ctx, 10.5, 500, 'semi-condensed'); ctx.fillStyle = GRAPHITE; ctx.fillText('SATA', SATA_PORTS.x - 6, SATA_PORTS.y + SATA_PORTS.h + 13);

    // rótulos das ligações
    font(ctx, 11.5, 600, 'semi-condensed');
    for (const [t, y] of [[`PCIe ${gd.pcieGenEf}.0 ×${g.config.pcieLanes}`, 250], [`${num(gd.pcieGBs, 1)} GB/s`, 264]] as const) {
      const tw = ctx.measureText(t).width;
      ctx.fillStyle = '#f4f6f5'; ctx.fillRect(380, y - 11, tw + 4, 14);
      ctx.fillStyle = PCIE; ctx.fillText(t, 382, y);
    }
    ctx.fillStyle = GRAPHITE; ctx.fillText('DMI ×8', 440, 364);
    ctx.fillStyle = COLORS.SSD; ctx.fillText('PCIe ×4', 236, 364);
    ctx.fillText('SATA 6 Gb/s', 576, 432);

    // discos SATA, fora da placa
    this.drawSataSsd(st === 'sata');
    this.drawHdd(st === 'hdd', now);
    this.badge3d(this.storageBadge(), this.hot === 'storage3d');

    // cabos de energia: tracejado andando na proporção da corrente
    for (const cab of CABLES) {
      const w = cw[cab.key], hot = this.hot === `cable:${cab.key}`;
      if (run) this.offs[cab.key] = (this.offs[cab.key] - dt * (4 + w * 0.35)) % 1000;
      ctx.save();
      ctx.strokeStyle = hot ? INK : w > 0.5 ? '#3a3f45' : RULE_STRONG; ctx.lineWidth = hot ? 3 : 2.2;
      ctx.setLineDash([7, 5]); ctx.lineDashOffset = this.offs[cab.key];
      poly(ctx, cab.pts);
      if (cab.key === 'sata') { ctx.globalAlpha = st === 'hdd' ? 1 : 0.35; poly(ctx, HDD_BRANCH); }
      ctx.restore();
      const lbl = cab.key === 'eps' ? 'CPU' : cab.key === 'pcie' ? 'PCIe' : cab.key === 'atx' ? '24 pinos' : 'SATA';
      font(ctx, 11.5, 650, 'semi-condensed');
      const txt = `${lbl}: ${num(w)} W`;
      const tw = ctx.measureText(txt).width;
      ctx.fillStyle = SHEET; ctx.fillRect(cab.label.x - 3, cab.label.y - 12, tw + 6, 16);
      ctx.fillStyle = INK; ctx.fillText(txt, cab.label.x, cab.label.y);
    }

    this.drawPsu(r);
    this.drawChart(r);

    const pr = GPU_PRESETS.find(p => (Object.keys(p.config) as Array<keyof typeof g.config>).every(k => g.config[k] === p.config[k]));
    carimbo(ctx, CARIMBO, [
      ['Prancha 1 de 3', 'PC inteiro'],
      ['Processador', `${c.cores} núcleos a ${c.clockGHz.toFixed(1).replace('.', ',')} GHz`],
      ['Placa', pr ? pr.nome : 'personalizada'],
      ['Disco', STORAGE[st].nome],
      ['Fonte', `${num(r.capacidade)} W, ${num(r.carga * 100)}% de carga`],
    ]);
  }

  private drawSocket(r: PowerReport): void {
    const ctx = this.ctx, sim = this.sim, hot = this.hot === 'socket';
    ctx.fillStyle = '#e6e2d6'; ctx.fillRect(SOCKET.x - 8, SOCKET.y - 8, SOCKET.w + 16, SOCKET.h + 16);
    ctx.strokeStyle = hot ? INK : RULE_STRONG; ctx.lineWidth = hot ? 1.5 : 1; ctx.strokeRect(SOCKET.x - 8, SOCKET.y - 8, SOCKET.w + 16, SOCKET.h + 16);
    blockBox(ctx, SOCKET, { hot, fill: '#d9dee0' });
    font(ctx, 13.5, 620); ctx.fillStyle = INK; ctx.fillText('Processador', SOCKET.x + 9, SOCKET.y + 18);
    font(ctx, 11, 400, 'semi-condensed'); ctx.fillStyle = GRAPHITE;
    ctx.fillText(`${sim.config.cores} núcleos, ${num(r.partes.cpu)} W`, SOCKET.x + 9, SOCKET.y + 32);
    const n = sim.cores.length, cols = Math.ceil(Math.sqrt(n)), rows = Math.ceil(n / cols);
    const area = { x: SOCKET.x + 12, y: SOCKET.y + 42, w: SOCKET.w - 24, h: SOCKET.h - 54 };
    const cell = Math.min(area.w / cols, area.h / rows);
    const ox = area.x + (area.w - cols * cell) / 2, oy = area.y + (area.h - rows * cell) / 2;
    for (let i = 0; i < n; i++) {
      const core = sim.cores[i];
      const st = core.threads.some(t => t.state === 'compute') ? 'calc' : core.threads.some(t => t.state === 'wait') ? 'espera' : 'livre';
      const x = ox + (i % cols) * cell + 3, y = oy + Math.floor(i / cols) * cell + 3, s = cell - 6;
      ctx.fillStyle = st === 'calc' ? GREEN_FILL : st === 'espera' ? ORANGE_FILL : IDLE_FILL; ctx.fillRect(x, y, s, s);
      ctx.strokeStyle = st === 'calc' ? COLORS.L1 : st === 'espera' ? COLORS.RAM : RULE_STRONG; ctx.lineWidth = 1.5; ctx.strokeRect(x, y, s, s);
      font(ctx, Math.min(12, s * 0.3), 600, 'semi-condensed'); ctx.fillStyle = INK; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(`N${i + 1}`, x + s / 2, y + s / 2); ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
    }
  }

  private drawGpuCard(r: PowerReport, now: number, run: boolean, dt: number): void {
    const ctx = this.ctx, b = GPU_CARD, hot = this.hot === 'gpu-card', g = this.gpu;
    rrect(ctx, b.x, b.y, b.w, b.h, 4); ctx.fillStyle = '#262c33'; ctx.fill();
    ctx.strokeStyle = hot ? GDDR : INK; ctx.lineWidth = hot ? 2.5 : 1.25; ctx.stroke();
    // duas ventoinhas, que giram mais rápido com mais watts
    this.fanAngle = (this.fanAngle + (run ? dt * (1 + r.partes.gpu / 40) : 0)) % (Math.PI * 2);
    for (const cx of [b.x + 54, b.x + 136]) {
      ctx.beginPath(); ctx.arc(cx, b.y + b.h / 2, 26, 0, Math.PI * 2); ctx.fillStyle = '#1a1f25'; ctx.fill();
      ctx.strokeStyle = '#59636d'; ctx.lineWidth = 1; ctx.stroke();
      ctx.strokeStyle = '#7d8893'; ctx.lineWidth = 2;
      for (let k = 0; k < 7; k++) {
        const a = this.fanAngle + k * (Math.PI * 2 / 7);
        ctx.beginPath(); ctx.moveTo(cx + Math.cos(a) * 6, b.y + b.h / 2 + Math.sin(a) * 6);
        ctx.lineTo(cx + Math.cos(a + 0.5) * 23, b.y + b.h / 2 + Math.sin(a + 0.5) * 23); ctx.stroke();
      }
    }
    void now;
    const pr = GPU_PRESETS.find(p => (Object.keys(p.config) as Array<keyof typeof g.config>).every(k => g.config[k] === p.config[k]));
    font(ctx, 13.5, 620); ctx.fillStyle = '#f2f4f3'; ctx.fillText('Placa de vídeo', b.x + 176, b.y + 22);
    font(ctx, 11, 400, 'semi-condensed'); ctx.fillStyle = '#c9d0d6';
    ctx.fillText(`${pr ? pr.nome : 'personalizada'}: ${num(r.partes.gpu)} W agora`, b.x + 176, b.y + 37, 200);
    ctx.fillText(`no slot PCIe ×16; cabo: ${r.conectoresGpu}`, b.x + 176, b.y + 52, 226);
    rrect(ctx, GPU_PWR.x, GPU_PWR.y, GPU_PWR.w, GPU_PWR.h, 1); ctx.fillStyle = '#ece9df'; ctx.fill();
    this.badge3d(B3D.gpu, this.hot === 'gpu3d', true);
  }
  private fanAngle = 0;

  private drawSataSsd(on: boolean): void {
    const ctx = this.ctx, b = SATA_SSD, hot = this.hot === 'sata-ssd';
    rrect(ctx, b.x, b.y, b.w, b.h, 4); ctx.fillStyle = on ? '#eef1f3' : WASH; ctx.fill();
    ctx.strokeStyle = on ? COLORS.SSD : hot ? INK : RULE_STRONG; ctx.lineWidth = on ? 2 : hot ? 1.5 : 1; ctx.stroke();
    font(ctx, 12.5, 620, 'semi-condensed'); ctx.fillStyle = on ? INK : GRAPHITE; ctx.fillText('SSD SATA', b.x + 9, b.y + 18);
    font(ctx, 11, 400, 'semi-condensed'); ctx.fillStyle = GRAPHITE;
    ctx.fillText('2,5 polegadas', b.x + 9, b.y + 33);
    ctx.fillText(on ? `em uso: ${num(STORAGE.sata.bandaMBs)} MB/s` : 'parado', b.x + 9, b.y + 48, b.w - 14);
  }

  private hddAngle = 0;
  private drawHdd(on: boolean, now: number): void {
    const ctx = this.ctx, b = HDD, hot = this.hot === 'hdd-drive';
    const dt = Math.min(0.1, Math.max(0, (now - (this.hddT || now)) / 1000)); this.hddT = now;
    rrect(ctx, b.x, b.y, b.w, b.h, 4); ctx.fillStyle = on ? '#e9ecee' : WASH; ctx.fill();
    ctx.strokeStyle = on ? COLORS.SSD : hot ? INK : RULE_STRONG; ctx.lineWidth = on ? 2 : hot ? 1.5 : 1; ctx.stroke();
    const cx = b.x + 50, cy = b.y + 64, rr = 36;
    ctx.beginPath(); ctx.arc(cx, cy, rr, 0, Math.PI * 2); ctx.fillStyle = on ? '#c4ccd2' : '#d3d9dc'; ctx.fill();
    ctx.strokeStyle = RULE_STRONG; ctx.lineWidth = 1; ctx.stroke();
    if (on && this.playing && !this.reduced) this.hddAngle += dt * 9;
    ctx.strokeStyle = '#9aa5ad'; ctx.lineWidth = 0.8;
    for (let k = 0; k < 3; k++) { const a = this.hddAngle + k * 2.1; ctx.beginPath(); ctx.arc(cx, cy, rr - 6 - k * 7, a, a + 1.4); ctx.stroke(); }
    ctx.beginPath(); ctx.arc(cx, cy, 5, 0, Math.PI * 2); ctx.fillStyle = '#6b757d'; ctx.fill();
    // braço: vai para um raio novo quando o motor acabou de fazer uma busca
    const seeking = on && this.sim.cycle - this.sim.lastSeekAt < 4000;
    const armA = seeking ? -2.1 + 0.5 * Math.sin(now / 90) : -2.3;
    ctx.save(); ctx.translate(b.x + b.w - 16, b.y + b.h - 18);
    ctx.strokeStyle = seeking ? COLORS.SSD : '#4f5961'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(Math.cos(armA) * 62, Math.sin(armA) * 62); ctx.stroke(); ctx.restore();
    font(ctx, 12.5, 620, 'semi-condensed'); ctx.fillStyle = on ? INK : GRAPHITE; ctx.fillText('HD', b.x + 9, b.y + 18);
    font(ctx, 11, 400, 'semi-condensed'); ctx.fillStyle = seeking ? COLORS.SSD : GRAPHITE;
    ctx.fillText(on ? (seeking ? 'buscando trilha' : 'girando, 7.200 rpm') : 'parado', b.x + 30, b.y + 18, b.w - 36);
  }
  private hddT = 0;

  private drawPsu(r: PowerReport): void {
    const ctx = this.ctx, b = PSU, hot = this.hot === 'psu';
    const bad = r.estado !== 'ok';
    rrect(ctx, b.x, b.y, b.w, b.h, 4); ctx.fillStyle = '#2a2f36'; ctx.fill();
    ctx.strokeStyle = r.estado === 'desarmou' ? COLORS.SSD : hot ? GDDR : INK; ctx.lineWidth = bad || hot ? 2.5 : 1.25; ctx.stroke();
    ctx.beginPath(); ctx.arc(b.x + 50, b.y + 92, 34, 0, Math.PI * 2); ctx.strokeStyle = '#59636d'; ctx.lineWidth = 1; ctx.stroke();
    for (let k = -3; k <= 3; k++) { ctx.beginPath(); ctx.moveTo(b.x + 20, b.y + 92 + k * 8); ctx.lineTo(b.x + 80, b.y + 92 + k * 8); ctx.strokeStyle = '#3d454e'; ctx.stroke(); }
    font(ctx, 13.5, 620); ctx.fillStyle = '#f2f4f3'; ctx.fillText('Fonte', b.x + 9, b.y + 21);
    font(ctx, 11, 400, 'semi-condensed'); ctx.fillStyle = '#c9d0d6';
    ctx.fillText(`${num(r.capacidade)} W, 80 Plus Gold`, b.x + 9, b.y + 36, b.w - 64);
    // barra de carga vertical
    const bar = { x: b.x + b.w - 30, y: b.y + 40, w: 14, h: b.h - 52 };
    ctx.fillStyle = '#3d454e'; ctx.fillRect(bar.x, bar.y, bar.w, bar.h);
    const f = Math.min(1, r.carga / 1.5);
    ctx.fillStyle = r.carga > 1 ? COLORS.SSD : r.carga > 0.85 ? COLORS.RAM : COLORS.L1;
    ctx.fillRect(bar.x, bar.y + bar.h * (1 - f), bar.w, bar.h * f);
    const y100 = bar.y + bar.h * (1 - 1 / 1.5);
    ctx.strokeStyle = '#f2f4f3'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(bar.x - 4, y100); ctx.lineTo(bar.x + bar.w + 2, y100); ctx.stroke();
    font(ctx, 10, 500, 'semi-condensed'); ctx.fillStyle = '#c9d0d6'; ctx.textAlign = 'right';
    ctx.fillText('100%', bar.x - 5, y100 + 3); ctx.textAlign = 'left';
    font(ctx, 12, 650, 'semi-condensed'); ctx.fillStyle = '#f2f4f3';
    ctx.fillText(`${num(r.carga * 100)}%`, b.x + 9, b.y + b.h - 12);
    this.badge3d(B3D.psu, this.hot === 'psu3d', true);
  }

  /** curva de eficiência 80 Plus Gold, com o ponto de agora */
  private drawChart(r: PowerReport): void {
    const ctx = this.ctx, b = CHART, hot = this.hot === 'energia';
    const X = (load: number) => b.x + (Math.min(1.5, load) / 1.5) * b.w;
    const Y = (e: number) => b.y + b.h - ((e - 0.78) / (0.92 - 0.78)) * b.h;
    font(ctx, 12.5, 620, 'semi-condensed'); ctx.fillStyle = INK;
    ctx.fillText('Eficiência da fonte conforme a carga', b.x - 44, b.y - 14);
    // zona acima de 100%
    ctx.fillStyle = '#fbe3e2'; ctx.fillRect(X(1), b.y, b.x + b.w - X(1), b.h);
    ctx.strokeStyle = hot ? INK : RULE; ctx.lineWidth = 1; ctx.strokeRect(b.x, b.y, b.w, b.h);
    font(ctx, 10.5, 400, 'semi-condensed'); ctx.fillStyle = GRAPHITE;
    for (const e of [0.8, 0.85, 0.9]) {
      ctx.strokeStyle = RULE; ctx.beginPath(); ctx.moveTo(b.x, Y(e)); ctx.lineTo(b.x + b.w, Y(e)); ctx.stroke();
      ctx.textAlign = 'right'; ctx.fillText(`${num(e * 100)}%`, b.x - 5, Y(e) + 3);
    }
    ctx.textAlign = 'center';
    for (const l of [0, 0.5, 1, 1.5]) ctx.fillText(`${num(l * 100)}%`, X(l), b.y + b.h + 13);
    ctx.textAlign = 'left';
    ctx.fillStyle = COLORS.SSD; ctx.fillText('acima da capacidade', X(1) + 5, b.y + 13);
    ctx.strokeStyle = INK; ctx.lineWidth = 1.6; ctx.beginPath();
    for (let i = 0; i <= 60; i++) { const l = (i / 60) * 1.5; const x = X(l), y = Y(eficiencia(l)); if (i) ctx.lineTo(x, y); else ctx.moveTo(x, y); }
    ctx.stroke();
    const px = X(r.carga), py = Y(eficiencia(r.carga));
    ctx.beginPath(); ctx.arc(px, py, 5, 0, Math.PI * 2);
    ctx.fillStyle = r.estado === 'ok' ? COLORS.L1 : COLORS.SSD; ctx.fill(); ctx.strokeStyle = SHEET; ctx.lineWidth = 1.5; ctx.stroke();
    font(ctx, 11.5, 600, 'semi-condensed'); ctx.fillStyle = INK;
    const txt = `agora: ${num(r.carga * 100)}% de carga, ${num(eficiencia(r.carga) * 100)}% de eficiência`;
    ctx.fillText(txt, b.x + 250, b.y - 14);
    font(ctx, 11, 400, 'semi-condensed'); ctx.fillStyle = GRAPHITE;
    ctx.fillText('carga da fonte', b.x + b.w / 2 - 30, b.y + b.h + 27);
  }

  private badge3d(b: Rect, hot: boolean, dark = false): void {
    const ctx = this.ctx;
    rrect(ctx, b.x, b.y, b.w, b.h, 3); ctx.fillStyle = hot ? (dark ? SHEET : INK) : (dark ? '#262c33' : SHEET); ctx.fill();
    ctx.strokeStyle = dark ? '#c9d0d6' : INK; ctx.lineWidth = 1; ctx.stroke();
    const fg = hot ? (dark ? INK : SHEET) : (dark ? '#f2f4f3' : INK);
    ctx.strokeStyle = fg; ctx.strokeRect(b.x + 6.5, b.y + 4.5, 16, 9);
    ctx.beginPath(); ctx.arc(b.x + 11, b.y + 9, 2.6, 0, Math.PI * 2); ctx.arc(b.x + 18, b.y + 9, 2.6, 0, Math.PI * 2); ctx.stroke();
    font(ctx, 11, 650); ctx.fillStyle = fg; ctx.textBaseline = 'middle'; ctx.fillText('3D', b.x + 27, b.y + b.h / 2 + 0.5); ctx.textBaseline = 'alphabetic';
  }
}

function poly(ctx: CanvasRenderingContext2D, pts: Pt[]): void {
  ctx.beginPath(); ctx.moveTo(pts[0].x, pts[0].y);
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
  ctx.stroke();
}

function nearLine(pts: Pt[], x: number, y: number, tol: number): boolean {
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1], b = pts[i];
    const dx = b.x - a.x, dy = b.y - a.y, L = dx * dx + dy * dy || 1;
    const t = Math.max(0, Math.min(1, ((x - a.x) * dx + (y - a.y) * dy) / L));
    if (Math.hypot(x - (a.x + t * dx), y - (a.y + t * dy)) <= tol) return true;
  }
  return false;
}

function along(pts: Pt[], f: number): Pt {
  let total = 0;
  const lens: number[] = [];
  for (let i = 1; i < pts.length; i++) { const l = Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y); lens.push(l); total += l; }
  let dd = f * total;
  for (let i = 0; i < lens.length; i++) {
    if (dd <= lens[i] || i === lens.length - 1) { const t = lens[i] ? Math.min(1, dd / lens[i]) : 1; return { x: pts[i].x + (pts[i + 1].x - pts[i].x) * t, y: pts[i].y + (pts[i + 1].y - pts[i].y) * t }; }
    dd -= lens[i];
  }
  return pts[pts.length - 1];
}
