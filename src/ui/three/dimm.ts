/* three/dimm.ts — um pente de memória DIMM (DDR5), 1 unidade = 1 cm. */
import * as THREE from 'three';
import { maker, type Built } from './common';

// ---------------------------------------------------------------- pente DIMM
// 1 unidade = 1 cm
const LEN = 13.3, HGT = 3.1, THK = 0.13;

export function buildDimm(): Built {
  const { root, parts, add, geo, mat, dispose } = maker();

  // placa (PCB)
  const pcbMat = mat(new THREE.MeshStandardMaterial({ color: 0x14532d, roughness: 0.55, metalness: 0.05 }));
  add('pcb', new THREE.Mesh(geo(new THREE.BoxGeometry(LEN, HGT, THK)), pcbMat));
  const gridMat = mat(new THREE.LineBasicMaterial({ color: 0x1e6b3a, transparent: true, opacity: 0.5 }));
  for (let i = 0; i < 6; i++) {
    const y = -HGT / 2 + 0.5 + i * 0.42;
    const g = geo(new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(-LEN / 2 + 0.3, y, THK / 2 + 0.002), new THREE.Vector3(LEN / 2 - 0.3, y, THK / 2 + 0.002)]));
    add('pcb', new THREE.Line(g, gridMat));
  }

  // contatos dourados, com o entalhe fora do centro
  const goldMat = mat(new THREE.MeshStandardMaterial({ color: 0xd8a62a, roughness: 0.25, metalness: 0.95 }));
  const contactGeo = geo(new THREE.BoxGeometry(0.11, 0.5, 0.02));
  const NOTCH_X = -1.6;
  const contactXs: number[] = [];
  for (let i = 0; i < 84; i++) {
    const x = -LEN / 2 + 0.35 + i * 0.152;
    if (Math.abs(x - NOTCH_X) < 0.2) continue;
    contactXs.push(x);
  }
  for (const side of [1, -1]) {
    const inst = new THREE.InstancedMesh(contactGeo, goldMat, contactXs.length);
    const m = new THREE.Matrix4();
    contactXs.forEach((x, i) => { m.makeTranslation(x, -HGT / 2 + 0.28, side * (THK / 2 + 0.01)); inst.setMatrixAt(i, m); });
    add('contacts', inst);
  }
  const notch = new THREE.Mesh(geo(new THREE.BoxGeometry(0.34, 0.5, THK + 0.02)), mat(new THREE.MeshStandardMaterial({ color: 0xe8ecf1, roughness: 0.9 })));
  notch.position.set(NOTCH_X, -HGT / 2 + 0.2, 0);
  add('contacts', notch);

  // chips de DRAM (8 de cada lado)
  const chipMat = mat(new THREE.MeshStandardMaterial({ color: 0x15171c, roughness: 0.45, metalness: 0.2 }));
  const chipGeo = geo(new THREE.BoxGeometry(1.15, 0.95, 0.1));
  const markMat = mat(new THREE.MeshStandardMaterial({ color: 0x3a3f4b, roughness: 0.6 }));
  const markGeo = geo(new THREE.PlaneGeometry(0.7, 0.08));
  const chipXs: number[] = [];
  for (let i = 0; i < 8; i++) chipXs.push(-LEN / 2 + 1.05 + i * 1.5);
  for (const side of [1, -1]) for (const x of chipXs) {
    const chip = new THREE.Mesh(chipGeo, chipMat);
    chip.position.set(x, 0.62, side * (THK / 2 + 0.05));
    add('chips', chip);
    const mark = new THREE.Mesh(markGeo, markMat);
    mark.position.set(x, 0.92, side * (THK / 2 + 0.101));
    if (side < 0) mark.rotation.y = Math.PI;
    add('chips', mark);
  }

  // SPD, PMIC e capacitores
  const spd = new THREE.Mesh(geo(new THREE.BoxGeometry(0.42, 0.3, 0.08)), chipMat);
  spd.position.set(LEN / 2 - 0.9, -0.62, THK / 2 + 0.04);
  add('spd', spd);
  const pmic = new THREE.Mesh(geo(new THREE.BoxGeometry(0.62, 0.62, 0.1)), mat(new THREE.MeshStandardMaterial({ color: 0x23262e, roughness: 0.4, metalness: 0.3 })));
  pmic.position.set(0.3, -0.62, THK / 2 + 0.05);
  add('pmic', pmic);
  const capGeo = geo(new THREE.BoxGeometry(0.16, 0.08, 0.06));
  const capMat = mat(new THREE.MeshStandardMaterial({ color: 0xb8a37a, roughness: 0.5, metalness: 0.4 }));
  const caps: THREE.Vector3[] = [];
  for (let i = 0; i < 10; i++) caps.push(new THREE.Vector3(0.3 + (i % 5 - 2) * 0.28, -0.62 + (i < 5 ? 0.5 : -0.5), THK / 2 + 0.03));
  for (const x of chipXs) for (let k = 0; k < 3; k++) caps.push(new THREE.Vector3(x - 0.35 + k * 0.35, -0.05, THK / 2 + 0.03));
  const capInst = new THREE.InstancedMesh(capGeo, capMat, caps.length);
  const mm = new THREE.Matrix4();
  caps.forEach((p, i) => { mm.makeTranslation(p.x, p.y, p.z); capInst.setMatrixAt(i, mm); });
  add('pmic', capInst);

  // trilhas, com serpentinas para igualar comprimentos
  const traceMat = mat(new THREE.LineBasicMaterial({ color: 0xd9a066, transparent: true, opacity: 0.9 }));
  const paths: THREE.CatmullRomCurve3[] = [];
  const z = THK / 2 + 0.004;
  const nearestContact = (x: number) => contactXs.reduce((b, c) => Math.abs(c - x) < Math.abs(b - x) ? c : b, contactXs[0]);
  chipXs.forEach((cx, ci) => {
    for (let k = 0; k < 4; k++) {
      const toX = cx - 0.45 + k * 0.3;
      const startX = nearestContact(toX);
      const pts: THREE.Vector3[] = [new THREE.Vector3(startX, -HGT / 2 + 0.55, z)];
      let y = -HGT / 2 + 0.75;
      const wiggles = k % 2 === 1 ? 4 : (ci % 3 === 0 ? 2 : 0);
      for (let w = 0; w < wiggles; w++) {
        pts.push(new THREE.Vector3(startX + 0.06, y, z)); y += 0.07;
        pts.push(new THREE.Vector3(startX - 0.06, y, z)); y += 0.07;
      }
      pts.push(new THREE.Vector3(startX, y + 0.05, z));
      pts.push(new THREE.Vector3(toX, -0.01, z));
      pts.push(new THREE.Vector3(toX, 0.14, z));
      const curve = new THREE.CatmullRomCurve3(pts, false, 'catmullrom', 0);
      paths.push(curve);
      add('traces', new THREE.Line(geo(new THREE.BufferGeometry().setFromPoints(curve.getPoints(24))), traceMat));
    }
  });
  for (const [sx, sy] of [[LEN / 2 - 0.9, -0.62], [0.3, -0.62]] as const) {
    for (let k = -1; k <= 1; k += 2) {
      const toX = sx + k * 0.15;
      const curve = new THREE.CatmullRomCurve3([new THREE.Vector3(nearestContact(toX), -HGT / 2 + 0.55, z), new THREE.Vector3(toX, sy - 0.35, z)], false, 'catmullrom', 0);
      paths.push(curve);
      add('traces', new THREE.Line(geo(new THREE.BufferGeometry().setFromPoints(curve.getPoints(4))), traceMat));
    }
  }

  return { root, parts, paths, width: LEN, height: HGT, dispose };
}
