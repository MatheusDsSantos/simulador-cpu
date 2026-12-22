/* three/storage.ts — o disco em uso na simulação, aberto. 1 unidade = 1 cm.
   HD de 3,5": pratos girando, braço que salta para outra trilha a cada busca do motor, atuador,
   motor do eixo, placa controladora e conectores SATA. SSD SATA de 2,5": carcaça translúcida,
   controladora, flash, DRAM, conector. NVMe M.2 2280: controladora, flash, DRAM, contatos e chave M. */
import * as THREE from 'three';
import { maker, type Built } from './common';
import type { Simulator } from '../../sim/engine';

type Mk = ReturnType<typeof maker>;
function boxer({ add, geo, mat }: Mk) {
  return (w: number, h: number, d: number, color: number, x: number, y: number, z: number, id: string, extra: Partial<THREE.MeshStandardMaterialParameters> = {}) => {
    const m = new THREE.Mesh(geo(new THREE.BoxGeometry(w, h, d)), mat(new THREE.MeshStandardMaterial({ color, roughness: 0.5, metalness: 0.2, ...extra })));
    m.position.set(x, y, z);
    return add(id, m) as THREE.Mesh;
  };
}
const line = (mk: Mk, id: string, pts: THREE.Vector3[], color: number, paths: THREE.CatmullRomCurve3[]) => {
  const curve = new THREE.CatmullRomCurve3(pts, false, 'catmullrom', 0.2);
  mk.add(id, new THREE.Line(mk.geo(new THREE.BufferGeometry().setFromPoints(curve.getPoints(24))), mk.mat(new THREE.LineBasicMaterial({ color, transparent: true, opacity: 0.85 }))));
  paths.push(curve);
};

// ---------------------------------------------------------------- HD 3,5"
export function buildHdd(sim: Simulator): Built {
  const mk = maker(), box = boxer(mk);
  const L = 14.7, W = 10.2, H = 2.6;
  const paths: THREE.CatmullRomCurve3[] = [];
  // carcaça: base de alumínio e tampa translúcida
  const base = box(L, 0.35, W, 0x8d969e, 0, -H / 2 + 0.18, 0, 'case', { metalness: 0.7, roughness: 0.45 });
  mk.parts.delete('case'); base.userData.part = undefined;
  for (const [w, d, x, z] of [[L, 0.3, 0, W / 2 - 0.15], [L, 0.3, 0, -W / 2 + 0.15], [0.3, W, L / 2 - 0.15, 0], [0.3, W, -L / 2 + 0.15, 0]] as const) {
    const wall = box(w, H - 0.4, d, 0x8d969e, x, 0, z, 'case', { metalness: 0.7, roughness: 0.45 });
    wall.userData.part = undefined;
  }
  mk.parts.delete('case');
  const lid = box(L, 0.08, W, 0xc9d2d8, 0, H / 2 - 0.2, 0, 'lid', { transparent: true, opacity: 0.14, depthWrite: false, metalness: 0.8 });
  lid.userData.part = undefined; mk.parts.delete('lid');

  // pratos e eixo
  const cx = -L / 2 + 5.5, cz = 0;
  const platters = new THREE.Group(); platters.position.set(cx, 0, cz);
  const plGeo = mk.geo(new THREE.CylinderGeometry(4.75, 4.75, 0.12, 72));
  const plMat = mk.mat(new THREE.MeshStandardMaterial({ color: 0xc9d2d8, metalness: 0.95, roughness: 0.18 }));
  const markGeo = mk.geo(new THREE.BoxGeometry(3.6, 0.01, 0.08));
  const markMat = mk.mat(new THREE.MeshStandardMaterial({ color: 0x7d8893, roughness: 0.5 }));
  const platterYs = [-0.45, 0.35];
  for (const y of platterYs) {
    const p = new THREE.Mesh(plGeo, plMat); p.position.y = y; p.userData.part = 'platters'; platters.add(p);
    const mark = new THREE.Mesh(markGeo, markMat); mark.position.set(2.7, y + 0.065, 0); mark.userData.part = 'platters'; platters.add(mark);
  }
  mk.add('platters', platters);
  const pl = mk.parts.get('platters')!; platters.children.forEach(c => pl.push(c));
  const spindle = new THREE.Mesh(mk.geo(new THREE.CylinderGeometry(1.3, 1.3, 1.4, 36)), mk.mat(new THREE.MeshStandardMaterial({ color: 0x55626d, metalness: 0.8, roughness: 0.3 })));
  spindle.position.set(cx, 0, cz); mk.add('spindle', spindle);

  // braço, cabeça e atuador
  const px = L / 2 - 2.3, pz = W / 2 - 2.1;
  const arm = new THREE.Group(); arm.position.set(px, 0, pz);
  const armGeo = mk.geo(new THREE.BoxGeometry(6.4, 0.06, 0.55));
  const armMat = mk.mat(new THREE.MeshStandardMaterial({ color: 0xb4bcc3, metalness: 0.85, roughness: 0.3 }));
  const headGeo = mk.geo(new THREE.BoxGeometry(0.3, 0.08, 0.22));
  const headMat = mk.mat(new THREE.MeshStandardMaterial({ color: 0xe24b4a, roughness: 0.4 }));
  for (const y of platterYs) for (const s of [1, -1]) {
    const a = new THREE.Mesh(armGeo, armMat); a.position.set(-3.2, y + s * 0.12, 0); a.userData.part = 'arm'; arm.add(a);
    const h = new THREE.Mesh(headGeo, headMat); h.position.set(-6.3, y + s * 0.09, 0); h.userData.part = 'arm'; arm.add(h);
  }
  const pivot = new THREE.Mesh(mk.geo(new THREE.CylinderGeometry(0.55, 0.55, 1.5, 24)), armMat); pivot.userData.part = 'arm'; arm.add(pivot);
  mk.add('arm', arm);
  const al = mk.parts.get('arm')!; arm.children.forEach(c => al.push(c));
  // atuador: bobina atrás do eixo, entre ímãs
  const coil = box(1.5, 0.3, 1.7, 0xc8651b, px + 1.3, 0, pz - 0.2, 'actuator', { metalness: 0.5 });
  box(2.2, 0.35, 2.4, 0x2a2f36, px + 1.3, -0.5, pz - 0.2, 'actuator', { metalness: 0.6 });
  box(2.2, 0.35, 2.4, 0x2a2f36, px + 1.3, 0.55, pz - 0.2, 'actuator', { metalness: 0.6, transparent: true, opacity: 0.55 });
  void coil;

  // placa controladora por baixo e conectores na traseira
  box(L - 1.2, 0.12, W - 1.6, 0x17543a, 0, -H / 2 - 0.08, 0, 'board');
  box(1.4, 0.1, 1.4, 0x15171c, 2.5, -H / 2 - 0.17, -1.5, 'board');
  box(1.0, 0.1, 1.2, 0x15171c, 4.6, -H / 2 - 0.17, -1.5, 'board');
  box(1.1, 0.1, 0.9, 0x23262e, -1.5, -H / 2 - 0.17, 2.2, 'board');
  box(0.5, 0.55, 1.3, 0x1a1a1a, L / 2 + 0.25, -H / 2 + 0.25, -2.6, 'sata');
  box(0.5, 0.55, 2.3, 0x1a1a1a, L / 2 + 0.25, -H / 2 + 0.25, -0.5, 'sata');

  // caminhos: conector → controladora → atuador → cabeça
  line(mk, 'board', [new THREE.Vector3(L / 2, -H / 2 - 0.03, -2.6), new THREE.Vector3(3.2, -H / 2 - 0.03, -1.6), new THREE.Vector3(px + 0.6, -H / 2 - 0.03, pz - 0.5)], 0xd9a066, paths);
  line(mk, 'arm', [new THREE.Vector3(px + 0.6, 0.2, pz - 0.2), new THREE.Vector3(px - 3, 0.2, pz - 1.2), new THREE.Vector3(cx + 2.5, 0.2, cz + 0.5)], 0xe08080, paths);

  // o braço vai para uma trilha nova a cada busca do motor
  let lastSeek = sim.lastSeekAt, target = -0.55, angle = -0.55, spin = 0;
  return {
    root: mk.root, parts: mk.parts, paths, width: L, height: H, dispose: mk.dispose,
    update(dt: number) {
      spin += dt * 9; platters.rotation.y = -spin; // 7.200 rpm em câmera lenta
      if (sim.lastSeekAt !== lastSeek) { lastSeek = sim.lastSeekAt; target = -0.25 - Math.random() * 0.6; }
      angle += (target - angle) * Math.min(1, dt * 14);
      arm.rotation.y = angle;
    },
  };
}

// ---------------------------------------------------------------- SSD SATA 2,5"
export function buildSataSsd(): Built {
  const mk = maker(), box = boxer(mk);
  const L = 10, W = 7, H = 0.7;
  const paths: THREE.CatmullRomCurve3[] = [];
  const shell = box(L, H, W, 0xb9c2cc, 0, 0, 0, 'case', { transparent: true, opacity: 0.18, depthWrite: false, metalness: 0.7, roughness: 0.3 });
  shell.renderOrder = 2;
  box(6.2, 0.1, 5.4, 0x17543a, 1.4, -0.15, 0, 'pcb_');
  mk.parts.delete('pcb_');
  box(1.5, 0.12, 1.5, 0x23262e, 0.4, -0.04, 0, 'controller', { metalness: 0.35 });
  box(0.9, 0.1, 1.2, 0x15171c, 0.4, -0.04, 1.8, 'dram');
  for (const [x, z] of [[2.6, -1.4], [2.6, 1.4]] as const) box(1.6, 0.12, 1.9, 0x15171c, x, -0.04, z, 'nand');
  box(0.6, 0.45, 1.3, 0x1a1a1a, L / 2 + 0.2, -0.05, -1.9, 'sata');
  box(0.6, 0.45, 2.3, 0x1a1a1a, L / 2 + 0.2, -0.05, 0.4, 'sata');
  const y = 0.03;
  line(mk, 'controller', [new THREE.Vector3(L / 2, y, -1.9), new THREE.Vector3(3, y, -0.6), new THREE.Vector3(0.4, y, 0)], 0xd9a066, paths);
  for (const z of [-1.4, 1.4]) line(mk, 'nand', [new THREE.Vector3(0.4, y, 0), new THREE.Vector3(1.6, y, z * 0.6), new THREE.Vector3(2.6, y, z)], 0x8fd4b8, paths);
  line(mk, 'dram', [new THREE.Vector3(0.4, y, 0), new THREE.Vector3(0.4, y, 1.8)], 0xf2c27a, paths);
  return { root: mk.root, parts: mk.parts, paths, width: L, height: H, dispose: mk.dispose };
}

// ---------------------------------------------------------------- NVMe M.2 2280
export function buildNvme(): Built {
  const mk = maker(), box = boxer(mk);
  const L = 8, W = 2.2, T = 0.08;
  const paths: THREE.CatmullRomCurve3[] = [];
  box(L, T, W, 0x1b1f24, 0, 0, 0, 'pcb');
  // contatos dourados com a chave M
  const goldGeo = mk.geo(new THREE.BoxGeometry(0.42, 0.02, 0.026));
  const goldMat = mk.mat(new THREE.MeshStandardMaterial({ color: 0xd8a62a, roughness: 0.25, metalness: 0.95 }));
  const zs: number[] = [];
  for (let i = 0; i < 37; i++) { const z = -W / 2 + 0.12 + i * (W - 0.24) / 36; if (Math.abs(z - (W / 2 - 0.62)) < 0.09) continue; zs.push(z); }
  for (const side of [1, -1]) {
    const inst = new THREE.InstancedMesh(goldGeo, goldMat, zs.length);
    const m4 = new THREE.Matrix4();
    zs.forEach((z, i) => { m4.makeTranslation(-L / 2 + 0.25, side * (T / 2 + 0.01), z); inst.setMatrixAt(i, m4); });
    mk.add('key', inst);
  }
  box(0.5, T + 0.02, 0.12, 0xe8ecf1, -L / 2 + 0.25, 0, W / 2 - 0.62, 'key', { roughness: 0.9 });
  // meia-lua do parafuso na outra ponta
  const screw = new THREE.Mesh(mk.geo(new THREE.CylinderGeometry(0.28, 0.28, T + 0.02, 20, 1, false, 0, Math.PI)), mk.mat(new THREE.MeshStandardMaterial({ color: 0xd8a62a, metalness: 0.9, roughness: 0.3 })));
  screw.position.set(L / 2 - 0.05, 0, 0); screw.rotation.y = Math.PI / 2; mk.add('pcb', screw);
  box(1.45, 0.1, 1.45, 0x2a2f36, -2.2, T / 2 + 0.05, 0, 'controller', { metalness: 0.4 });
  box(0.8, 0.09, 1.1, 0x15171c, -0.6, T / 2 + 0.045, 0, 'dram');
  for (const x of [1.0, 2.9]) box(1.7, 0.11, 1.6, 0x15171c, x, T / 2 + 0.055, 0, 'nand');
  const y = T / 2 + 0.004;
  for (const z of [-0.5, 0.3]) line(mk, 'key', [new THREE.Vector3(-L / 2 + 0.5, y, z), new THREE.Vector3(-3.3, y, z * 0.5), new THREE.Vector3(-2.2, y, 0)], 0x8090d8, paths);
  for (const x of [1.0, 2.9]) line(mk, 'nand', [new THREE.Vector3(-2.2, y, 0), new THREE.Vector3((x - 2.2) / 2, y, 0.75), new THREE.Vector3(x, y, 0)], 0x8fd4b8, paths);
  line(mk, 'dram', [new THREE.Vector3(-2.2, y, 0), new THREE.Vector3(-0.6, y, 0)], 0xf2c27a, paths);
  return { root: mk.root, parts: mk.parts, paths, width: L, height: 0.4, dispose: mk.dispose };
}
