/* three/common.ts — o que todos os modelos 3D compartilham: o formato de um modelo pronto,
   o texto de cada parte e o utilitário que registra malhas por parte e cuida do descarte. */
import * as THREE from 'three';

export interface PartText {
  id: string;
  nome: string;
  oQueE: string;
  paraQueServe: string;
  numeroReal: string;
  cor: string;
}

export const el = (tag: string, cls?: string, text?: string): HTMLElement => {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text != null) e.textContent = text;
  return e;
};

export interface Built {
  root: THREE.Group;
  parts: Map<string, THREE.Object3D[]>;
  /** caminhos por onde os pulsos de sinal correm */
  paths: THREE.CatmullRomCurve3[];
  /** tamanho do modelo, para enquadrar a câmera */
  width: number;
  height: number;
  /** animações próprias do modelo (pratos girando, braço buscando, ventoinhas); dt em segundos, nunca negativo */
  update?(dt: number): void;
  dispose(): void;
}

/** utilitários compartilhados pelos modelos */
export function maker() {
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
