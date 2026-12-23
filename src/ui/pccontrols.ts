/* pccontrols.ts — ficha técnica da prancha 1: capacidade da fonte e o disco em uso.
   O disco é o mesmo da prancha 2 (a simulação da CPU lê dele); a fonte só existe aqui. */
import { STORAGE, STORAGE_IDS, type Simulator, type StorageId } from '../sim/engine';
import { GPU_PRESETS, GPU_WORKLOADS, type GpuSim } from '../sim/gpu';
import { PSU_SIZES, type PowerReport, type Psu } from '../sim/power';
import { WORKLOADS } from '../sim/workloads';

const $ = <T extends HTMLElement = HTMLElement>(id: string): T => {
  const el = document.getElementById(id);
  if (!el) throw new Error(`#${id} não existe`);
  return el as T;
};

/** menor fonte da linha que aguenta o pico e fica abaixo de 70% de carga na média */
export function fonteRecomendada(r: PowerReport): number {
  return PSU_SIZES.find(s => r.pico <= s && r.dc <= 0.7 * s) ?? PSU_SIZES[PSU_SIZES.length - 1];
}

export interface PcControls { sync(r: PowerReport): void }

export interface PcControlDeps {
  setPsu(watts: number): void;
  setStorage(id: StorageId): void;
}

export function createPcControls(psu: Psu, sim: Simulator, gpu: GpuSim, deps: PcControlDeps): PcControls {
  const sel = $<HTMLSelectElement>('p-psu'), sto = $<HTMLSelectElement>('p-storage');
  sel.replaceChildren(...PSU_SIZES.map(w => { const o = document.createElement('option'); o.value = String(w); o.textContent = `${w} W`; return o; }));
  sto.replaceChildren(...STORAGE_IDS.map(id => { const o = document.createElement('option'); o.value = id; o.textContent = STORAGE[id].nome; return o; }));
  sel.addEventListener('change', () => deps.setPsu(+sel.value));
  sto.addEventListener('change', () => deps.setStorage(sto.value as StorageId));

  return {
    sync(r: PowerReport) {
      if (document.activeElement !== sel) sel.value = String(psu.watts);
      if (document.activeElement !== sto) sto.value = sim.config.storage;
      $('p-psu-v').textContent = `${Math.round(r.carga * 100)}% de carga`;
      const rec = fonteRecomendada(r);
      $('p-psu-hint').textContent = rec <= psu.watts
        ? `Para este PC bastaria uma de ${rec} W: ela aguenta o pico (${Math.round(r.pico)} W) e fica abaixo de 70% na média.`
        : `Para este PC, o mínimo com folga é ${rec} W: o pico chega a ${Math.round(r.pico)} W.`;
      const st = STORAGE[sim.config.storage];
      $('p-storage-v').textContent = st.realNs;
      const c = sim.config, g = gpu.config;
      const pr = GPU_PRESETS.find(p => (Object.keys(p.config) as Array<keyof typeof g>).every(k => g[k] === p.config[k]));
      $('p-cpu-what').textContent = `${WORKLOADS[c.workload].nome}, ${c.cores} núcleos a ${c.clockGHz.toFixed(1).replace('.', ',')} GHz`;
      $('p-gpu-what').textContent = `${GPU_WORKLOADS[g.workload].nome} na ${pr ? pr.nome : 'placa personalizada'}`;
    },
  };
}
