/* three/tour.ts — a cena do modo Explorar: uma mesa com monitor, teclado e o gabinete.
   Carregado por import dinâmico (junto com o Three.js). O estado da navegação vem de fora
   (tourstate.ts); aqui só se move a câmera, abre o vidro, acende a peça sob o mouse e anima o que
   carrega significado: as ventoinhas giram conforme os watts, um brilho corre pelos cabos na
   velocidade da corrente, e o monitor mostra o que a placa de vídeo está fazendo no ritmo dela. */
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import type { Simulator } from '../../sim/engine';
import type { GpuSim } from '../../sim/gpu';
import { cableWatts, type PowerReport } from '../../sim/power';
import type { PieceId } from '../../content/tour';
import type { TourState } from '../tourstate';
import { drawScreen } from '../screen';
import { buildCase, CASE } from './case';

export type Hit = PieceId | 'gabinete';

export interface TourDeps {
  sim: Simulator;
  gpu: GpuSim;
  report(): PowerReport;
  /** a fonte desarmou: tudo apaga */
  off(): boolean;
  /** largura (px) que o cartão ocupa à direita quando há peça em foco */
  cardWidth(): number;
  onHover(id: Hit | null, x: number, y: number): void;
  onPick(id: Hit | null): void;
}

export interface TourHandle {
  go(s: TourState): void;
  setActive(on: boolean): void;
  dispose(): void;
}

const CASE_X = 32;
const HL = new THREE.Color(0x5b8fd0);

export function mountTour(canvas: HTMLCanvasElement, stage: HTMLElement, deps: TourDeps): TourHandle {
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const disposables: Array<{ dispose(): void }> = [];
  const G = <T extends THREE.BufferGeometry>(g: T): T => { disposables.push(g); return g; };
  const M = (color: number, extra: Partial<THREE.MeshStandardMaterialParameters> = {}) => {
    const m = new THREE.MeshStandardMaterial({ color, roughness: 0.7, metalness: 0.1, ...extra });
    disposables.push(m);
    return m;
  };

  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(32, 1, 1, 2000);
  scene.add(new THREE.HemisphereLight(0xffffff, 0x8d99a5, 1.15));
  const key = new THREE.DirectionalLight(0xffffff, 1.6); key.position.set(60, 140, 110); scene.add(key);
  const fill = new THREE.DirectionalLight(0xdbe7f0, 0.55); fill.position.set(-120, 50, 40); scene.add(fill);
  const back = new THREE.DirectionalLight(0xffffff, 0.35); back.position.set(0, 40, -150); scene.add(back);

  // ---------------------------------------------------------------- mesa, teclado, mouse
  const desk = new THREE.Mesh(G(new THREE.BoxGeometry(190, 3, 80)), M(0xdfe5e2, { roughness: 0.92 }));
  desk.position.set(-8, -1.5, -4);
  scene.add(desk);
  const deskEdge = new THREE.Mesh(G(new THREE.BoxGeometry(190, 0.5, 0.5)), M(0x9eadb2));
  deskEdge.position.set(-8, -0.2, 35.8);
  scene.add(deskEdge);
  const kb = new THREE.Mesh(G(new THREE.BoxGeometry(44, 1.4, 13.5)), M(0xe9ecea, { roughness: 0.8 }));
  kb.position.set(-38, 0.7, 20);
  scene.add(kb);
  const keys = new THREE.Mesh(G(new THREE.BoxGeometry(41.5, 0.4, 11)), M(0xc9d0ce, { roughness: 0.85 }));
  keys.position.set(-38, 1.55, 20);
  scene.add(keys);
  const mouse = new THREE.Mesh(G(new THREE.SphereGeometry(3.2, 24, 16)), M(0xe9ecea, { roughness: 0.6 }));
  mouse.scale.set(0.95, 0.5, 1.5);
  mouse.position.set(-6, 1.1, 21);
  scene.add(mouse);

  // sombras de contato: discos esmaecidos sob o monitor e o gabinete
  const shadowTex = (() => {
    const size = 128, cv = document.createElement('canvas');
    cv.width = cv.height = size;
    const g2 = cv.getContext('2d') as CanvasRenderingContext2D;
    const grad = g2.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
    grad.addColorStop(0, 'rgba(20,32,43,.32)'); grad.addColorStop(1, 'rgba(20,32,43,0)');
    g2.fillStyle = grad; g2.fillRect(0, 0, size, size);
    const t = new THREE.CanvasTexture(cv); disposables.push(t); return t;
  })();
  const shadowMat = new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false });
  disposables.push(shadowMat);
  const shadow = (w: number, d: number, x: number, z: number) => {
    const m = new THREE.Mesh(G(new THREE.PlaneGeometry(w, d)), shadowMat);
    m.rotation.x = -Math.PI / 2; m.position.set(x, 0.02, z); scene.add(m);
  };
  shadow(62, 34, CASE_X, 0);
  shadow(46, 30, -40, -8);

  // ---------------------------------------------------------------- monitor
  const monitor = new THREE.Group();
  monitor.userData.piece = 'monitor';
  monitor.position.set(-40, 0, -8);
  scene.add(monitor);
  const mDark = M(0x1d2228, { roughness: 0.5, metalness: 0.3 });
  const base = new THREE.Mesh(G(new THREE.BoxGeometry(24, 0.9, 17)), mDark); base.position.set(0, 0.45, 0); monitor.add(base);
  const neck = new THREE.Mesh(G(new THREE.BoxGeometry(4.5, 22, 2.2)), mDark); neck.position.set(0, 11, -3); monitor.add(neck);
  const panel = new THREE.Mesh(G(new THREE.BoxGeometry(62, 37, 2.6)), M(0x171b20, { roughness: 0.45, metalness: 0.25 }));
  panel.position.set(0, 35, -0.6); monitor.add(panel);
  const SW = 640, SH = 360;
  const screenCanvas = document.createElement('canvas');
  screenCanvas.width = SW; screenCanvas.height = SH;
  const sctx = screenCanvas.getContext('2d') as CanvasRenderingContext2D;
  const screenTex = new THREE.CanvasTexture(screenCanvas);
  screenTex.colorSpace = THREE.SRGBColorSpace;
  disposables.push(screenTex);
  const screenMat = new THREE.MeshBasicMaterial({ map: screenTex });
  disposables.push(screenMat);
  const screen = new THREE.Mesh(G(new THREE.PlaneGeometry(60, 33.75)), screenMat);
  screen.position.set(0, 35.6, 0.72);
  monitor.add(screen);

  // ---------------------------------------------------------------- gabinete
  const pc = buildCase(deps.sim.config.cores);
  pc.root.position.set(CASE_X, 0, 0);
  scene.add(pc.root);
  disposables.push({ dispose: pc.dispose });
  const caseLight = new THREE.PointLight(0xffffff, 0, 70, 0);
  caseLight.position.set(CASE_X + 4, 40, 6);
  scene.add(caseLight);

  // pulsos de energia nos cabos
  const pulseMat = new THREE.MeshBasicMaterial({ color: 0xf2b347 });
  disposables.push(pulseMat);
  const pulseGeo = G(new THREE.SphereGeometry(0.42, 10, 10));
  const pulses = pc.cables.flatMap(c => Array.from({ length: c.kind === 'sata' ? 2 : 3 }, (_, i) => {
    const mesh = new THREE.Mesh(pulseGeo, pulseMat);
    pc.root.add(mesh);
    return { mesh, c, t: i / 3 + Math.random() * 0.1 };
  }));

  // ---------------------------------------------------------------- câmera
  const controls = new OrbitControls(camera, canvas);
  controls.enableDamping = true; controls.dampingFactor = 0.08;
  controls.enablePan = false;
  controls.rotateSpeed = 0.5;

  interface Pose { target: THREE.Vector3; pos: THREE.Vector3 }
  const tmpBox = new THREE.Box3();
  /** a distância para um objeto de tamanho `size` caber, com folga */
  const fitDist = (w: number, h: number): number => {
    const vFov = (camera.fov * Math.PI) / 180;
    const hFov = 2 * Math.atan(Math.tan(vFov / 2) * camera.aspect);
    return Math.max((w / 2) / Math.tan(hFov / 2), (h / 2) / Math.tan(vFov / 2));
  };
  /** desloca o alvo para o objeto ficar no meio do espaço livre à esquerda do cartão */
  const shiftForCard = (p: Pose, cardPx: number): Pose => {
    const width = stage.clientWidth || 1;
    if (!cardPx || width < 760) return p;
    const d = p.pos.distanceTo(p.target);
    const vFov = (camera.fov * Math.PI) / 180;
    const visW = 2 * d * Math.tan(vFov / 2) * camera.aspect;
    const dir = new THREE.Vector3().subVectors(p.target, p.pos).normalize();
    const right = new THREE.Vector3().crossVectors(dir, camera.up).normalize();
    const off = right.multiplyScalar((visW * cardPx) / width / 2);
    return { target: p.target.clone().add(off), pos: p.pos.clone().add(off) };
  };
  const VIEW_DIR: Partial<Record<PieceId, [number, number, number]>> = {
    'placa-de-video': [0.15, -0.22, 1],
    fonte: [0.1, 0.35, 1], hd: [0.05, 0.55, 1], 'ssd-sata': [0.05, 0.55, 1],
    monitor: [0, 0.06, 1], nvme: [0.05, 0.08, 1], ram: [0.35, 0.15, 1],
    processador: [0.25, 0.12, 1],
  };
  /** peças finas ou grandes pedem outra distância que a do enquadramento pela caixa */
  const ZOOM: Partial<Record<PieceId, number>> = { monitor: 0.5, ram: 0.7, nvme: 0.75, 'ssd-sata': 0.85 };
  function poseFor(s: TourState): Pose {
    if (s.kind === 'mesa') {
      // o alvo fica acima do centro dos objetos: a mesa desce na tela e sobra o alto à esquerda para o texto
      const t = new THREE.Vector3(-4, 31, 0);
      const d = fitDist(205, 98);
      return { target: t, pos: t.clone().add(new THREE.Vector3(-0.06, 0.24, 1).normalize().multiplyScalar(d)) };
    }
    if (s.kind === 'aberto' || s.id === 'cabos' || s.id === 'ventoinhas' || s.id === 'placa-mae') {
      const t = new THREE.Vector3(CASE_X, CASE.H / 2 + 0.5, 0);
      const d = fitDist(CASE.L * 1.3, CASE.H * 1.34);
      const p = { target: t, pos: t.clone().add(new THREE.Vector3(0.12, 0.12, 1).normalize().multiplyScalar(d)) };
      return s.kind === 'aberto' ? p : shiftForCard(p, deps.cardWidth());
    }
    const obj = s.id === 'monitor' ? monitor : pc.pieces.get(s.id) as THREE.Object3D;
    tmpBox.setFromObject(obj);
    const center = tmpBox.getCenter(new THREE.Vector3()), size = tmpBox.getSize(new THREE.Vector3());
    const [dx, dy, dz] = VIEW_DIR[s.id] ?? [0.1, 0.15, 1];
    const d = Math.max(30, (fitDist(Math.max(size.x, size.z) * 2.5, size.y * 2.6) + size.z * 0.5) * (ZOOM[s.id] ?? 1));
    return shiftForCard({ target: center, pos: center.clone().add(new THREE.Vector3(dx, dy, dz).normalize().multiplyScalar(d)) }, deps.cardWidth());
  }

  let state: TourState = { kind: 'mesa' };
  let from: Pose | null = null, to: Pose = { target: new THREE.Vector3(), pos: new THREE.Vector3() };
  let flyT = 1, openT = 0, openTarget = 0, fade = 0;
  function setLimits(p: Pose): void {
    const off = new THREE.Vector3().subVectors(p.pos, p.target);
    const sph = new THREE.Spherical().setFromVector3(off);
    const span = state.kind === 'mesa' ? 0.35 : 0.6;
    controls.minAzimuthAngle = sph.theta - span; controls.maxAzimuthAngle = sph.theta + span;
    controls.minPolarAngle = Math.max(0.2, sph.phi - 0.45); controls.maxPolarAngle = Math.min(Math.PI - 0.2, sph.phi + 0.35);
    controls.minDistance = sph.radius * 0.55; controls.maxDistance = sph.radius * 1.5;
  }
  function go(s: TourState, instant = false): void {
    state = s;
    openTarget = s.kind === 'mesa' ? 0 : 1;
    from = { target: controls.target.clone(), pos: camera.position.clone() };
    to = poseFor(s);
    flyT = instant || reduced ? 1 : 0;
    controls.enabled = flyT >= 1;
    if (flyT >= 1) { camera.position.copy(to.pos); controls.target.copy(to.target); setLimits(to); }
    else { controls.minAzimuthAngle = -Infinity; controls.maxAzimuthAngle = Infinity; controls.minDistance = 0; controls.maxDistance = Infinity; controls.minPolarAngle = 0; controls.maxPolarAngle = Math.PI; }
    hovered = null; deps.onHover(null, 0, 0);
  }

  // ---------------------------------------------------------------- mouse
  const raycaster = new THREE.Raycaster();
  const pointer = new THREE.Vector2();
  let hovered: Hit | null = null;
  function pick(ev: PointerEvent): Hit | null {
    const r = canvas.getBoundingClientRect();
    pointer.set(((ev.clientX - r.left) / r.width) * 2 - 1, -((ev.clientY - r.top) / r.height) * 2 + 1);
    raycaster.setFromCamera(pointer, camera);
    // da mesa só se alcança o gabinete (fechado) e o monitor; aberto, as peças e o monitor
    const targets: THREE.Object3D[] = state.kind === 'mesa' ? [pc.shell, monitor] : [...pc.pieces.values(), monitor];
    for (const h of raycaster.intersectObjects(targets, true)) {
      let o: THREE.Object3D | null = h.object;
      while (o) { const id = o.userData.piece as Hit | undefined; if (id) return id; o = o.parent; }
    }
    return null;
  }
  let downAt = 0, downX = 0, downY = 0;
  const onMove = (ev: PointerEvent) => {
    if (flyT < 1) return;
    hovered = pick(ev);
    canvas.classList.toggle('hot', !!hovered);
    const r = stage.getBoundingClientRect();
    deps.onHover(hovered, ev.clientX - r.left, ev.clientY - r.top);
  };
  const onDown = (ev: PointerEvent) => { downAt = performance.now(); downX = ev.clientX; downY = ev.clientY; };
  const onUp = (ev: PointerEvent) => {
    if (performance.now() - downAt > 300 || Math.hypot(ev.clientX - downX, ev.clientY - downY) > 6) return;
    deps.onPick(pick(ev));
  };
  const onLeave = () => { hovered = null; canvas.classList.remove('hot'); deps.onHover(null, 0, 0); };
  canvas.addEventListener('pointermove', onMove);
  canvas.addEventListener('pointerdown', onDown);
  canvas.addEventListener('pointerup', onUp);
  canvas.addEventListener('pointerleave', onLeave);

  // ---------------------------------------------------------------- destaque
  const glow = new Map<Hit, number>();
  const matsOf = new Map<Hit, THREE.MeshStandardMaterial[]>();
  const collect = (id: Hit, obj: THREE.Object3D) => {
    const set = new Set<THREE.MeshStandardMaterial>();
    obj.traverse(o => { const m = (o as THREE.Mesh).material; if (m instanceof THREE.MeshStandardMaterial && m !== pc.glassMat) set.add(m); });
    matsOf.set(id, [...set]); glow.set(id, 0);
  };
  collect('gabinete', pc.shell);
  collect('monitor', monitor);
  for (const [id, g] of pc.pieces) collect(id, g);

  // ---------------------------------------------------------------- tamanho
  function resize(): void {
    const w = stage.clientWidth, h = stage.clientHeight;
    if (!w || !h) return;
    renderer.setSize(w, h, false);
    camera.aspect = w / h; camera.updateProjectionMatrix();
    // reenquadra a pose atual (a distância de enquadramento depende da proporção)
    to = poseFor(state);
    if (flyT >= 1) { camera.position.copy(to.pos); controls.target.copy(to.target); setLimits(to); }
  }
  const ro = new ResizeObserver(resize);
  ro.observe(stage);

  // ---------------------------------------------------------------- laço
  let active = true, raf = 0, last = performance.now(), lastScreen = -1, lastShown = -1, offShown = false;
  const fanSpeed = { case: 0, cpu: 0, gpu: 0 };
  const ease = (x: number) => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2);
  function tick(now: number): void {
    raf = requestAnimationFrame(tick);
    // nunca negativo: o primeiro quadro pode vir com timestamp anterior ao de montagem (ver CLAUDE.md)
    const dt = Math.min(0.05, Math.max(0, (now - last) / 1000));
    last = now;
    // fora do modo Explorar, ou com um inspetor 3D aberto por cima, não desenha (dois contextos WebGL)
    if (!active || document.querySelector('.modal-backdrop')) return;
    const off = deps.off(), r = deps.report();

    // voo de câmera
    if (flyT < 1 && from) {
      flyT = Math.min(1, flyT + dt / 1.05);
      const e = ease(flyT);
      camera.position.lerpVectors(from.pos, to.pos, e);
      controls.target.lerpVectors(from.target, to.target, e);
      if (flyT >= 1) { controls.enabled = true; setLimits(to); }
    }
    controls.update();

    // vidro desliza para fora; o cooler fica translúcido quando o processador está em foco
    openT += (openTarget - openT) * Math.min(1, dt * (reduced ? 60 : 3.2));
    pc.glass.position.z = CASE.D / 2 + 0.2 + openT * 22;
    pc.glassMat.opacity = 0.2 * (1 - openT);
    pc.glass.visible = openT < 0.98;
    caseLight.intensity = 1.3 * openT;
    // o NVMe fica logo abaixo das aletas: o cooler também some um pouco para ele aparecer
    const wantFade = state.kind === 'foco' && (state.id === 'processador' || state.id === 'nvme') ? 1 : 0;
    fade += (wantFade - fade) * Math.min(1, dt * 5);
    for (const m of pc.coolerMats) {
      const see = fade > 0.02;
      // trocar a transparência muda o shader: o material precisa ser recompilado
      if (m.transparent !== see) { m.transparent = see; m.depthWrite = !see; m.needsUpdate = true; }
      m.opacity = 1 - 0.85 * fade;
    }

    // destaque: a peça sob o mouse acende; a peça em foco fica levemente acesa
    for (const [id, mats] of matsOf) {
      const want = id === hovered ? 0.22 : 0;
      const g = glow.get(id) as number, ng = g + (want - g) * Math.min(1, dt * 10);
      glow.set(id, ng);
      for (const m of mats) { m.emissive.copy(HL); m.emissiveIntensity = ng; }
    }

    // ventoinhas: giram conforme os watts e param quando a fonte desarma
    const want = off ? { case: 0, cpu: 0, gpu: 0 } : {
      case: 5 + 28 * Math.min(1, r.dc / 550),
      cpu: 6 + 40 * Math.min(1, r.partes.cpu / 130),
      gpu: 4 + 46 * Math.min(1, r.partes.gpu / 350),
    };
    for (const k of ['case', 'cpu', 'gpu'] as const) fanSpeed[k] += (want[k] - fanSpeed[k]) * Math.min(1, dt * 1.5);
    for (const f of pc.fans) f.rotor.rotation.z += fanSpeed[f.kind] * dt;

    // energia nos cabos: o brilho anda na velocidade da corrente
    const cw = cableWatts(r, deps.sim.config.storage);
    for (const p of pulses) {
      p.mesh.visible = !off;
      if (off) continue;
      const w = cw[p.c.kind];
      p.t = (p.t + dt * (0.04 + 0.5 * Math.min(1, w / 260))) % 1;
      // getPointAt(1) quebra no Three.js (ver CLAUDE.md): para antes da borda
      p.mesh.position.copy(p.c.curve.getPointAt(Math.min(p.t, 0.999)));
    }
    pc.led.color.setHex(off ? 0x3a2a2a : 0x29c48f);

    // monitor: um quadro novo só quando a placa terminou um, e no máximo 60 por segundo (monitorRate)
    if (off) {
      if (!offShown) { drawScreen(sctx, SW, SH, { workload: deps.gpu.config.workload, units: 0, rate: 1, t: 0, off: true }); screenTex.needsUpdate = true; offShown = true; }
    } else {
      offShown = false;
      const d = deps.gpu.derived(), units = Math.floor(deps.gpu.units);
      const isGame = deps.gpu.config.workload.startsWith('jogo');
      const minGap = 1000 / (isGame ? 60 : 30);
      if (now - lastScreen >= minGap && (units !== lastShown || !isGame)) {
        drawScreen(sctx, SW, SH, { workload: deps.gpu.config.workload, units: deps.gpu.units, rate: d.porSegundo, t: now / 1000, off: false });
        screenTex.needsUpdate = true;
        lastScreen = now; lastShown = units;
      }
    }
    renderer.render(scene, camera);
  }
  resize();
  go({ kind: 'mesa' }, true);
  raf = requestAnimationFrame(tick);

  return {
    go: s => go(s),
    setActive(on) { active = on; if (on) { last = performance.now(); resize(); } },
    dispose() {
      cancelAnimationFrame(raf);
      ro.disconnect();
      controls.dispose();
      canvas.removeEventListener('pointermove', onMove);
      canvas.removeEventListener('pointerdown', onDown);
      canvas.removeEventListener('pointerup', onUp);
      canvas.removeEventListener('pointerleave', onLeave);
      for (const d of disposables) d.dispose();
      renderer.dispose();
    },
  };
}
