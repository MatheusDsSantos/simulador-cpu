/* three/case.ts — o gabinete torre e o que tem dentro, vistos de fora. 1 unidade = 1 cm.
   Coordenadas do gabinete: origem no centro do piso; x vai de trás (−) para a frente (+), y para cima,
   z da parede da placa-mãe (−) para a lateral de vidro (+).

   As peças são exteriores simples e fechados (a placa de vídeo com o cooler, a fonte com a caixa, o HD
   com a tampa): o tour é para mostrar o computador como ele é. O "por dentro" de cada peça continua nos
   inspetores 3D. Cada peça tem materiais próprios: o destaque acende o emissivo, e um material
   compartilhado acenderia a peça vizinha junto. */
import * as THREE from 'three';
import type { PieceId } from '../../content/tour';
import { buildCpu } from './cpu';
import { buildNvme } from './storage';

export const CASE = { L: 45, H: 46, D: 21 };

export type FanKind = 'case' | 'cpu' | 'gpu';
export type CableKind = 'atx' | 'eps' | 'pcie' | 'sata';

export interface CaseBuild {
  root: THREE.Group;
  /** a casca (paredes, frente, vidro): a peça "gabinete" vista da mesa */
  shell: THREE.Group;
  /** a lateral de vidro, que desliza para fora quando o gabinete abre */
  glass: THREE.Group;
  glassMat: THREE.MeshStandardMaterial;
  pieces: Map<PieceId, THREE.Group>;
  fans: Array<{ rotor: THREE.Object3D; kind: FanKind }>;
  cables: Array<{ curve: THREE.CatmullRomCurve3; kind: CableKind }>;
  /** materiais do cooler: ficam translúcidos quando o processador está em foco */
  coolerMats: THREE.MeshStandardMaterial[];
  /** o LED de ligado na frente */
  led: THREE.MeshBasicMaterial;
  dispose(): void;
}

export function buildCase(cores: number): CaseBuild {
  const disposables: Array<{ dispose(): void }> = [];
  const root = new THREE.Group();
  const pieces = new Map<PieceId, THREE.Group>();
  const fans: CaseBuild['fans'] = [];
  const cables: CaseBuild['cables'] = [];

  const M = (color: number, extra: Partial<THREE.MeshStandardMaterialParameters> = {}): THREE.MeshStandardMaterial => {
    const m = new THREE.MeshStandardMaterial({ color, roughness: 0.6, metalness: 0.15, ...extra });
    disposables.push(m);
    return m;
  };
  const G = <T extends THREE.BufferGeometry>(g: T): T => { disposables.push(g); return g; };
  const box = (parent: THREE.Object3D, w: number, h: number, d: number, mat: THREE.Material, x: number, y: number, z: number): THREE.Mesh => {
    const m = new THREE.Mesh(G(new THREE.BoxGeometry(w, h, d)), mat);
    m.position.set(x, y, z);
    parent.add(m);
    return m;
  };
  /** cilindro com o eixo em x, y ou z */
  const cyl = (parent: THREE.Object3D, r: number, h: number, mat: THREE.Material, x: number, y: number, z: number, axis: 'x' | 'y' | 'z' = 'y', seg = 24): THREE.Mesh => {
    const m = new THREE.Mesh(G(new THREE.CylinderGeometry(r, r, h, seg)), mat);
    m.position.set(x, y, z);
    if (axis === 'x') m.rotation.z = Math.PI / 2;
    if (axis === 'z') m.rotation.x = Math.PI / 2;
    parent.add(m);
    return m;
  };
  const piece = (id: PieceId): THREE.Group => {
    const g = new THREE.Group();
    g.userData.piece = id;
    root.add(g);
    pieces.set(id, g);
    return g;
  };

  /** ventoinha de `size` cm com o eixo em `axis`; devolve o rotor (gira em torno do eixo local z) */
  function fan(parent: THREE.Object3D, size: number, frameMat: THREE.Material, bladeMat: THREE.Material, x: number, y: number, z: number, axis: 'x' | 'y' | 'z', kind: FanKind): void {
    const g = new THREE.Group();
    g.position.set(x, y, z);
    if (axis === 'x') g.rotation.y = Math.PI / 2;
    if (axis === 'y') g.rotation.x = -Math.PI / 2;
    const t = 2.4 * size / 12, bar = size * 0.07;
    box(g, size, bar, t, frameMat, 0, size / 2 - bar / 2, 0);
    box(g, size, bar, t, frameMat, 0, -size / 2 + bar / 2, 0);
    box(g, bar, size, t, frameMat, size / 2 - bar / 2, 0, 0);
    box(g, bar, size, t, frameMat, -size / 2 + bar / 2, 0, 0);
    const ring = new THREE.Mesh(G(new THREE.CylinderGeometry(size * 0.47, size * 0.47, t * 0.9, 40, 1, true)), frameMat);
    ring.rotation.x = Math.PI / 2;
    g.add(ring);
    const rotor = new THREE.Group();
    cyl(rotor, size * 0.17, t * 0.7, frameMat, 0, 0, 0, 'z', 28);
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * Math.PI * 2;
      const blade = new THREE.Mesh(G(new THREE.BoxGeometry(size * 0.3, size * 0.13, 0.08)), bladeMat);
      blade.position.set(Math.cos(a) * size * 0.31, Math.sin(a) * size * 0.31, 0);
      blade.rotation.z = a;
      blade.rotation.x = 0.45;
      rotor.add(blade);
    }
    g.add(rotor);
    parent.add(g);
    fans.push({ rotor, kind });
  }

  const { L, H, D } = CASE;
  const zWall = -D / 2;

  // ---------------------------------------------------------------- casca
  const shell = new THREE.Group();
  shell.userData.piece = 'gabinete';
  root.add(shell);
  const metal = M(0x2a3038, { metalness: 0.45, roughness: 0.5 });
  const inner = M(0x4a535d, { roughness: 0.75 });
  const front = M(0x1c2127, { roughness: 0.8 });
  box(shell, L, 0.4, D, metal, 0, 0.6, 0);                         // piso
  box(shell, L, 0.4, D, metal, 0, H - 0.2, 0);                     // teto
  box(shell, L, H, 0.4, inner, 0, H / 2, zWall + 0.2);             // parede da placa-mãe
  box(shell, 0.4, H, D, metal, -L / 2 + 0.2, H / 2, 0);            // traseira
  box(shell, 1.2, H, D + 0.4, front, L / 2 + 0.2, H / 2, 0);       // frente
  for (const [fx, fz] of [[-L / 2 + 3, -D / 2 + 2], [-L / 2 + 3, D / 2 - 2], [L / 2 - 3, -D / 2 + 2], [L / 2 - 3, D / 2 - 2]]) {
    box(shell, 4, 0.4, 2.4, front, fx, 0.2, fz);                   // pés
  }
  cyl(shell, 0.7, 0.3, M(0x8c959d, { metalness: 0.7 }), L / 2 - 2.4, H + 0.15, 4, 'y');  // botão de ligar
  const led = new THREE.MeshBasicMaterial({ color: 0x29c48f });
  disposables.push(led);
  const ledMesh = new THREE.Mesh(G(new THREE.SphereGeometry(0.28, 12, 12)), led);
  ledMesh.position.set(L / 2 - 2.4, H + 0.12, 6.4);
  shell.add(ledMesh);
  // gaiola dos discos, embaixo na frente
  const cage = M(0x323941, { metalness: 0.4 });
  for (const cz of [-8.2, 5.8]) {
    box(shell, 15, 0.3, 0.3, cage, 14.3, 5.6, cz);
    box(shell, 15, 0.3, 0.3, cage, 14.3, 10.4, cz);
    box(shell, 0.3, 14, 0.3, cage, 6.9, 7.8, cz);
  }
  // a lateral de vidro, com a moldura
  const glass = new THREE.Group();
  const glassMat = M(0xa9c3cf, { transparent: true, opacity: 0.2, roughness: 0.05, metalness: 0.1, depthWrite: false });
  box(glass, L - 0.4, H - 0.4, 0.3, glassMat, 0, 0, 0);
  const rim = M(0x1c2127);
  box(glass, L, 0.8, 0.4, rim, 0, H / 2 - 0.4, 0.05);
  box(glass, L, 0.8, 0.4, rim, 0, -H / 2 + 0.4, 0.05);
  glass.position.set(0, H / 2, D / 2 + 0.2);
  shell.add(glass);

  // ---------------------------------------------------------------- placa-mãe (ATX 30,5 × 24,4)
  const board = piece('placa-mae');
  const bx = (u: number) => -L / 2 + 1 + u;      // u: da borda traseira (0) para a frente (24,4)
  const by = (v: number) => H - 2 - v;           // v: da borda de cima (0) para baixo (30,5)
  const zb = zWall + 0.85;                       // face da placa (depois dos espaçadores)
  const pcb = M(0x23372f, { roughness: 0.7 });
  box(board, 24.4, 30.5, 0.16, pcb, bx(12.2), by(15.25), zb - 0.08);
  const heatsink = M(0x4b545d, { metalness: 0.55, roughness: 0.4 });
  const plastic = M(0x23292f);
  box(board, 2.3, 11, 2.8, M(0x2f363e, { metalness: 0.3 }), bx(1.15), by(6.5), zb + 1.4);   // tampa das saídas traseiras
  box(board, 7, 2.3, 1.6, heatsink, bx(8.2), by(1.8), zb + 0.8);                            // dissipador do VRM
  box(board, 5.4, 5.4, 0.3, M(0x9aa3aa, { metalness: 0.7 }), bx(11), by(8), zb + 0.15);     // soquete
  for (const u of [16.4, 17.6, 18.8, 20]) box(board, 0.85, 14.2, 0.75, plastic, bx(u), by(9.65), zb + 0.38);  // slots de memória
  box(board, 0.9, 5.4, 1.6, M(0x121519), bx(23.6), by(13.5), zb + 0.8);                     // conector de 24 pinos
  box(board, 2.2, 0.9, 1.4, M(0x121519), bx(3), by(0.6), zb + 0.7);                         // conector de 8 pinos do processador
  box(board, 8.9, 0.9, 1.1, M(0x5b646d, { metalness: 0.6 }), bx(8.45), by(17.5), zb + 0.55); // slot PCIe ×16 (reforçado)
  box(board, 8.9, 0.8, 0.9, plastic, bx(8.45), by(25.5), zb + 0.45);                        // segundo slot ×16
  box(board, 2.5, 0.8, 0.9, plastic, bx(5.2), by(21.5), zb + 0.45);                         // slot ×1
  box(board, 5, 5, 0.9, heatsink, bx(18.5), by(25), zb + 0.45);                             // dissipador do chipset
  for (const v of [23.6, 24.8]) box(board, 0.9, 0.7, 0.9, M(0x2c3a52), bx(23.6), by(v), zb + 0.45);  // portas SATA
  cyl(board, 1, 0.3, M(0xb9c1c7, { metalness: 0.8, roughness: 0.3 }), bx(14), by(27.5), zb + 0.15, 'z');  // bateria do relógio
  for (let i = 0; i < 6; i++) cyl(board, 0.32, 0.9, M(0x2e353c, { metalness: 0.4 }), bx(5.6 + i * 0.9), by(4.3), zb + 0.45, 'z', 12);  // capacitores

  // ---------------------------------------------------------------- SSD NVMe no slot M.2
  const nvme = piece('nvme');
  const nv = buildNvme();
  nv.root.rotation.x = Math.PI / 2;
  nv.root.position.set(bx(9), by(15.6), zb + 0.25);
  nvme.add(nv.root);
  disposables.push({ dispose: nv.dispose });

  // ---------------------------------------------------------------- processador e cooler
  const cpuGroup = piece('processador');
  const cpu = buildCpu(cores);
  cpu.root.rotation.x = Math.PI / 2;
  cpu.root.scale.setScalar(0.9);
  cpu.root.position.set(bx(11), by(8), zb + 0.45);
  cpuGroup.add(cpu.root);
  disposables.push({ dispose: cpu.dispose });
  const coolerMats: THREE.MeshStandardMaterial[] = [];
  const CM = (color: number, extra: Partial<THREE.MeshStandardMaterialParameters> = {}) => { const m = M(color, extra); coolerMats.push(m); return m; };
  const fin = CM(0xc3cacf, { metalness: 0.65, roughness: 0.35 });
  const copper = CM(0xb87333, { metalness: 0.8, roughness: 0.3 });
  const cx = bx(11), cy = by(8);
  box(cpuGroup, 4.2, 4.2, 1.1, CM(0x9aa3aa, { metalness: 0.7, roughness: 0.3 }), cx, cy, zb + 0.9);   // base sobre o processador
  for (const dx of [-1.2, -0.4, 0.4, 1.2]) cyl(cpuGroup, 0.3, 13, copper, cx + dx, cy - 4.8, zb + 7.6, 'z', 12);  // heat pipes
  const finZ = zb + 8.5;
  for (let i = 0; i < 30; i++) box(cpuGroup, 5, 0.12, 12, fin, cx, cy - 6 + i * 0.41, finZ);
  box(cpuGroup, 5.3, 0.5, 12.3, CM(0x2a3038, { metalness: 0.5 }), cx, cy + 6.3, finZ);              // tampa de cima
  fan(cpuGroup, 12, CM(0x23292f), CM(0x30373e), cx + 3.8, cy, finZ, 'x', 'cpu');

  // ---------------------------------------------------------------- memória RAM
  const ram = piece('ram');
  for (const u of [17.6, 20]) {
    const spreader = M(0x48525d, { metalness: 0.55, roughness: 0.4 });
    box(ram, 0.7, 13.3, 3.3, spreader, bx(u), by(9.65), zb + 0.75 + 1.65);
    box(ram, 0.75, 13.3, 0.4, M(0x8e99a2, { metalness: 0.5 }), bx(u), by(9.65), zb + 0.75 + 3.3);
  }

  // ---------------------------------------------------------------- placa de vídeo (horizontal, ventoinhas para baixo)
  const gpu = piece('placa-de-video');
  const gy = by(17.5) - 0.1;                 // altura da placa de circuito, alinhada ao slot
  const gx0 = -L / 2 + 0.6, gl = 26, gw = 10.8;
  const gxc = gx0 + gl / 2, gzc = zb + 0.6 + gw / 2 - 1.2;
  box(gpu, gl, 0.16, gw, M(0x18221d), gxc, gy, gzc);                                            // placa de circuito
  box(gpu, gl, 0.3, gw, M(0x39414a, { metalness: 0.6, roughness: 0.35 }), gxc, gy + 0.25, gzc);  // backplate
  const shroud = M(0x262c33, { metalness: 0.35, roughness: 0.45 });
  box(gpu, gl, 4, gw, shroud, gxc, gy - 2.1, gzc);
  box(gpu, 0.15, 5.6, 12, M(0x9aa3aa, { metalness: 0.75, roughness: 0.3 }), gx0 - 0.1, gy - 1.6, gzc - 0.4);  // chapa traseira
  const strip = new THREE.MeshBasicMaterial({ color: 0xe9eef0 });
  disposables.push(strip);
  box(gpu, 17, 0.35, 0.05, strip, gxc + 2, gy - 2.4, gzc + gw / 2 + 0.03);                     // filete de luz na lateral
  box(gpu, 2.4, 1.2, 0.9, M(0x121519), gxc + 6, gy - 1.1, gzc + gw / 2 + 0.45);                 // conector de energia (na borda que dá para o vidro)
  const gFrame = M(0x1c2127), gBlade = M(0x353c44);
  for (const fx of [-8.4, 0, 8.4]) fan(gpu, 8.2, gFrame, gBlade, gxc + fx, gy - 4.15, gzc, 'y', 'gpu');

  // ---------------------------------------------------------------- fonte (embaixo, atrás)
  const psu = piece('fonte');
  const px = -L / 2 + 0.6 + 7.5, py = 0.8 + 4.3, pz = zWall + 0.8 + 7;
  box(psu, 15, 8.6, 14, M(0x1d2126, { metalness: 0.35, roughness: 0.5 }), px, py, pz);
  box(psu, 9, 3.6, 0.05, M(0x3a424c), px, py + 0.4, pz + 7.03);                                 // etiqueta lateral
  box(psu, 0.1, 6, 11, M(0x111417), px + 7.55, py, pz);                                        // painel dos cabos modulares
  for (let i = 0; i < 4; i++) box(psu, 0.25, 1.1, 2, M(0x2b3138), px + 7.65, py + 1.6 - i * 1.6 + 0.8, pz - 2 + (i % 2) * 3);

  // ---------------------------------------------------------------- discos na gaiola
  const hd = piece('hd');
  const hx = 14.3, hz = -1.2;
  box(hd, 14.7, 2.1, 10.2, M(0x454c53, { metalness: 0.5, roughness: 0.5 }), hx, 2.2, hz);
  box(hd, 14.7, 0.5, 10.2, M(0xb7bfc5, { metalness: 0.75, roughness: 0.3 }), hx, 3.5, hz);       // tampa
  box(hd, 7, 0.03, 5.4, M(0xe6e9e7, { roughness: 0.9 }), hx + 2.5, 3.77, hz);                    // etiqueta
  const sata = piece('ssd-sata');
  box(sata, 10, 0.7, 7, M(0x2c3239, { metalness: 0.35 }), 15.6, 7.6, hz);
  box(sata, 10, 0.05, 1.1, M(0xe24b4a, { roughness: 0.6 }), 15.6, 7.98, hz + 2.3);               // faixa: a cor do armazenamento na planta

  // ---------------------------------------------------------------- ventoinhas do gabinete
  const fansG = piece('ventoinhas');
  const fFrame = M(0x1f252b), fBlade = M(0x323941);
  fan(fansG, 12, fFrame, fBlade, L / 2 - 1.8, 22.5, 0, 'x', 'case');
  fan(fansG, 12, fFrame, fBlade, L / 2 - 1.8, 35.2, 0, 'x', 'case');
  fan(fansG, 12, fFrame, fBlade, -L / 2 + 1.7, 37, 0.5, 'x', 'case');

  // ---------------------------------------------------------------- cabos da fonte
  const cablesG = piece('cabos');
  const sleeve = M(0x171b20, { roughness: 0.85 });
  const plug = M(0x0f1215, { roughness: 0.7 });
  const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
  const pFront = px + 7.6;
  const route = (kind: CableKind, r: number, pts: THREE.Vector3[]) => {
    const curve = new THREE.CatmullRomCurve3(pts, false, 'centripetal');
    cablesG.add(new THREE.Mesh(G(new THREE.TubeGeometry(curve, 64, r, 10, false)), sleeve));
    const end = pts[pts.length - 1];
    box(cablesG, r * 3, r * 3, r * 3, plug, end.x, end.y, end.z);
    cables.push({ curve, kind });
  };
  route('atx', 0.5, [V(pFront, 7.5, pz - 1), V(2, 9, -4.5), V(6.8, 14, -6.5), V(7.4, 24, -7.6), V(5.6, by(13.5), -8.4), V(bx(23.6) + 0.9, by(13.5), zb + 0.8)]);
  route('eps', 0.35, [V(pFront, 5.6, pz + 2), V(3, 10, 0.5), V(8.6, 22, -3), V(8.6, 40, -5), V(3, H - 1.2, -7), V(-12, H - 1.1, -8.2), V(bx(3), by(0.6) + 1, zb + 0.7)]);
  route('pcie', 0.4, [V(pFront, 4, pz + 4), V(-4, 10, 5), V(gxc + 6, gy - 9, gzc + gw / 2 + 3), V(gxc + 6, gy - 3, gzc + gw / 2 + 2), V(gxc + 6, gy - 1.1, gzc + gw / 2 + 1)]);
  route('sata', 0.25, [V(pFront, 2.4, pz), V(0, 2.2, 2), V(6, 2.6, 1.2), V(hx - 7.6, 2.4, hz)]);
  route('sata', 0.25, [V(pFront, 3, pz + 1), V(4, 4.5, 3), V(7.6, 7, 1), V(15.6 - 5.2, 7.6, hz)]);

  return {
    root, shell, glass, glassMat, pieces, fans, cables, coolerMats, led,
    dispose() { for (const d of disposables) d.dispose(); },
  };
}
