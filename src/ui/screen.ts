/* screen.ts — o que o monitor do tour 3D mostra, desenhado em Canvas 2D (vira textura na cena).
   O ritmo é o da placa de vídeo: no jogo, cada quadro mostra o mundo no instante em que a placa terminou
   de desenhá-lo (então, com poucos quadros por segundo, a estrada anda aos trancos); na IA, as palavras
   aparecem no ritmo dos tokens; na renderização, a imagem fica mais limpa a cada amostra. */
import type { GpuWorkloadId } from '../sim/gpu';

export interface ScreenFrame {
  workload: GpuWorkloadId;
  /** unidades de trabalho já concluídas pela placa (quadros, tokens, amostras, lotes) */
  units: number;
  /** unidades por segundo */
  rate: number;
  /** segundos de relógio, para o cursor piscar */
  t: number;
  off: boolean;
}

const RESPOSTA = 'A memória de um computador funciona em camadas. Perto do processador ficam as caches, pequenas e muito rápidas. Depois vem a RAM, maior e mais lenta, que guarda os programas abertos. Por último o disco, enorme, que guarda tudo mesmo desligado. Quando o dado está perto, o processador trabalha; quando está longe, ele espera. Por isso um computador com pouca RAM fica lento: ele precisa buscar no disco o que não coube na mesa.';
const PALAVRAS = RESPOSTA.split(' ');

let rendered: HTMLCanvasElement | null = null;

export function drawScreen(ctx: CanvasRenderingContext2D, w: number, h: number, f: ScreenFrame): void {
  ctx.save();
  if (f.off) {
    ctx.fillStyle = '#050607'; ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#4b535b'; ctx.font = `500 ${Math.round(h * 0.05)}px Archivo, system-ui, sans-serif`;
    ctx.textAlign = 'center'; ctx.fillText('sem sinal', w / 2, h / 2);
    ctx.restore();
    return;
  }
  switch (f.workload) {
    case 'jogo1080': case 'jogo4k': game(ctx, w, h, Math.floor(f.units) / Math.max(f.rate, 1e-6), f.workload === 'jogo4k'); break;
    case 'llm': chat(ctx, w, h, Math.floor(f.units), f.t); break;
    case 'render': render(ctx, w, h, Math.floor(f.units)); break;
    case 'treino': training(ctx, w, h, Math.floor(f.units)); break;
  }
  ctx.restore();
}

/** uma estrada na montanha; `time` é o instante do mundo no último quadro pronto */
function game(ctx: CanvasRenderingContext2D, w: number, h: number, time: number, k4: boolean): void {
  const hz = h * 0.48;
  ctx.fillStyle = '#9cc4da'; ctx.fillRect(0, 0, w, hz);
  ctx.fillStyle = '#f4e3a1'; ctx.beginPath(); ctx.arc(w * 0.78, h * 0.16, h * 0.07, 0, Math.PI * 2); ctx.fill();
  const ridge = (color: string, amp: number, base: number, speed: number, freq: number) => {
    ctx.fillStyle = color; ctx.beginPath(); ctx.moveTo(0, hz);
    for (let x = 0; x <= w; x += 8) {
      const u = x / w * freq + time * speed;
      ctx.lineTo(x, base - amp * (0.55 * Math.sin(u) + 0.3 * Math.sin(u * 2.3 + 1.7) + 0.15 * Math.sin(u * 5.1)));
    }
    ctx.lineTo(w, hz); ctx.closePath(); ctx.fill();
  };
  ridge('#7c93a6', h * 0.12, hz - h * 0.06, 0.05, 5);
  ridge('#5f7d6d', h * 0.08, hz, 0.12, 7);
  ctx.fillStyle = '#6f9a5a'; ctx.fillRect(0, hz, w, h - hz);
  // estrada em perspectiva
  const top = w * 0.03, bottom = w * 0.42;
  ctx.fillStyle = '#4a4f55';
  ctx.beginPath(); ctx.moveTo(w / 2 - top, hz); ctx.lineTo(w / 2 + top, hz); ctx.lineTo(w / 2 + bottom, h); ctx.lineTo(w / 2 - bottom, h); ctx.closePath(); ctx.fill();
  // faixas no centro, andando com o tempo do mundo
  ctx.fillStyle = '#e9e4cf';
  const phase = (time * 1.4) % 1;
  for (let i = 0; i < 9; i++) {
    const z0 = (i + phase) / 9, z1 = (i + phase + 0.45) / 9;
    const y0 = hz + (h - hz) * z0 * z0, y1 = hz + (h - hz) * z1 * z1;
    const ww0 = (top + (bottom - top) * z0 * z0) * 0.04, ww1 = (top + (bottom - top) * z1 * z1) * 0.04;
    ctx.beginPath(); ctx.moveTo(w / 2 - ww0, y0); ctx.lineTo(w / 2 + ww0, y0); ctx.lineTo(w / 2 + ww1, y1); ctx.lineTo(w / 2 - ww1, y1); ctx.closePath(); ctx.fill();
  }
  // árvores à beira da estrada (mais detalhe em 4K)
  const trees = k4 ? 7 : 4;
  for (let i = 0; i < trees; i++) {
    const z = ((i / trees + time * 0.35) % 1);
    const y = hz + (h - hz) * z * z, s = 6 + z * z * h * 0.22;
    for (const side of [-1, 1]) {
      const x = w / 2 + side * (top + (bottom - top) * z * z + s * 0.9);
      ctx.fillStyle = '#5b3f2a'; ctx.fillRect(x - s * 0.08, y - s * 0.5, s * 0.16, s * 0.5);
      ctx.fillStyle = k4 ? '#3f6e3c' : '#46754a';
      ctx.beginPath(); ctx.moveTo(x, y - s * 1.6); ctx.lineTo(x + s * 0.5, y - s * 0.4); ctx.lineTo(x - s * 0.5, y - s * 0.4); ctx.closePath(); ctx.fill();
    }
  }
  // o carro, com um leve balanço
  const cx = w / 2 + Math.sin(time * 1.3) * w * 0.05, cy = h * 0.86;
  ctx.fillStyle = '#c8462f'; ctx.fillRect(cx - w * 0.06, cy - h * 0.06, w * 0.12, h * 0.07);
  ctx.fillStyle = '#2a2f35'; ctx.fillRect(cx - w * 0.045, cy - h * 0.1, w * 0.09, h * 0.045);
  ctx.fillStyle = '#16191c'; ctx.fillRect(cx - w * 0.065, cy + h * 0.005, w * 0.025, h * 0.03); ctx.fillRect(cx + w * 0.04, cy + h * 0.005, w * 0.025, h * 0.03);
}

/** a IA respondendo, uma palavra por token */
function chat(ctx: CanvasRenderingContext2D, w: number, h: number, tokens: number, t: number): void {
  ctx.fillStyle = '#f3f5f4'; ctx.fillRect(0, 0, w, h);
  const pad = w * 0.06, fs = Math.round(h * 0.052);
  ctx.font = `500 ${fs}px Archivo, system-ui, sans-serif`;
  ctx.fillStyle = '#14202b';
  const q = 'Como funciona a memória de um computador?';
  const qw = ctx.measureText(q).width + fs * 1.4;
  ctx.fillStyle = '#dfe6e4'; ctx.fillRect(w - pad - qw, h * 0.07, qw, fs * 1.9);
  ctx.fillStyle = '#14202b'; ctx.fillText(q, w - pad - qw + fs * 0.7, h * 0.07 + fs * 1.25);
  // a resposta recomeça depois de uma pausa, para a tela nunca ficar parada
  const ciclo = PALAVRAS.length + 25, n = Math.min(PALAVRAS.length, tokens % ciclo);
  ctx.font = `400 ${fs}px Archivo, system-ui, sans-serif`;
  let x = pad, y = h * 0.07 + fs * 3.6;
  const lh = fs * 1.45, maxX = w - pad;
  for (let i = 0; i < n; i++) {
    const word = PALAVRAS[i] + ' ', ww = ctx.measureText(word).width;
    if (x + ww > maxX) { x = pad; y += lh; }
    ctx.fillText(word, x, y);
    x += ww;
  }
  if (Math.floor(t * 2) % 2 === 0) { ctx.fillStyle = '#14202b'; ctx.fillRect(x + 2, y - fs * 0.8, fs * 0.45, fs * 0.95); }
}

/** a imagem limpa da cena renderizada, calculada uma vez */
function renderedScene(): HTMLCanvasElement {
  if (rendered) return rendered;
  const cw = 160, ch = 90;
  const cv = document.createElement('canvas');
  cv.width = cw; cv.height = ch;
  const c2 = cv.getContext('2d') as CanvasRenderingContext2D;
  const img = c2.createImageData(cw, ch);
  const spheres = [{ x: -0.55, y: 0, z: 2.6, r: 0.42, c: [226, 75, 74] }, { x: 0.15, y: 0.05, z: 3.1, r: 0.5, c: [55, 138, 221] }, { x: 0.85, y: -0.05, z: 2.4, r: 0.36, c: [29, 158, 117] }];
  const light = [0.5, 0.8, -0.4], ll = Math.hypot(...light);
  for (let py = 0; py < ch; py++) for (let px = 0; px < cw; px++) {
    const dx = (px / cw - 0.5) * 1.8, dy = -(py / ch - 0.5) * 1.0, dl = Math.hypot(dx, dy, 1);
    const d = [dx / dl, dy / dl, 1 / dl];
    let best = Infinity, col = py > ch * 0.55 ? [196, 200, 194] : [226, 232, 236];
    for (const s of spheres) {
      const oc = [-s.x, -s.y, -s.z], b = oc[0] * d[0] + oc[1] * d[1] + oc[2] * d[2];
      const cc = oc[0] ** 2 + oc[1] ** 2 + oc[2] ** 2 - s.r * s.r, disc = b * b - cc;
      if (disc < 0) continue;
      const tt = -b - Math.sqrt(disc);
      if (tt <= 0 || tt >= best) continue;
      best = tt;
      const n = [(d[0] * tt - s.x) / s.r, (d[1] * tt - s.y) / s.r, (d[2] * tt - s.z) / s.r];
      const lam = Math.max(0.12, (n[0] * light[0] + n[1] * light[1] + n[2] * light[2]) / ll);
      col = s.c.map(v => Math.min(255, v * (0.35 + 0.75 * lam)));
    }
    const i = (py * cw + px) * 4;
    img.data[i] = col[0]; img.data[i + 1] = col[1]; img.data[i + 2] = col[2]; img.data[i + 3] = 255;
  }
  c2.putImageData(img, 0, 0);
  rendered = cv;
  return cv;
}

/** renderização progressiva: pixelada e com ruído no começo, mais limpa a cada amostra */
function render(ctx: CanvasRenderingContext2D, w: number, h: number, samples: number): void {
  const s = samples % 96;
  const src = renderedScene();
  const block = Math.max(1, 16 >> Math.min(4, Math.floor(Math.log2(s + 1))));
  const small = document.createElement('canvas');
  small.width = Math.ceil(src.width / block); small.height = Math.ceil(src.height / block);
  const sc = small.getContext('2d') as CanvasRenderingContext2D;
  sc.drawImage(src, 0, 0, small.width, small.height);
  ctx.imageSmoothingEnabled = block === 1;
  ctx.drawImage(small, 0, 0, w, h);
  // ruído que some com as amostras
  const dots = Math.round(5000 / (s + 1));
  let seed = s * 9973 + 17;
  const rnd = () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; };
  for (let i = 0; i < dots; i++) {
    const v = Math.round(rnd() * 255);
    ctx.fillStyle = `rgb(${v},${v},${v})`;
    ctx.fillRect(rnd() * w, rnd() * h, 2, 2);
  }
  ctx.fillStyle = 'rgba(20,32,43,.75)'; ctx.fillRect(0, h - 6, w, 6);
  ctx.fillStyle = '#1d9e75'; ctx.fillRect(0, h - 6, w * (s / 95), 6);
}

/** treino: a curva de erro caindo lote a lote */
function training(ctx: CanvasRenderingContext2D, w: number, h: number, batches: number): void {
  ctx.fillStyle = '#10161c'; ctx.fillRect(0, 0, w, h);
  const n = batches % 400;
  const x0 = w * 0.08, x1 = w * 0.92, y0 = h * 0.15, y1 = h * 0.62;
  ctx.strokeStyle = '#2d3a44'; ctx.lineWidth = 1;
  for (let i = 0; i <= 4; i++) { const y = y0 + (y1 - y0) * i / 4; ctx.beginPath(); ctx.moveTo(x0, y); ctx.lineTo(x1, y); ctx.stroke(); }
  ctx.strokeStyle = '#e9a23b'; ctx.lineWidth = 2.5; ctx.beginPath();
  for (let i = 0; i <= n; i++) {
    const loss = 2.2 * Math.exp(-i / 70) + 0.15 + 0.12 * Math.sin(i * 1.7) * Math.exp(-i / 200);
    const x = x0 + (x1 - x0) * i / 400, y = y1 - (y1 - y0) * (loss / 2.5) * 0.95;
    if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
  }
  ctx.stroke();
  // o lote atual: uma fileira de imagens trocando a cada lote
  const size = w / 12;
  for (let i = 0; i < 8; i++) {
    const hue = (batches * 37 + i * 53) % 360;
    ctx.fillStyle = `hsl(${hue} 35% 55%)`;
    ctx.fillRect(x0 + i * (size * 1.15), h * 0.72, size, size * 0.8);
  }
}
