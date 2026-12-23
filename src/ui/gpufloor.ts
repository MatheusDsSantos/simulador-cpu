/* gpufloor.ts — prancha 3: a placa de vídeo vista de cima.
   Da esquerda para a direita: o link PCIe que vem da placa-mãe (uma linha por lane: dá para contar
   ×8 ou ×16), a interface PCIe, o chip (die) com a grade de SMs — cada SM com quatro warps que acendem
   em verde quando calculam e em âmbar quando esperam dado —, a cache L2, os controladores de memória
   e os chips de VRAM, cada um ligado por uma faixa com um fio por bit (32 no GDDR, 16 no DDR).
   "192 bits" é literalmente isso: seis faixas de 32 fios. Pacotes andam por cada ligação na proporção
   em que ela está ocupada; o gargalo é a ligação cheia. */
import { CORES_PER_SM, MEM_TYPES, GPU_WORKLOADS, PCIE_LANE_GBS, type GpuSim } from '../sim/gpu';
import {
  INK, GRAPHITE, RULE, RULE_STRONG, SHEET, WASH, COLORS, GDDR, PCIE, WAIT,
  font, rrect, cota, cotaV, carimbo, blockBox, blockLabel, hatch, num, inside, type Rect,
} from './theme';

export const GPU_BASE_W = 900;

interface Channel { ctl: Rect; chip: Rect; band: Rect; wires: number }
interface GpuGeo {
  h: number;
  board: Rect; die: Rect; host: Rect; l2: Rect; gpu3d: Rect; frame: Rect;
  pcie: Rect; lanes: number[]; cpu: Rect;
  sms: Rect[]; channels: Channel[];
  chipsCol: Rect; carimbo: Rect; cotasY: number;
}

interface Packet { kind: 'mem' | 'pcie'; ch: number; sm: number; t0: number; dur: number; lane: number }

export class GpuFloor {
  geo!: GpuGeo;
  hot: string | null = null;
  private ctx: CanvasRenderingContext2D;
  private scale = 1;
  private packets: Packet[] = [];
  private lastT = 0;
  private acc = { mem: 0, pcie: 0 };
  private sig = '';
  private reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  /** relógio da câmera lenta: avança só quando a simulação está rodando */
  playing = true;
  private clock = 0;

  constructor(private canvas: HTMLCanvasElement, private gpu: GpuSim) {
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas 2D indisponível');
    this.ctx = ctx;
    this.layout();
    new ResizeObserver(() => this.resize()).observe(canvas.parentElement as HTMLElement);
  }

  layout(): void {
    const c = this.gpu.config, d = this.gpu.derived(), mt = MEM_TYPES[c.memType];
    const nCh = d.chips;
    const chH = Math.max(14, Math.min(26, mt.bitsPorChip * 0.62));
    const chGap = nCh > 8 ? 5 : 8;
    const chStack = nCh * chH + (nCh - 1) * chGap;
    const top = 64;
    const dieH = Math.max(300, chStack + 70);
    const die: Rect = { x: 250, y: top, w: 430, h: dieH };
    const board: Rect = { x: 140, y: top - 30, w: 750, h: dieH + 60 };
    const l2: Rect = { x: die.x + 14, y: die.y + die.h - 44, w: die.w - 28, h: 30 };
    const host: Rect = { x: 170, y: die.y + die.h / 2 - 50, w: 66, h: 100 };
    // SMs numa grade que preenche o die acima da L2
    const area: Rect = { x: die.x + 14, y: die.y + 44, w: die.w - 28, h: l2.y - die.y - 54 };
    const n = d.sms;
    let cols = Math.max(1, Math.round(Math.sqrt(n * area.w / area.h)));
    let rows = Math.ceil(n / cols);
    while (rows * cols < n) cols++;
    const cell = Math.min(54, area.w / cols, area.h / rows);
    const gx = area.x + (area.w - cols * cell) / 2, gy = area.y + (area.h - rows * cell) / 2;
    const sms: Rect[] = [];
    for (let i = 0; i < n; i++) sms.push({ x: gx + (i % cols) * cell + 1.5, y: gy + Math.floor(i / cols) * cell + 1.5, w: cell - 3, h: cell - 3 });
    // canais de memória: controlador na borda direita do die, faixa de fios, chip fora do die
    const chipsCol: Rect = { x: 752, y: die.y + (die.h - 44 - chStack) / 2, w: 100, h: chStack };
    const channels: Channel[] = [];
    for (let k = 0; k < nCh; k++) {
      const y = chipsCol.y + k * (chH + chGap);
      channels.push({
        ctl: { x: die.x + die.w - 12, y, w: 10, h: chH },
        chip: { x: chipsCol.x, y, w: chipsCol.w, h: chH },
        band: { x: die.x + die.w, y, w: chipsCol.x - die.x - die.w, h: chH },
        wires: mt.bitsPorChip,
      });
    }
    // PCIe: uma linha por lane, saindo da "CPU" (borda da placa-mãe) até a interface
    const laneGap = 3.2;
    const lanes: number[] = [];
    const lanesH = (c.pcieLanes - 1) * laneGap;
    for (let k = 0; k < c.pcieLanes; k++) lanes.push(host.y + host.h / 2 - lanesH / 2 + k * laneGap);
    const cpu: Rect = { x: 20, y: host.y + host.h / 2 - 40, w: 76, h: 80 };
    const pcie: Rect = { x: cpu.x + cpu.w, y: lanes[0] - 6, w: host.x - cpu.x - cpu.w, h: lanesH + 12 };
    const cotasY = board.y + board.h + 30;
    const carH = 4 * 19;
    const carY = cotasY + 40;
    this.geo = {
      h: carY + carH + 12,
      board, die, host, l2, gpu3d: { x: die.x + die.w - 54, y: die.y + 8, w: 46, h: 18 },
      frame: { x: die.x + 14, y: die.y + 30, w: die.w - 190, h: 6 },
      pcie, lanes, cpu, sms, channels, chipsCol, cotasY,
      carimbo: { x: 572, y: carY, w: 308, h: carH },
    };
    this.packets = [];
    this.resize();
  }

  resize(): void {
    const parent = this.canvas.parentElement as HTMLElement;
    if (!parent.clientWidth) return;
    const cssW = Math.max(200, parent.clientWidth - 22);
    this.scale = cssW / GPU_BASE_W;
    const dpr = window.devicePixelRatio || 1;
    this.canvas.style.height = this.geo.h * this.scale + 'px';
    this.canvas.width = Math.round(cssW * dpr);
    this.canvas.height = Math.round(this.geo.h * this.scale * dpr);
    this.ctx.setTransform(dpr * this.scale, 0, 0, dpr * this.scale, 0, 0);
  }

  hitTest(ev: MouseEvent): string | null {
    const r = this.canvas.getBoundingClientRect();
    const x = (ev.clientX - r.left) / this.scale, y = (ev.clientY - r.top) / this.scale;
    const g = this.geo;
    if (inside(g.gpu3d, x, y)) return 'gpu3d';
    for (let k = 0; k < g.channels.length; k++) {
      const ch = g.channels[k];
      if (inside(ch.chip, x, y)) return `gddr:${k}`;
      if (inside(ch.ctl, x, y)) return `memctl:${k}`;
      if (inside(ch.band, x, y)) return 'membus';
    }
    for (let i = 0; i < g.sms.length; i++) if (inside(g.sms[i], x, y)) return `sm:${i}`;
    if (inside(g.l2, x, y)) return 'gpu-l2';
    if (inside(g.frame, x, y)) return 'gpucarga';
    if (inside(g.host, x, y) || inside(g.pcie, x, y) || inside(g.cpu, x, y)) return 'pcie';
    if (inside(g.die, x, y)) return 'gpu';
    if (inside(g.board, x, y)) return 'gpu';
    if (y > g.cotasY - 14 && x < g.carimbo.x) return x > g.chipsCol.x - 300 ? 'membus' : 'pcie';
    return null;
  }

  /** estado de uma warp: 'calc' | 'espera' | 'ociosa', sorteado em blocos de tempo, estável dentro do bloco */
  private warp(sm: number, k: number, tick: number): 'calc' | 'espera' | 'ociosa' {
    const d = this.gpu.derived();
    let h = (sm * 73856093) ^ (k * 19349663) ^ (tick * 83492791);
    h = Math.imul(h ^ (h >>> 13), 0x5bd1e995); h ^= h >>> 15;
    const r = (h >>> 0) / 4294967296;
    if (r < d.occ.sm) return 'calc';
    return r < d.occ.sm + (1 - d.occ.sm) * 0.9 ? 'espera' : 'ociosa';
  }

  draw(now: number): void {
    const ctx = this.ctx, g = this.geo, gpu = this.gpu, c = gpu.config, d = gpu.derived(), mt = MEM_TYPES[c.memType], wl = GPU_WORKLOADS[c.workload];
    if (!this.canvas.width || !(this.canvas.parentElement as HTMLElement).clientWidth) return;
    // a configuração mudou por fora (lição, preset): refaz a geometria
    const sig = `${c.cudaCores}|${c.busBits}|${c.memType}|${c.pcieLanes}`;
    if (sig !== this.sig) { this.sig = sig; this.layout(); }
    const dt = Math.min(0.1, Math.max(0, (now - (this.lastT || now)) / 1000));
    this.lastT = now;
    if (this.playing) this.clock += dt;
    ctx.clearRect(0, 0, GPU_BASE_W, g.h);

    // placa (PCB): hachura fina, como o "fora do chip" da prancha 2
    hatch(ctx, g.board, 12);
    ctx.strokeStyle = INK; ctx.lineWidth = 1.25; ctx.strokeRect(g.board.x, g.board.y, g.board.w, g.board.h);
    font(ctx, 12.5, 600, 'semi-condensed'); ctx.fillStyle = INK;
    ctx.fillText('placa de vídeo (a placa de circuito)', g.board.x + 8, g.board.y - 8);
    ctx.fillText('placa-mãe', g.cpu.x, g.cpu.y - 8);

    // CPU / placa-mãe
    blockBox(ctx, g.cpu, { hot: this.hot === 'pcie' });
    blockLabel(ctx, g.cpu, 'CPU', 'e a RAM');
    // lanes do PCIe
    const pcieHot = this.hot === 'pcie';
    ctx.strokeStyle = pcieHot ? INK : PCIE; ctx.lineWidth = 1.1;
    ctx.beginPath();
    for (const y of g.lanes) { ctx.moveTo(g.cpu.x + g.cpu.w, y); ctx.lineTo(g.host.x, y); }
    ctx.stroke();
    font(ctx, 12, 600, 'semi-condensed'); ctx.fillStyle = PCIE;
    ctx.fillText(`×${c.pcieLanes}`, g.pcie.x + 6, g.pcie.y - 4);

    // die
    ctx.fillStyle = SHEET; ctx.fillRect(g.die.x, g.die.y, g.die.w, g.die.h);
    ctx.strokeStyle = INK; ctx.lineWidth = 1.75; ctx.strokeRect(g.die.x, g.die.y, g.die.w, g.die.h);
    font(ctx, 14, 620); ctx.fillStyle = INK;
    ctx.fillText('Chip da GPU (o die)', g.die.x + 12, g.die.y + 22);
    font(ctx, 12, 400, 'semi-condensed'); ctx.fillStyle = GRAPHITE;
    ctx.fillText(`${d.sms} SMs, ${num(c.cudaCores)} CUDA cores, ${c.clockGHz.toFixed(1).replace('.', ',')} GHz`, g.die.x + 152, g.die.y + 22);
    this.badge3d(g.gpu3d);

    // a unidade de trabalho em andamento (o quadro, o token…)
    const f = gpu.progress;
    ctx.fillStyle = WASH; ctx.fillRect(g.frame.x, g.frame.y, g.frame.w, g.frame.h);
    ctx.fillStyle = INK; ctx.fillRect(g.frame.x, g.frame.y, g.frame.w * f, g.frame.h);
    font(ctx, 11.5, 500, 'semi-condensed'); ctx.fillStyle = GRAPHITE;
    const unitSing = wl.unidade.replace(/s$/, '');
    ctx.fillText(`${unitSing} ${num(Math.floor(gpu.units) + 1)} em andamento`, g.frame.x + g.frame.w + 8, g.frame.y + 7, 150);

    // interface PCIe (host)
    blockBox(ctx, g.host, { hot: pcieHot, active: d.gargalo === 'pcie', color: PCIE });
    font(ctx, 12.5, 620, 'semi-condensed'); ctx.fillStyle = INK; ctx.fillText('PCIe', g.host.x + 8, g.host.y + 18);
    font(ctx, 11, 400, 'semi-condensed'); ctx.fillStyle = GRAPHITE;
    ctx.fillText('interface', g.host.x + 8, g.host.y + 32); ctx.fillText(`gen ${d.pcieGenEf}`, g.host.x + 8, g.host.y + 46);
    ctx.fillText(`${num(d.occ.pcie * 100)}% ocupado`, g.host.x + 8, g.host.y + g.host.h - 10, g.host.w - 12);
    ctx.strokeStyle = RULE_STRONG; ctx.lineWidth = 1; ctx.beginPath();
    ctx.moveTo(g.host.x + g.host.w, g.host.y + g.host.h / 2); ctx.lineTo(g.die.x, g.host.y + g.host.h / 2); ctx.stroke();

    // SMs: cada um com quatro warps
    const tick = Math.floor(this.clock * 6);
    for (let i = 0; i < g.sms.length; i++) {
      const s = g.sms[i], hot = this.hot === `sm:${i}`;
      ctx.fillStyle = SHEET; ctx.fillRect(s.x, s.y, s.w, s.h);
      ctx.strokeStyle = hot ? INK : RULE_STRONG; ctx.lineWidth = hot ? 1.5 : 0.75; ctx.strokeRect(s.x, s.y, s.w, s.h);
      const p = Math.max(1, s.w * 0.1), q = (s.w - 3 * p) / 2;
      for (let k = 0; k < 4; k++) {
        const st = this.warp(i, k, tick);
        ctx.fillStyle = st === 'calc' ? COLORS.L1 : st === 'espera' ? WAIT : WASH;
        ctx.globalAlpha = st === 'ociosa' ? 1 : 0.85;
        ctx.fillRect(s.x + p + (k % 2) * (q + p), s.y + p + Math.floor(k / 2) * (q + p), q, q);
      }
      ctx.globalAlpha = 1;
    }

    // L2
    blockBox(ctx, g.l2, { hot: this.hot === 'gpu-l2', fill: '#efeefc' });
    font(ctx, 12.5, 600, 'semi-condensed'); ctx.fillStyle = INK; ctx.textBaseline = 'middle';
    ctx.fillText('Cache L2, compartilhada por todos os SMs', g.l2.x + 10, g.l2.y + g.l2.h / 2);
    ctx.textBaseline = 'alphabetic';

    // canais de memória: controlador, fios (um por bit), chip
    const memHot = this.hot === 'membus';
    for (let k = 0; k < g.channels.length; k++) {
      const ch = g.channels[k];
      ctx.fillStyle = this.hot === `memctl:${k}` ? INK : GDDR; ctx.fillRect(ch.ctl.x, ch.ctl.y, ch.ctl.w, ch.ctl.h);
      ctx.strokeStyle = memHot ? INK : GDDR; ctx.lineWidth = 0.45; ctx.globalAlpha = memHot ? 0.9 : 0.6;
      ctx.beginPath();
      for (let w = 0; w < ch.wires; w++) {
        const y = ch.band.y + 1 + (w + 0.5) * (ch.band.h - 2) / ch.wires;
        ctx.moveTo(ch.band.x, y); ctx.lineTo(ch.band.x + ch.band.w, y);
      }
      ctx.stroke(); ctx.globalAlpha = 1;
      const hot = this.hot === `gddr:${k}`;
      rrect(ctx, ch.chip.x, ch.chip.y, ch.chip.w, ch.chip.h, 2);
      ctx.fillStyle = hot ? INK : '#2a2f36'; ctx.fill();
      font(ctx, Math.min(11.5, ch.chip.h - 4), 500, 'semi-condensed'); ctx.fillStyle = '#f2f4f3'; ctx.textBaseline = 'middle';
      ctx.fillText(`${mt.nome} ${num(c.chipGB, c.chipGB < 1 ? 1 : 0)} GB`, ch.chip.x + 7, ch.chip.y + ch.chip.h / 2 + 0.5, ch.chip.w - 10);
      ctx.textBaseline = 'alphabetic';
    }
    font(ctx, 12.5, 600, 'semi-condensed'); ctx.fillStyle = INK;
    ctx.fillText('VRAM', g.chipsCol.x, g.chipsCol.y - 22);
    font(ctx, 11.5, 400, 'semi-condensed'); ctx.fillStyle = GRAPHITE;
    ctx.fillText(`${d.chips} chips, ${num(d.vramGB, d.vramGB % 1 ? 1 : 0)} GB`, g.chipsCol.x, g.chipsCol.y - 8);
    if (wl.assetsGB > d.vramGB) {
      font(ctx, 11.5, 600, 'semi-condensed'); ctx.fillStyle = COLORS.SSD;
      ctx.fillText(`não cabe: faltam ${num(wl.assetsGB - d.vramGB, 1)} GB`, g.chipsCol.x - 4, g.chipsCol.y + g.chipsCol.h + 18, 130);
    }

    this.drawPackets(now);

    // cotas
    const y0 = g.cotasY;
    cota(ctx, g.cpu.x, g.host.x + g.host.w, y0, `PCIe ${d.pcieGenEf}.0 ×${c.pcieLanes}: ${num(d.pcieGBs, 1)} GB/s`, PCIE, { strong: d.gargalo === 'pcie' });
    font(ctx, 11.5, 400, 'semi-condensed'); ctx.fillStyle = GRAPHITE;
    ctx.fillText(`${c.pcieLanes} lanes × ${num(PCIE_LANE_GBS[d.pcieGenEf], 2)} GB/s${c.pcieGen > c.slotGen ? `, limitado pelo slot ${c.slotGen}.0` : ''}`, g.cpu.x, y0 + 20);
    cota(ctx, g.die.x, g.die.x + g.die.w - 8, y0, `${num(d.tflops, 1)} TFLOPS: ${num(c.cudaCores)} cores × 2 × ${c.clockGHz.toFixed(1).replace('.', ',')} GHz`, INK, { strong: d.gargalo === 'calculo' });
    font(ctx, 11.5, 400, 'semi-condensed'); ctx.fillStyle = GRAPHITE;
    ctx.fillText(`${d.sms} SMs × ${CORES_PER_SM} CUDA cores`, g.die.x, y0 + 20);
    cota(ctx, g.die.x + g.die.w + 8, g.board.x + g.board.w, y0, `${num(d.memGBs)} GB/s`, GDDR, { strong: d.gargalo === 'memoria' });
    font(ctx, 11.5, 400, 'semi-condensed'); ctx.fillStyle = GRAPHITE;
    ctx.fillText(`${c.busBits} bits ÷ 8 × ${num(d.gbps, d.gbps % 1 ? 1 : 0)} Gbps por fio`, g.die.x + g.die.w + 8, y0 + 20);
    cotaV(ctx, g.chipsCol.x + g.chipsCol.w + 10, g.chipsCol.y, g.chipsCol.y + g.chipsCol.h, '');
    ctx.save(); ctx.translate(g.chipsCol.x + g.chipsCol.w + 26, g.chipsCol.y + g.chipsCol.h / 2);
    ctx.rotate(-Math.PI / 2); font(ctx, 12, 650, 'semi-condensed'); ctx.fillStyle = INK; ctx.textAlign = 'center';
    ctx.fillText(`${c.busBits} bits = ${d.chips} × ${mt.bitsPorChip}`, 0, -2); ctx.restore();

    // como ler a prancha, ao lado do carimbo
    font(ctx, 12, 400, 'semi-condensed'); ctx.fillStyle = INK;
    const lerY = g.carimbo.y + 14;
    [`Cada ${unitSing} precisa de três coisas ao mesmo tempo:`, 'calcular nos SMs, ler a VRAM e receber dados pelo PCIe.',
      'As três correm em paralelo; a mais lenta decide o tempo.', 'A cota em negrito acima é o gargalo de agora.']
      .forEach((t, i) => ctx.fillText(t, g.cpu.x, lerY + i * 17, g.carimbo.x - g.cpu.x - 24));
    const neck = d.gargalo === 'calculo' ? 'cálculo (CUDA cores)' : d.gargalo === 'memoria' ? 'memória (VRAM)' : 'PCIe';
    carimbo(ctx, g.carimbo, [
      ['Prancha 3 de 3', 'Placa de vídeo'],
      ['Carga', wl.nome],
      ['Gargalo', neck],
      ['Tempo', `${num(gpu.timeMs, 1)} ms simulados, ${num(Math.floor(gpu.units))} ${wl.unidade}`],
    ]);
  }

  private badge3d(b: Rect): void {
    const ctx = this.ctx, hot = this.hot === 'gpu3d';
    rrect(ctx, b.x, b.y, b.w, b.h, 3); ctx.fillStyle = hot ? INK : SHEET; ctx.fill();
    ctx.strokeStyle = INK; ctx.lineWidth = 1; ctx.stroke();
    const fg = hot ? SHEET : INK;
    ctx.strokeStyle = fg; ctx.strokeRect(b.x + 6.5, b.y + 4.5, 16, 9);
    ctx.beginPath(); ctx.arc(b.x + 11, b.y + 9, 2.6, 0, Math.PI * 2); ctx.arc(b.x + 18, b.y + 9, 2.6, 0, Math.PI * 2); ctx.stroke();
    font(ctx, 11, 650); ctx.fillStyle = fg; ctx.textBaseline = 'middle'; ctx.fillText('3D', b.x + 27, b.y + b.h / 2 + 0.5); ctx.textBaseline = 'alphabetic';
  }

  /** pacotes: nascem na proporção da ocupação de cada ligação e andam a velocidade constante */
  private drawPackets(now: number): void {
    const ctx = this.ctx, g = this.geo, d = this.gpu.derived();
    if (this.reduced) return;
    const dtReal = this.playing ? 1 / 60 : 0;
    // até ~9 pacotes por segundo por canal com o barramento 100% ocupado
    this.acc.mem += dtReal * d.occ.mem * 9 * g.channels.length;
    this.acc.pcie += dtReal * d.occ.pcie * 14;
    while (this.acc.mem >= 1) { this.acc.mem--; this.packets.push({ kind: 'mem', ch: Math.floor(Math.random() * g.channels.length), sm: Math.floor(Math.random() * g.sms.length), t0: now, dur: 900, lane: 0 }); }
    while (this.acc.pcie >= 1) { this.acc.pcie--; this.packets.push({ kind: 'pcie', ch: 0, sm: Math.floor(Math.random() * g.sms.length), t0: now, dur: 1300, lane: Math.floor(Math.random() * g.lanes.length) }); }
    if (this.packets.length > 600) this.packets.splice(0, this.packets.length - 600);
    const keep: Packet[] = [];
    for (const p of this.packets) {
      const f = (now - p.t0) / p.dur;
      if (f > 1) continue;
      keep.push(p);
      const sm = g.sms[p.sm] ?? g.sms[0];
      const smC = { x: sm.x + sm.w / 2, y: sm.y + sm.h / 2 };
      let pts: Array<{ x: number; y: number }>;
      if (p.kind === 'mem') {
        const ch = g.channels[p.ch] ?? g.channels[0];
        const y = ch.band.y + ch.band.h / 2;
        pts = [{ x: ch.chip.x, y }, { x: ch.ctl.x, y }, { x: g.l2.x + g.l2.w - 20, y: g.l2.y + g.l2.h / 2 }, smC];
      } else {
        const y = g.lanes[p.lane] ?? g.lanes[0];
        pts = [{ x: g.cpu.x + g.cpu.w, y }, { x: g.host.x, y }, { x: g.host.x + g.host.w, y: g.host.y + g.host.h / 2 }, { x: g.die.x + 6, y: g.host.y + g.host.h / 2 }, smC];
      }
      const pos = along(pts, Math.max(0, Math.min(1, f)));
      ctx.beginPath(); ctx.arc(pos.x, pos.y, 3.6, 0, Math.PI * 2);
      ctx.fillStyle = p.kind === 'mem' ? GDDR : PCIE; ctx.fill();
      ctx.strokeStyle = SHEET; ctx.lineWidth = 1.2; ctx.stroke();
    }
    this.packets = keep;
    void RULE;
  }
}

function along(pts: Array<{ x: number; y: number }>, f: number): { x: number; y: number } {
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
