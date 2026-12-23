/* three/modal.ts — o modal genérico do inspetor 3D: cena, luzes, câmera em três quartos,
   destaque por parte, pulsos correndo pelos caminhos de sinal, lista de partes e o texto de cada uma. */
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { el, type Built, type PartText } from './common';

export interface Spec {
  titulo: string;
  lead: string;
  parts: PartText[];
  build(): Built;
  /** texto "na simulação", atualizado duas vezes por segundo */
  live(): string;
  pulses: number;
  pulseColor: number;
  lineBase: number;
  /** raio dos pulsos, cm */
  pulseSize: number;
  /** altura do ponto que a câmera olha */
  targetY: number;
  /** posição inicial da câmera, em frações da distância de enquadramento */
  cam: [number, number, number];
  /** inclinação do modelo depois de assentar */
  tilt: number;
}

export function openModal(spec: Spec): void {
  if (document.querySelector('.modal-backdrop')) return;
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
  live.textContent = spec.live();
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

  const built = spec.build();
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
  const pulseGeo = new THREE.SphereGeometry(spec.pulseSize, 8, 8);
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
  controls.target.set(0, spec.targetY, 0);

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
    // recursivo: ventoinhas, pratos e braços são grupos; a parte pode estar no pai
    for (const h of raycaster.intersectObjects(built.root.children, true)) {
      let o: THREE.Object3D | null = h.object;
      while (o && o !== built.root) { const id = o.userData.part as string | undefined; if (id) return id; o = o.parent; }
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
      camera.position.set(d * spec.cam[0], d * spec.cam[1], d * spec.cam[2]);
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
  let raf = 0, last = performance.now(), lastLive = 0;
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
    built.root.rotation.x = spec.tilt + (1 - ease) * 0.5;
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
    built.update?.(dt);
    if (now - lastLive > 500) { live.textContent = spec.live(); lastLive = now; }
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