/* three/gpu.ts — a placa de vídeo deitada, componentes para cima. 1 unidade = 1 cm.
   O número de chips de VRAM vem da ficha técnica (barramento ÷ bits por chip); o conector PCIe
   tem sempre o tamanho de um ×16, mas só recebe cobre até onde a placa usa (×4, ×8 ou ×16);
   o conector de energia depende do consumo máximo. As ventoinhas giram conforme os watts. */
import * as THREE from 'three';
import { maker, type Built } from './common';
import { deriveGpu, type GpuConfig } from '../../sim/gpu';
import { gpuMaxWatts } from '../../sim/power';

const L = 26, W = 11, T = 0.16;
/** comprimento dos contatos ligados, cm, por número de lanes */
const COPPER: Record<number, number> = { 4: 3.9, 8: 5.6, 16: 8.9 };

export function buildGpu(c: GpuConfig, watts: () => number): Built {
  const { root, parts, add, geo, mat, dispose } = maker();
  const d = deriveGpu(c);
  const top = T / 2;
  const box = (w: number, h: number, dd: number, color: number, x: number, y: number, z: number, id: string, extra: Partial<THREE.MeshStandardMaterialParameters> = {}) => {
    const m = new THREE.Mesh(geo(new THREE.BoxGeometry(w, h, dd)), mat(new THREE.MeshStandardMaterial({ color, roughness: 0.5, metalness: 0.2, ...extra })));
    m.position.set(x, y, z);
    return add(id, m) as THREE.Mesh;
  };

  // placa de circuito
  // a PCB é o fundo: não está na lista de partes, então não responde ao mouse
  const pcb = box(L, T, W, 0x18221d, 0, 0, 0, 'pcb');
  parts.delete('pcb'); pcb.userData.part = undefined;
  // conector de borda: a aba tem sempre o tamanho de ×16
  const xa = -L / 2 + 6.5, tabLen = 8.9;
  box(tabLen, T, 0.9, 0x18221d, xa + tabLen / 2, 0, W / 2 + 0.45, 'edge');
  const fingerGeo = geo(new THREE.BoxGeometry(0.065, 0.02, 0.68));
  const goldMat = mat(new THREE.MeshStandardMaterial({ color: 0xd8a62a, roughness: 0.25, metalness: 0.95 }));
  const copper = COPPER[c.pcieLanes] ?? 8.9;
  const xs: number[] = [];
  for (let i = 0; i < 82; i++) {
    const x = 0.08 + i * (tabLen - 0.16) / 81;
    if (Math.abs(x - 1.15) < 0.12) continue; // entalhe entre energia e dados
    if (x <= copper) xs.push(xa + x);
  }
  for (const side of [1, -1]) {
    const inst = new THREE.InstancedMesh(fingerGeo, goldMat, xs.length);
    const m4 = new THREE.Matrix4();
    xs.forEach((x, i) => { m4.makeTranslation(x, side * (top + 0.01), W / 2 + 0.5); inst.setMatrixAt(i, m4); });
    add('edge', inst);
  }
  box(0.22, T + 0.02, 0.8, 0xe8ecf1, xa + 1.15, 0, W / 2 + 0.5, 'edge', { roughness: 0.9 });

  // a GPU: substrato, die e a grade de SMs
  const dx = -2, dz = -0.4;
  box(4.6, 0.12, 4.6, 0x15452f, dx, top + 0.06, dz, 'die');
  box(2.9, 0.06, 2.3, 0x1b2430, dx, top + 0.15, dz, 'die', { roughness: 0.3, metalness: 0.45 });
  const sms = d.sms;
  const cols = Math.max(1, Math.round(Math.sqrt(sms * 2.7 / 2.1))), rows = Math.ceil(sms / cols);
  const cw = 2.7 / cols, ch = 2.1 / rows;
  const smGeo = geo(new THREE.PlaneGeometry(cw * 0.78, ch * 0.78));
  const smMat = mat(new THREE.MeshStandardMaterial({ color: 0x1d9e75, roughness: 0.4, metalness: 0.3, emissive: new THREE.Color(0x1d9e75), emissiveIntensity: 0 }));
  const smInst = new THREE.InstancedMesh(smGeo, smMat, sms);
  const q = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), -Math.PI / 2);
  const m4 = new THREE.Matrix4(), one = new THREE.Vector3(1, 1, 1);
  for (let i = 0; i < sms; i++) {
    const x = dx - 1.35 + cw * (i % cols + 0.5), z = dz - 1.05 + ch * (Math.floor(i / cols) + 0.5);
    m4.compose(new THREE.Vector3(x, top + 0.185, z), q, one); smInst.setMatrixAt(i, m4);
  }
  add('die', smInst);

  // chips de VRAM num U em volta da GPU (o lado direito é do VRM)
  const n = d.chips;
  const hx = 3.6, hz = 3.15;
  const path = [new THREE.Vector2(dx + hx, dz - hz), new THREE.Vector2(dx - hx, dz - hz), new THREE.Vector2(dx - hx, dz + hz), new THREE.Vector2(dx + hx, dz + hz)];
  const segs = [path[0].distanceTo(path[1]), path[1].distanceTo(path[2]), path[2].distanceTo(path[3])];
  const total = segs[0] + segs[1] + segs[2];
  const small = n > 12;
  const chipW = small ? 0.85 : 1.35, chipD = small ? 0.75 : 1.15;
  const chipGeo = geo(new THREE.BoxGeometry(chipW, 0.1, chipD));
  const chipMat = mat(new THREE.MeshStandardMaterial({ color: 0x15171c, roughness: 0.45, metalness: 0.2 }));
  const traceMat = mat(new THREE.LineBasicMaterial({ color: 0xd9a066, transparent: true, opacity: 0.85 }));
  const paths: THREE.CatmullRomCurve3[] = [];
  const zT = top + 0.004;
  for (let k = 0; k < n; k++) {
    let s = (k + 0.5) / n * total, i = 0;
    while (i < 2 && s > segs[i]) { s -= segs[i]; i++; }
    const p = path[i].clone().lerp(path[i + 1], s / segs[i]);
    const chip = new THREE.Mesh(chipGeo, chipMat);
    chip.position.set(p.x, top + 0.05, p.y);
    if (i === 1) chip.rotation.y = Math.PI / 2;
    add('vram', chip);
    // trilhas: quatro linhas representando o feixe de 32 (ou 16) fios
    const from = new THREE.Vector3(dx + Math.sign(p.x - dx) * Math.min(1.45, Math.abs(p.x - dx)), zT, dz + Math.sign(p.y - dz) * Math.min(1.15, Math.abs(p.y - dz)));
    const to = new THREE.Vector3(p.x, zT, p.y);
    const dir = to.clone().sub(from), perp = new THREE.Vector3(-dir.z, 0, dir.x).normalize();
    for (let w = -1.5; w <= 1.5; w++) {
      const off = perp.clone().multiplyScalar(w * 0.09);
      const mid = from.clone().lerp(to, 0.5).add(off).add(perp.clone().multiplyScalar(0.12 * Math.sin(k + w)));
      const curve = new THREE.CatmullRomCurve3([from.clone().add(off), mid, to.clone().add(off)], false, 'catmullrom', 0.3);
      add('membus', new THREE.Line(geo(new THREE.BufferGeometry().setFromPoints(curve.getPoints(16))), traceMat));
      if (w === -0.5) paths.push(curve);
    }
  }

  // trilhas do PCIe: dos contatos até a GPU
  const pcieMat = mat(new THREE.LineBasicMaterial({ color: 0x8090d8, transparent: true, opacity: 0.8 }));
  const laneN = Math.min(8, c.pcieLanes);
  for (let k = 0; k < laneN; k++) {
    const x0 = xa + 1.4 + (copper - 1.5) * (k + 0.5) / laneN;
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(x0, zT, W / 2), new THREE.Vector3(x0, zT, W / 2 - 1.2),
      new THREE.Vector3(dx - 1 + k * 0.28, zT, dz + 2.6), new THREE.Vector3(dx - 1 + k * 0.28, zT, dz + 1.2)], false, 'catmullrom', 0.2);
    add('edge', new THREE.Line(geo(new THREE.BufferGeometry().setFromPoints(curve.getPoints(20))), pcieMat));
    paths.push(curve);
  }

  // VRM: indutores e MOSFETs à direita da GPU
  const phases = Math.max(4, Math.min(14, Math.round(gpuMaxWatts(c) / 30)));
  for (let k = 0; k < phases; k++) {
    const col = k % Math.ceil(phases / 2), row = k < Math.ceil(phases / 2) ? 0 : 1;
    const x = dx + 4.9 + col * 1.05, z = row === 0 ? -1.8 : 1.2;
    box(0.82, 0.62, 0.82, 0x6b737c, x, top + 0.31, z, 'vrm', { metalness: 0.6, roughness: 0.35 });
    box(0.5, 0.08, 0.4, 0x23262e, x, top + 0.04, z + (row === 0 ? 0.75 : -0.75), 'vrm');
  }

  // conector de energia, na borda de cima
  const maxW = gpuMaxWatts(c);
  if (maxW > 375) box(1.9, 0.75, 0.9, 0x1a1a1a, 8.6, top + 0.38, -W / 2 + 0.6, 'power');
  else if (maxW > 75) for (let k = 0; k < (maxW > 225 ? 2 : 1); k++) box(1.9, 0.85, 0.95, 0x1a1a1a, 7.4 + k * 2.2, top + 0.43, -W / 2 + 0.6, 'power');

  // saídas de vídeo: a chapa na ponta
  box(0.1, 2.4, W + 0.6, 0xb9c2cc, -L / 2 - 0.05, top + 1.1, 0, 'outputs', { metalness: 0.9, roughness: 0.3 });
  for (let k = 0; k < 4; k++) box(0.35, 0.55, k === 0 ? 1.5 : 1.25, 0x2a2f36, -L / 2 - 0.25, top + 0.7, -3.6 + k * 2.3, 'outputs');

  // cooler: carcaça translúcida e ventoinhas
  const shroud = box(L - 1.2, 2.5, W - 0.4, 0xb9c2cc, 0.4, top + 1.6, -0.15, 'cooler', { transparent: true, opacity: 0.16, depthWrite: false, metalness: 0.6, roughness: 0.3 });
  shroud.renderOrder = 2;
  const fans: THREE.Group[] = [];
  const bladeGeo = geo(new THREE.BoxGeometry(3.6, 0.05, 0.9));
  const bladeMat = mat(new THREE.MeshStandardMaterial({ color: 0x3b434c, roughness: 0.6, transparent: true, opacity: 0.55, depthWrite: false }));
  const hubGeo = geo(new THREE.CylinderGeometry(0.9, 0.9, 0.3, 24));
  const ringGeo = geo(new THREE.TorusGeometry(4.15, 0.12, 8, 48));
  const hubMat = mat(new THREE.MeshStandardMaterial({ color: 0x2a2f36, roughness: 0.5 })); // próprio: o brilho do cooler não pode acender os chips
  for (const fx of L > 22 ? [-6.2, 6.4] : [0]) {
    const g = new THREE.Group();
    g.position.set(fx, top + 2.9, -0.15);
    for (let b = 0; b < 9; b++) {
      const blade = new THREE.Mesh(bladeGeo, bladeMat);
      blade.position.set(Math.cos(b * 0.698) * 2.3, 0, Math.sin(b * 0.698) * 2.3);
      blade.rotation.y = -b * 0.698; blade.rotation.x = 0.35;
      blade.userData.part = 'cooler'; g.add(blade);
    }
    const hub = new THREE.Mesh(hubGeo, hubMat); hub.userData.part = 'cooler'; g.add(hub);
    add('cooler', g);
    const ring = new THREE.Mesh(ringGeo, mat(new THREE.MeshStandardMaterial({ color: 0x2a2f36, roughness: 0.5, transparent: true, opacity: 0.7 })));
    ring.rotation.x = -Math.PI / 2; ring.position.set(fx, top + 2.9, -0.15);
    add('cooler', ring);
    fans.push(g);
  }
  // os filhos das ventoinhas também precisam ser destacados com a parte
  const coolerList = parts.get('cooler') ?? [];
  for (const g of fans) g.children.forEach(ch => coolerList.push(ch));

  return {
    root, parts, paths, width: L + 1, height: 3.4, dispose,
    update(dt: number) {
      const speed = 1.5 + watts() / 45; // rad/s
      for (const g of fans) g.rotation.y += dt * speed;
    },
  };
}
