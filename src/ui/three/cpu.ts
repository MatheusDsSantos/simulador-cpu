/* three/cpu.ts — o processador aberto: substrato, die com núcleos, L3 e o anel, tampa translúcida. */
import * as THREE from 'three';
import { maker, type Built } from './common';

// ------------------------------------------------------------- processador
// 1 unidade = 1 cm. O pacote tem ~4,5 cm; o die, ~2,4 cm.
const PKG = 4.5, PKG_T = 0.12, DIE_W = 2.4, DIE_H = 1.9, DIE_T = 0.05;

export function buildCpu(cores: number): Built {
  const { root, parts, add, geo, mat, dispose } = maker();
  const n = Math.max(2, Math.min(8, cores));

  // substrato (o pacote) + capacitores ao redor do die
  const subMat = mat(new THREE.MeshStandardMaterial({ color: 0x15452f, roughness: 0.6, metalness: 0.05 }));
  add('substrate', new THREE.Mesh(geo(new THREE.BoxGeometry(PKG, PKG_T, PKG)), subMat));
  const capGeo = geo(new THREE.BoxGeometry(0.1, 0.05, 0.16));
  const capMat = mat(new THREE.MeshStandardMaterial({ color: 0xb8a37a, roughness: 0.5, metalness: 0.4 }));
  const caps: Array<[number, number]> = [];
  for (const sx of [-1, 1]) for (let i = 0; i < 12; i++) {
    caps.push([sx * (DIE_W / 2 + 0.35 + (i % 2) * 0.22), -1.0 + Math.floor(i / 2) * 0.4]);
  }
  const capInst = new THREE.InstancedMesh(capGeo, capMat, caps.length);
  const m4 = new THREE.Matrix4();
  caps.forEach(([x, zz], i) => { m4.makeTranslation(x, PKG_T / 2 + 0.025, zz); capInst.setMatrixAt(i, m4); });
  add('substrate', capInst);

  // contatos LGA embaixo (o miolo é vazado, como nos pacotes reais)
  const padGeo = geo(new THREE.CylinderGeometry(0.045, 0.045, 0.02, 8));
  const padMat = mat(new THREE.MeshStandardMaterial({ color: 0xd8a62a, roughness: 0.3, metalness: 0.9 }));
  const G = 26, step = (PKG - 0.6) / (G - 1);
  const pads: Array<[number, number]> = [];
  for (let i = 0; i < G; i++) for (let j = 0; j < G; j++) {
    if (Math.abs(i - (G - 1) / 2) < 3.5 && Math.abs(j - (G - 1) / 2) < 3.5) continue;
    pads.push([-PKG / 2 + 0.3 + i * step, -PKG / 2 + 0.3 + j * step]);
  }
  const padInst = new THREE.InstancedMesh(padGeo, padMat, pads.length);
  pads.forEach(([x, zz], i) => { m4.makeTranslation(x, -PKG_T / 2 - 0.01, zz); padInst.setMatrixAt(i, m4); });
  add('pads', padInst);

  // die: uma lasca escura sobre o substrato
  const dieY = PKG_T / 2 + DIE_T / 2;
  const dieMat = mat(new THREE.MeshStandardMaterial({ color: 0x1b2430, roughness: 0.3, metalness: 0.45 }));
  (add('die', new THREE.Mesh(geo(new THREE.BoxGeometry(DIE_W, DIE_T, DIE_H)), dieMat)) as THREE.Mesh).position.y = dieY;

  // o layout do die, desenhado em cima: núcleos, L3 no meio, controlador nas bordas
  const top = dieY + DIE_T / 2 + 0.004;
  const plate = (w: number, h: number, color: number, x: number, z: number, id: string) => {
    const mesh = new THREE.Mesh(geo(new THREE.PlaneGeometry(w, h)), mat(new THREE.MeshStandardMaterial({
      color, roughness: 0.4, metalness: 0.3, emissive: new THREE.Color(color), emissiveIntensity: 0,
    })));
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.set(x, top, z);
    return add(id, mesh);
  };

  const half = Math.ceil(n / 2);
  const coreW = (DIE_W - 0.5) / half - 0.06;
  const coreH = 0.52;
  const colX = (i: number) => -DIE_W / 2 + 0.25 + coreW / 2 + i * (coreW + 0.06);
  const corePos: Array<[number, number]> = [];
  for (let i = 0; i < n; i++) {
    const col = i % half, row = i < half ? 0 : 1;
    const x = colX(col), z = row === 0 ? -0.46 : 0.46;
    corePos.push([x, z]);
    plate(coreW, coreH, 0x1d9e75, x, z, 'cores');
    // uma sub-região por núcleo (as caches privadas) dá textura sem virar ruído
    const sub = new THREE.Mesh(geo(new THREE.PlaneGeometry(coreW * 0.82, 0.1)), mat(new THREE.MeshStandardMaterial({ color: 0x0f7a58, roughness: 0.5 })));
    sub.rotation.x = -Math.PI / 2;
    sub.position.set(x, top + 0.002, z + (row === 0 ? coreH / 2 - 0.09 : -coreH / 2 + 0.09));
    add('cores', sub);
  }
  for (let i = 0; i < half; i++) plate(coreW, 0.3, 0x7f77dd, colX(i), 0, 'l3');
  for (const sx of [-1, 1]) plate(0.2, DIE_H - 0.3, 0xef9f27, sx * (DIE_W / 2 - 0.13), 0, 'imc');

  // o anel: caminho fechado passando pelos núcleos, onde correm os pulsos
  const ringY = top + 0.008, rx = DIE_W / 2 - 0.32, rz = 0.16;
  const ringPts: THREE.Vector3[] = [];
  for (let i = 0; i < half; i++) ringPts.push(new THREE.Vector3(colX(i), ringY, -rz));
  ringPts.push(new THREE.Vector3(rx, ringY, 0));
  for (let i = half - 1; i >= 0; i--) ringPts.push(new THREE.Vector3(colX(i), ringY, rz));
  ringPts.push(new THREE.Vector3(-rx, ringY, 0));
  const ring = new THREE.CatmullRomCurve3(ringPts, true, 'catmullrom', 0.4);
  add('l3', new THREE.Line(
    geo(new THREE.BufferGeometry().setFromPoints(ring.getPoints(140))),
    mat(new THREE.LineBasicMaterial({ color: 0xa5a0ea, transparent: true, opacity: 0.9 })),
  ));
  const paths: THREE.CatmullRomCurve3[] = [ring];
  for (const [x, z] of corePos) {
    paths.push(new THREE.CatmullRomCurve3([new THREE.Vector3(x, ringY, z > 0 ? rz : -rz), new THREE.Vector3(x, ringY, z)], false, 'catmullrom', 0));
  }
  for (const sx of [-1, 1]) {
    paths.push(new THREE.CatmullRomCurve3([new THREE.Vector3(sx * rx, ringY, 0), new THREE.Vector3(sx * (DIE_W / 2 - 0.13), ringY, 0)], false, 'catmullrom', 0));
  }

  // espalhador de calor: translúcido, para deixar ver o die embaixo
  const ihsMat = mat(new THREE.MeshStandardMaterial({
    color: 0xb9c2cc, roughness: 0.22, metalness: 0.95, transparent: true, opacity: 0.26, depthWrite: false,
  }));
  const ihs = new THREE.Mesh(geo(new THREE.BoxGeometry(PKG * 0.82, 0.2, PKG * 0.72)), ihsMat);
  ihs.position.y = PKG_T / 2 + 0.24;
  add('ihs', ihs);
  const skirtMat = mat(new THREE.MeshStandardMaterial({ color: 0x9aa5b1, roughness: 0.3, metalness: 0.9, transparent: true, opacity: 0.34, depthWrite: false }));
  for (const [w, d, x, z] of [[PKG * 0.82, 0.08, 0, PKG * 0.36], [PKG * 0.82, 0.08, 0, -PKG * 0.36], [0.08, PKG * 0.72, PKG * 0.41, 0], [0.08, PKG * 0.72, -PKG * 0.41, 0]] as const) {
    const s = new THREE.Mesh(geo(new THREE.BoxGeometry(w, 0.26, d)), skirtMat);
    s.position.set(x, PKG_T / 2 + 0.13, z);
    add('ihs', s);
  }

  return { root, parts, paths, width: PKG, height: PKG_T + 0.5, dispose };
}
