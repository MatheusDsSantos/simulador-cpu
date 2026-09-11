/* particles.ts — caminhos e interpolação das partículas.
   Uma partícula nasce no bloco de origem (nível onde o dado foi encontrado) e percorre
   todos os níveis intermediários até a faixa da thread que pediu. A posição ao longo do
   caminho é (ciclo_atual − ciclo_pedido) / latência: partículas da RAM andam bem mais
   devagar que as da L2, e o usuário vê "o núcleo esperando o dado chegar".
   No nível 4, dados chegam ao estágio "memória" e instruções (via L1i) ao estágio "buscar". */
import type { Level, Particle } from '../sim/engine';
import type { Geometry, Row } from './floorplan';

export interface Point { x: number; y: number }

const ORDER: readonly Level[] = ['SSD', 'RAM', 'L3', 'L2', 'L1'];

/** pontos que a partícula percorre do nível de origem até a faixa/estágio da thread */
export function pathFor(g: Geometry, p: Particle): Point[] {
  const r: Row = g.rows[p.core];
  const lane = r.lanes[p.thread] ?? r.lanes[0];
  const isInstr = p.kind === 'instr' && !!r.l1i;
  let dest: Point;
  if (lane.stages) {
    const box = lane.stages[isInstr ? 0 : 3];
    dest = { x: box.x, y: box.y + box.h / 2 };
  } else dest = { x: lane.x, y: lane.y + lane.h / 2 };

  if (!g.showCaches) {
    // nível de detalhe 1: as caches ficam escondidas dentro do núcleo. Dados de fora do chip
    // atravessam o fio RAM → núcleo; acertos em cache são um salto curto a partir da borda do chip.
    const edge: Point = { x: r.core.x, y: r.mid };
    const outside: Record<'SSD' | 'RAM', Point[]> = {
      SSD: [{ x: g.ssd.x + g.ssd.w, y: g.midAll }, { x: g.ram.x, y: g.midAll }],
      RAM: [{ x: g.ram.x + g.ram.w, y: g.midAll }, { x: g.busX, y: g.midAll }, { x: g.busX, y: r.mid }, edge],
    };
    if (p.level === 'SSD') return [...outside.SSD, ...outside.RAM, dest];
    if (p.level === 'RAM') return [...outside.RAM, dest];
    return [edge, dest];
  }
  // a L1 de dados fica em cima e a de instruções embaixo (nível 4): cada uma com seu fio
  const l1 = isInstr ? r.l1i! : r.l1;
  const l1mid = l1.y + l1.h / 2;
  const segs: Record<Level, Point[]> = {
    SSD: [{ x: g.ssd.x + g.ssd.w, y: g.midAll }, { x: g.ram.x, y: g.midAll }],
    RAM: [{ x: g.ram.x + g.ram.w, y: g.midAll }, { x: g.l3.x, y: g.midAll }],
    L3: [{ x: g.l3.x + g.l3.w, y: g.midAll }, { x: g.busX, y: g.midAll }, { x: g.busX, y: r.mid }, { x: r.l2.x, y: r.mid }],
    L2: [{ x: r.l2.x + r.l2.w, y: l1mid }, { x: l1.x, y: l1mid }],
    L1: [{ x: l1.x + l1.w, y: l1mid }, dest],
  };
  let pts: Point[] = [];
  for (let i = ORDER.indexOf(p.level); i < ORDER.length; i++) pts = pts.concat(segs[ORDER[i]]);
  return pts;
}

/** ponto na fração f (0..1) do comprimento total da polilinha */
export function pointAt(pts: Point[], f: number): Point {
  let total = 0;
  const lens: number[] = [];
  for (let i = 1; i < pts.length; i++) {
    const l = Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y);
    lens.push(l); total += l;
  }
  let d = f * total;
  for (let i = 0; i < lens.length; i++) {
    if (d <= lens[i] || i === lens.length - 1) {
      const t = lens[i] ? Math.min(1, d / lens[i]) : 1;
      return { x: pts[i].x + (pts[i + 1].x - pts[i].x) * t, y: pts[i].y + (pts[i + 1].y - pts[i].y) * t };
    }
    d -= lens[i];
  }
  return pts[pts.length - 1];
}

/** fração do caminho já percorrida; null se a partícula ainda não saiu ou já chegou faz tempo */
export function progress(p: Particle, cycle: number): number | null {
  const f = (cycle - p.start) / p.lat;
  if (f < 0 || f > 1.05) return null;
  return Math.min(1, f);
}
