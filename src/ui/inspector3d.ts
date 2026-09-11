/* inspector3d.ts — inspetor 3D de uma peça: a RAM (um pente DIMM) e o processador (o chip aberto).
   Carregado sob demanda (import dinâmico) para o Three.js não pesar na abertura da página.
   Os modelos são construídos por código, sem imagens: geometria simples, cores da própria planta.
   Passar o mouse destaca a parte e mostra o texto; pulsos de luz correm pelos caminhos de sinal
   (as trilhas do pente, o anel do processador) para mostrar por onde os dados passam. */
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RAM_PARTS } from '../content/ram3d';
import { CPU_PARTS } from '../content/cpu3d';
import type { Simulator } from '../sim/engine';
import { fmtBytes } from './floorplan';

export type InspectorKind = 'ram' | 'cpu';

interface PartText {
  id: string;
  nome: string;
  oQueE: string;
  paraQueServe: string;
  numeroReal: string;
  cor: string;
}

const el = (tag: string, cls?: string, text?: string): HTMLElement => {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text != null) e.textContent = text;
  return e;
};

interface Built {
  root: THREE.Group;
  parts: Map<string, THREE.Object3D[]>;
  /** caminhos por onde os pulsos de sinal correm */
  paths: THREE.CatmullRomCurve3[];
  /** tamanho do modelo, para enquadrar a câmera */
  width: number;
  height: number;
  dispose(): void;
}

/** utilitários compartilhados pelos dois modelos */
function maker() {
  const root = new THREE.Group();
  const parts = new Map<string, THREE.Object3D[]>();
  const disposables: Array<{ dispose(): void }> = [];
  const add = (id: string, obj: THREE.Object3D) => {
    root.add(obj);
    obj.userData.part = id;
    const list = parts.get(id);
    if (list) list.push(obj); else parts.set(id, [obj]);
    return obj;
  };
  const geo = <T extends THREE.BufferGeometry>(g: T): T => { disposables.push(g); return g; };
  const mat = <T extends THREE.Material>(m: T): T => { disposables.push(m); return m; };
  const dispose = () => { for (const d of disposables) d.dispose(); };
  return { root, parts, add, geo, mat, dispose };
}

// ---------------------------------------------------------------- pente DIMM
// 1 unidade = 1 cm
const LEN = 13.3, HGT = 3.1, THK = 0.13;

function buildDimm(): Built {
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

// ------------------------------------------------------------- processador
// 1 unidade = 1 cm. O pacote tem ~4,5 cm; o die, ~2,4 cm.
const PKG = 4.5, PKG_T = 0.12, DIE_W = 2.4, DIE_H = 1.9, DIE_T = 0.05;

function buildCpu(cores: number): Built {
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

// ------------------------------------------------------------------- modal
interface Spec {
  titulo: string;
  lead: string;
  parts: PartText[];
  build(sim: Simulator): Built;
  live(sim: Simulator): string;
  pulses: number;
  pulseColor: number;
  lineBase: number;
}

const SPECS: Record<InspectorKind, Spec> = {
  ram: {
    titulo: 'Memória RAM · um pente DIMM',
    lead: 'O que a simulação chama de "RAM" é isto: uma placa com chips de memória que encaixa na placa-mãe. Passe o mouse ou clique numa parte.',
    parts: RAM_PARTS,
    build: () => buildDimm(),
    pulses: 14,
    pulseColor: 0x38bdf8,
    lineBase: 0xd9a066,
    live(sim) {
      const c = sim.config, m = sim.metrics();
      return `na simulação: ${c.ramLines} linhas (${fmtBytes(c.ramLines)}, escala reduzida) · ${c.ramNs} ns = ${sim.latencyFor('RAM')} ciclos a ${c.clockGHz.toFixed(1)} GHz
acessos recentes atendidos pela RAM: ${Math.round(m.hitRate.RAM * 100)}%
de verdade: 8 a 64 GB por pente · a latência é gasta dentro dos chips, não nas trilhas`;
    },
  },
  cpu: {
    titulo: 'Processador · o chip por dentro',
    lead: 'A tampa metálica está translúcida para você ver o die, o pedaço de silício onde tudo acontece. Passe o mouse ou clique numa parte.',
    parts: CPU_PARTS,
    build: sim => buildCpu(sim.config.cores),
    pulses: 18,
    pulseColor: 0x7f77dd,
    lineBase: 0xa5a0ea,
    live(sim) {
      const c = sim.config, m = sim.metrics();
      return `na simulação: ${c.cores} núcleo${c.cores > 1 ? 's' : ''}${c.smt ? ' · SMT (2 threads cada)' : ''} · ${c.clockGHz.toFixed(1)} GHz
L3 ${fmtBytes(c.l3Lines)} compartilhada · L2 ${fmtBytes(c.l2Lines)} e L1 ${fmtBytes(c.l1Lines)} por núcleo
tempo executando: ${Math.round(m.utilization * 100)}% · esperando memória: ${Math.round(m.waitFraction * 100)}%`;
    },
  },
};

export function openInspector(sim: Simulator, kind: InspectorKind): void {
  if (document.querySelector('.modal-backdrop')) return;
  const spec = SPECS[kind];
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  // ---------- DOM ----------
  const backdrop = el('div', 'modal-backdrop');
  const modal = el('div', 'modal');
  modal.setAttribute('role', 'dialog');
  modal.setAttribute('aria-label', spec.titulo);
  const stage = el('div', 'modal-stage');
  const canvas = document.createElement('canvas');
  stage.append(canvas, el('div', 'modal-hint', 'arraste para girar · role para aproximar · passe o mouse nas partes'));
  const side = el('aside', 'modal-side');
  const close = el('button', 'modal-close', '×') as HTMLButtonElement;
  close.setAttribute('aria-label', 'Fechar');
  modal.append(stage, side, close);
  backdrop.appendChild(modal);
  document.body.appendChild(backdrop);

  const live = el('div', 'live');
  live.textContent = spec.live(sim);
  side.append(el('h3', undefined, spec.titulo), el('p', 'modal-lead', spec.lead), live);
  const list = el('ul', 'part-list');
  const detail = el('div', 'part-detail');
  const items = new Map<string, HTMLElement>();
  for (const p of spec.parts) {
    const li = el('li');
    li.tabIndex = 0;
    li.setAttribute('role', 'button');
    const dot = el('i');
    dot.style.background = p.cor;
    li.append(dot, el('span', undefined, p.nome));
    li.addEventListener('mouseenter', () => hover(p.id));
    li.addEventListener('mouseleave', () => hover(null));
    li.addEventListener('click', () => select(p.id));
    li.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); select(p.id); } });
    list.appendChild(li);
    items.set(p.id, li);
  }
  side.append(list, detail);

  function renderDetail(p: PartText | null): void {
    if (!p) { detail.replaceChildren(el('p', 'empty', 'Clique numa parte para ler sobre ela.')); return; }
    detail.replaceChildren(
      el('h4', undefined, p.nome),
      el('p', undefined, p.oQueE),
      el('h5', undefined, 'Para que serve'), el('p', undefined, p.paraQueServe),
      el('h5', undefined, 'Número real'), el('p', undefined, p.numeroReal),
    );
    detail.classList.remove('in');
    void detail.offsetWidth; // reinicia a animação de entrada
    detail.classList.add('in');
  }
  renderDetail(null);

  // ---------- cena ----------
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 200);
  scene.add(new THREE.HemisphereLight(0xffffff, 0x94a3b8, 1.15));
  const key = new THREE.DirectionalLight(0xffffff, 1.7); key.position.set(7, 11, 9); scene.add(key);
  const fill = new THREE.DirectionalLight(0xdbeafe, 0.55); fill.position.set(-9, 2, -7); scene.add(fill);
  const rim = new THREE.DirectionalLight(0xffffff, 0.4); rim.position.set(0, -4, -10); scene.add(rim);

  const built = spec.build(sim);
  scene.add(built.root);

  // sombra de contato: um disco esmaecido no "chão", só para dar profundidade
  const shadowTex = (() => {
    const size = 128, cv = document.createElement('canvas');
    cv.width = cv.height = size;
    const g2 = cv.getContext('2d')!;
    const grad = g2.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
    grad.addColorStop(0, 'rgba(27,36,48,.34)');
    grad.addColorStop(1, 'rgba(27,36,48,0)');
    g2.fillStyle = grad; g2.fillRect(0, 0, size, size);
    return new THREE.CanvasTexture(cv);
  })();
  const shadow = new THREE.Mesh(
    new THREE.PlaneGeometry(built.width * 1.3, built.width * 0.6),
    new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false }),
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = -built.height / 2 - 0.45;
  scene.add(shadow);

  // pulsos de sinal correndo pelos caminhos
  const pulseMat = new THREE.MeshBasicMaterial({ color: spec.pulseColor });
  const pulseGeo = new THREE.SphereGeometry(kind === 'cpu' ? 0.035 : 0.045, 8, 8);
  const pulses: Array<{ mesh: THREE.Mesh; curve: THREE.CatmullRomCurve3; t: number; v: number }> = [];
  const randomPath = () => built.paths[Math.floor(Math.random() * built.paths.length)];
  if (!reduced) {
    for (let i = 0; i < spec.pulses; i++) {
      const mesh = new THREE.Mesh(pulseGeo, pulseMat);
      built.root.add(mesh);
      pulses.push({ mesh, curve: randomPath(), t: Math.random(), v: 0.25 + Math.random() * 0.35 });
    }
  }

  const controls = new OrbitControls(camera, canvas);
  controls.enableDamping = true; controls.dampingFactor = 0.08;
  controls.autoRotate = !reduced; controls.autoRotateSpeed = 0.6;
  controls.enablePan = false;
  controls.minPolarAngle = 0.35; controls.maxPolarAngle = Math.PI - 0.35;
  controls.target.set(0, kind === 'cpu' ? 0.1 : 0.25, 0);

  // destaque por parte (emissivo animado)
  const glow = new Map<string, number>();
  const target = new Map<string, number>();
  for (const id of built.parts.keys()) { glow.set(id, 0); target.set(id, 0); }
  let hovered: string | null = null, selectedId: string | null = null;
  function retarget(): void {
    for (const id of built.parts.keys()) target.set(id, id === selectedId ? 0.6 : id === hovered ? 0.38 : 0);
    for (const [id, li] of items) { li.classList.toggle('hover', id === hovered); li.classList.toggle('selected', id === selectedId); }
  }
  function hover(id: string | null): void { hovered = id; canvas.style.cursor = id ? 'pointer' : 'grab'; retarget(); }
  function select(id: string | null): void {
    selectedId = id;
    renderDetail(spec.parts.find(p => p.id === id) ?? null);
    retarget();
    if (id) controls.autoRotate = false;
  }

  const raycaster = new THREE.Raycaster();
  const pointer = new THREE.Vector2();
  let downAt = 0;
  function pick(ev: PointerEvent): string | null {
    const r = canvas.getBoundingClientRect();
    pointer.set(((ev.clientX - r.left) / r.width) * 2 - 1, -((ev.clientY - r.top) / r.height) * 2 + 1);
    raycaster.setFromCamera(pointer, camera);
    raycaster.params.Line = { threshold: 0.06 };
    for (const h of raycaster.intersectObjects(built.root.children, false)) {
      const id = h.object.userData.part as string | undefined;
      if (id) return id;
    }
    return null;
  }
  canvas.addEventListener('pointermove', ev => hover(pick(ev)));
  canvas.addEventListener('pointerdown', () => { downAt = performance.now(); });
  canvas.addEventListener('pointerup', ev => { if (performance.now() - downAt < 250) select(pick(ev)); });
  canvas.addEventListener('pointerleave', () => hover(null));

  /** distância mínima para o modelo inteiro caber, com folga */
  function fitDistance(): number {
    const vFov = (camera.fov * Math.PI) / 180;
    const hFov = 2 * Math.atan(Math.tan(vFov / 2) * camera.aspect);
    return Math.max((built.width * 0.62) / Math.tan(hFov / 2), (built.width * 0.5) / Math.tan(vFov / 2));
  }
  let framed = false;
  function resize(): void {
    const w = stage.clientWidth, h = stage.clientHeight;
    if (!w || !h) return;
    renderer.setSize(w, h, false);
    camera.aspect = w / h; camera.updateProjectionMatrix();
    const d = fitDistance();
    if (!framed) {
      // ângulo inicial em três quartos: dá para ver a face, a espessura e a borda
      camera.position.set(d * 0.2, d * (kind === 'cpu' ? 0.55 : 0.3), d * (kind === 'cpu' ? 0.72 : 0.93));
      controls.minDistance = d * 0.42;
      controls.maxDistance = d * 2.4;
      framed = true;
    } else if (camera.position.length() < d * 0.5) camera.position.setLength(d * 0.5);
    controls.update();
  }
  const ro = new ResizeObserver(resize);
  ro.observe(stage);
  resize();

  // ---------- laço ----------
  const partColor = new Map<string, THREE.Color>(spec.parts.map(p => [p.id, new THREE.Color(p.cor)]));
  const baseLine = new THREE.Color(spec.lineBase);
  const born = performance.now();
  const ENTER_MS = reduced ? 0 : 620;
  let raf = 0, last = performance.now();
  function tick(now: number): void {
    raf = requestAnimationFrame(tick);
    // o timestamp do primeiro quadro pode ser anterior ao relogio lido na criacao do modal,
    // e um dt negativo faria o pulso andar para tras e sair do inicio da curva: nunca negativo.
    const dt = Math.min(0.05, Math.max(0, (now - last) / 1000));
    last = now;
    // entrada: o modelo sobe e assenta
    const e = ENTER_MS ? Math.min(1, (now - born) / ENTER_MS) : 1;
    const ease = 1 - Math.pow(1 - e, 3);
    built.root.position.y = (1 - ease) * -1.6;
    built.root.rotation.x = (kind === 'cpu' ? 0 : -0.1) + (1 - ease) * 0.5;
    shadow.material.opacity = ease;
    controls.update();

    for (const [id, objs] of built.parts) {
      const g = glow.get(id)!, t = target.get(id)!;
      const ng = g + (t - g) * Math.min(1, dt * 10);
      glow.set(id, ng);
      const col = partColor.get(id);
      if (!col) continue;
      for (const o of objs) {
        const mtl = (o as THREE.Mesh).material as THREE.Material | undefined;
        if (mtl instanceof THREE.MeshStandardMaterial) { mtl.emissive.copy(col); mtl.emissiveIntensity = ng; }
        else if (mtl instanceof THREE.LineBasicMaterial) mtl.color.lerpColors(baseLine, col, Math.min(1, ng * 1.8));
      }
    }
    for (const p of pulses) {
      p.t += dt * p.v;
      if (p.t >= 1) { p.t = 0; p.curve = randomPath(); }
      // getPointAt(t) do Three.js quebra exatamente na borda t=1 (a busca binária do
      // comprimento de arco cai no último índice e lê um segmento inexistente): paramos antes.
      p.mesh.position.copy(p.curve.getPointAt(Math.min(p.t, 0.999)));
    }
    renderer.render(scene, camera);
  }
  raf = requestAnimationFrame(tick);

  // ---------- fechar ----------
  function destroy(): void {
    cancelAnimationFrame(raf);
    ro.disconnect();
    controls.dispose();
    built.dispose();
    pulseGeo.dispose(); pulseMat.dispose();
    shadow.geometry.dispose(); shadow.material.dispose(); shadowTex.dispose();
    renderer.dispose();
    document.removeEventListener('keydown', onKey);
    backdrop.classList.add('closing');
    setTimeout(() => backdrop.remove(), reduced ? 0 : 180);
  }
  function onKey(e: KeyboardEvent): void { if (e.key === 'Escape') destroy(); }
  document.addEventListener('keydown', onKey);
  close.addEventListener('click', destroy);
  backdrop.addEventListener('click', ev => { if (ev.target === backdrop) destroy(); });
  close.focus();
}
