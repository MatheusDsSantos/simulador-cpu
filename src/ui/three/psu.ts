/* three/psu.ts — a fonte ATX aberta (caixa translúcida). 1 unidade = 1 cm.
   Os pulsos seguem o caminho da energia: tomada → filtro → ponte → PFC → capacitor →
   transformador → lado de 12 V → painel modular → cabos. A ventoinha gira conforme a carga. */
import * as THREE from 'three';
import { maker, type Built } from './common';

const L = 15, H = 8.6, D = 14;

export function buildPsu(carga: () => number): Built {
  const mk = maker();
  const { add, geo, mat } = mk;
  const paths: THREE.CatmullRomCurve3[] = [];
  const box = (w: number, h: number, d: number, color: number, x: number, y: number, z: number, id: string, extra: Partial<THREE.MeshStandardMaterialParameters> = {}) => {
    const m = new THREE.Mesh(geo(new THREE.BoxGeometry(w, h, d)), mat(new THREE.MeshStandardMaterial({ color, roughness: 0.5, metalness: 0.2, ...extra })));
    m.position.set(x, y, z);
    return add(id, m) as THREE.Mesh;
  };
  const cyl = (r: number, h: number, color: number, x: number, y: number, z: number, id: string, extra: Partial<THREE.MeshStandardMaterialParameters> = {}) => {
    const m = new THREE.Mesh(geo(new THREE.CylinderGeometry(r, r, h, 28)), mat(new THREE.MeshStandardMaterial({ color, roughness: 0.45, metalness: 0.3, ...extra })));
    m.position.set(x, y, z);
    return add(id, m) as THREE.Mesh;
  };
  const floor = -H / 2 + 0.35;

  // caixa translúcida com as arestas desenhadas
  const shell = new THREE.Mesh(geo(new THREE.BoxGeometry(L, H, D)), mat(new THREE.MeshStandardMaterial({ color: 0x2a2f36, transparent: true, opacity: 0.08, depthWrite: false })));
  shell.renderOrder = 3; mk.root.add(shell);
  const edges = new THREE.LineSegments(geo(new THREE.EdgesGeometry(new THREE.BoxGeometry(L, H, D))), mat(new THREE.LineBasicMaterial({ color: 0x55626d })));
  mk.root.add(edges);
  // placa de circuito
  const pcb = box(L - 0.6, 0.14, D - 0.8, 0x17543a, 0, floor - 0.1, 0, 'pcb_'); mk.parts.delete('pcb_'); pcb.userData.part = undefined;

  // entrada da tomada e chave, na traseira (z negativo)
  box(2.6, 1.6, 0.6, 0x1a1a1a, -4.8, -1.6, -D / 2 - 0.1, 'inlet');
  box(1.0, 1.3, 0.5, 0xe24b4a, -2.6, -1.6, -D / 2 - 0.1, 'inlet');
  // filtro EMI: bobinas pequenas e capacitores
  for (const x of [-5.4, -3.9]) {
    const t = new THREE.Mesh(geo(new THREE.TorusGeometry(0.55, 0.25, 10, 22)), mat(new THREE.MeshStandardMaterial({ color: 0x3d454e, roughness: 0.5 })));
    t.position.set(x, floor + 0.6, -4.6); t.rotation.y = Math.PI / 2; add('emi', t);
  }
  box(1.0, 0.7, 0.4, 0x4a7fd0, -4.6, floor + 0.35, -3.5, 'emi');
  // ponte retificadora no dissipador
  box(0.4, 3.4, 3.2, 0xb9c2cc, -1.6, floor + 1.7, -3.6, 'bridge', { metalness: 0.85, roughness: 0.35 });
  box(1.3, 1.0, 0.35, 0x15171c, -1.95, floor + 1.4, -3.6, 'bridge');
  // PFC: a bobina grande
  const pfc = new THREE.Mesh(geo(new THREE.TorusGeometry(1.5, 0.62, 14, 32)), mat(new THREE.MeshStandardMaterial({ color: 0xc8651b, roughness: 0.4, metalness: 0.4 })));
  pfc.position.set(-4.8, floor + 1.55, 0.2); pfc.rotation.y = Math.PI / 2; add('pfc', pfc);
  // capacitor principal
  cyl(1.15, 3.8, 0x2a2f36, -4.9, floor + 1.9, 4.2, 'bulk', { metalness: 0.5 });
  cyl(1.17, 0.1, 0xb9c2cc, -4.9, floor + 3.82, 4.2, 'bulk', { metalness: 0.9 });
  // dissipador primário com os transistores e o transformador
  box(5.5, 3.6, 0.35, 0xb9c2cc, 0.9, floor + 1.8, -1.6, 'transformer', { metalness: 0.85, roughness: 0.35 });
  box(2.6, 2.3, 2.2, 0x2a2f36, 1.1, floor + 1.15, 1.2, 'transformer', { metalness: 0.3 });
  box(2.7, 1.0, 2.3, 0xe9c33b, 1.1, floor + 1.25, 1.2, 'transformer', { roughness: 0.7 });
  // lado de 12 V: dissipador, capacitores pequenos e conversores DC-DC
  box(0.35, 3.0, 4.2, 0xb9c2cc, 4.0, floor + 1.5, 0.6, 'secondary', { metalness: 0.85, roughness: 0.35 });
  for (let k = 0; k < 6; k++) cyl(0.38, 1.1, 0x1f3f7a, 5.1 + (k % 3) * 0.9, floor + 0.55, 3.2 + Math.floor(k / 3) * 0.9, 'secondary');
  box(1.6, 0.9, 2.4, 0x17543a, 5.8, floor + 1.2, -2.2, 'secondary');
  box(0.6, 0.12, 0.6, 0x15171c, 5.8, floor + 1.7, -2.2, 'secondary');

  // painel modular na frente (z positivo) e os cabos
  box(L - 1.2, 3.0, 0.25, 0x14202b, 0.6, floor + 1.6, D / 2 - 0.15, 'modular');
  const socketXs = [-4.6, -2.0, 0.8, 3.4, 5.8];
  for (const x of socketXs) box(1.6, 1.1, 0.4, 0x2a2f36, x, floor + 1.8, D / 2 + 0.05, 'modular');
  const cableMat = mat(new THREE.MeshStandardMaterial({ color: 0x1a1a1a, roughness: 0.8 }));
  for (const [i, x] of socketXs.entries()) {
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(x, floor + 1.8, D / 2 + 0.3), new THREE.Vector3(x, floor + 1.6, D / 2 + 2.2),
      new THREE.Vector3(x + (i - 2) * 0.6, floor - 0.6, D / 2 + 3.6), new THREE.Vector3(x + (i - 2) * 1.2, floor - 1.6, D / 2 + 4.2)], false, 'catmullrom', 0.3);
    add('modular', new THREE.Mesh(geo(new THREE.TubeGeometry(curve, 24, 0.32, 8)), cableMat));
    paths.push(curve);
  }

  // ventoinha no topo
  const fan = new THREE.Group(); fan.position.set(0.5, H / 2 - 0.45, 0.3);
  const bladeGeo = geo(new THREE.BoxGeometry(5.6, 0.05, 1.3));
  const bladeMat = mat(new THREE.MeshStandardMaterial({ color: 0x3b434c, roughness: 0.6, transparent: true, opacity: 0.5, depthWrite: false }));
  for (let b = 0; b < 7; b++) {
    const blade = new THREE.Mesh(bladeGeo, bladeMat);
    blade.position.set(Math.cos(b * 0.8976) * 3.2, 0, Math.sin(b * 0.8976) * 3.2);
    blade.rotation.y = -b * 0.8976; blade.rotation.x = 0.35; blade.userData.part = 'fan'; fan.add(blade);
  }
  const hub = new THREE.Mesh(geo(new THREE.CylinderGeometry(1.3, 1.3, 0.4, 24)), mat(new THREE.MeshStandardMaterial({ color: 0x2a2f36 })));
  hub.userData.part = 'fan'; fan.add(hub);
  add('fan', fan);
  const fl = mk.parts.get('fan')!; fan.children.forEach(c => fl.push(c));
  const grill = new THREE.Mesh(geo(new THREE.TorusGeometry(6.4, 0.12, 8, 64)), mat(new THREE.MeshStandardMaterial({ color: 0x55626d, metalness: 0.7 })));
  grill.rotation.x = -Math.PI / 2; grill.position.set(0.5, H / 2 - 0.2, 0.3); add('fan', grill);

  // o caminho da energia, por onde correm os pulsos
  const y = floor + 0.08;
  const route = [[-4.8, -D / 2 + 0.2], [-4.7, -4.6], [-2.0, -3.6], [-4.8, 0.2], [-4.9, 4.2], [-1.5, 2.6], [1.1, 1.2], [4.0, 0.6], [5.8, 2.8], [3.4, D / 2 - 0.3]];
  const energy = new THREE.CatmullRomCurve3(route.map(([x, z]) => new THREE.Vector3(x, y, z)), false, 'catmullrom', 0.25);
  add('secondary', new THREE.Line(geo(new THREE.BufferGeometry().setFromPoints(energy.getPoints(120))), mat(new THREE.LineBasicMaterial({ color: 0xe9a23b, transparent: true, opacity: 0.9 }))));
  paths.push(energy, energy, energy); // o caminho principal recebe mais pulsos que os cabos

  return {
    root: mk.root, parts: mk.parts, paths, width: L + 6, height: H, dispose: mk.dispose,
    update(dt: number) { fan.rotation.y += dt * (1 + 9 * Math.min(1.2, carga())); },
  };
}
