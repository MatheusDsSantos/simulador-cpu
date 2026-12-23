import { describe, expect, it } from 'vitest';
import { tourStep, type TourState } from './tourstate';
import { TOUR_PIECES, PIECE_IDS, monitorRate, type TourCtx } from '../content/tour';
import { CONTENT } from '../content/components';
import { Simulator } from '../sim/engine';
import { GpuSim } from '../sim/gpu';
import { powerReport } from '../sim/power';

const mesa: TourState = { kind: 'mesa' };
const aberto: TourState = { kind: 'aberto' };

describe('navegação do tour 3D', () => {
  it('clicar no gabinete abre', () => {
    expect(tourStep(mesa, { type: 'gabinete' })).toEqual(aberto);
  });
  it('na mesa, só o monitor pode entrar em foco', () => {
    expect(tourStep(mesa, { type: 'peca', id: 'monitor' })).toEqual({ kind: 'foco', id: 'monitor' });
    expect(tourStep(mesa, { type: 'peca', id: 'ram' })).toEqual(mesa);
  });
  it('com o gabinete aberto, qualquer peça entra em foco, e dá para pular de uma para outra', () => {
    expect(tourStep(aberto, { type: 'peca', id: 'ram' })).toEqual({ kind: 'foco', id: 'ram' });
    expect(tourStep({ kind: 'foco', id: 'ram' }, { type: 'peca', id: 'fonte' })).toEqual({ kind: 'foco', id: 'fonte' });
  });
  it('voltar recua um passo', () => {
    expect(tourStep({ kind: 'foco', id: 'ram' }, { type: 'voltar' })).toEqual(aberto);
    expect(tourStep({ kind: 'foco', id: 'monitor' }, { type: 'voltar' })).toEqual(mesa);
    expect(tourStep(aberto, { type: 'voltar' })).toEqual(mesa);
    expect(tourStep(mesa, { type: 'voltar' })).toEqual(mesa);
  });
  it('clicar no gabinete com ele aberto não fecha', () => {
    expect(tourStep(aberto, { type: 'gabinete' })).toEqual(aberto);
  });
});

describe('textos das peças do tour', () => {
  it('toda peça tem nome, frase curta, exemplo do dia a dia e um destino técnico que existe', () => {
    for (const id of PIECE_IDS) {
      const p = TOUR_PIECES[id];
      expect(p.nome.length, id).toBeGreaterThan(0);
      expect(p.frase.length, id).toBeGreaterThan(40);
      expect(p.frase.length, id).toBeLessThanOrEqual(300);
      expect(p.diaADia.length, id).toBeGreaterThan(20);
      expect(CONTENT[p.tecnica.kind as keyof typeof CONTENT], id).toBeDefined();
    }
  });

  function ctx(): TourCtx {
    const sim = new Simulator({ cores: 2 });
    sim.run(20000);
    const gpu = new GpuSim();
    return { sim, gpu, report: powerReport(sim, gpu, 650) };
  }

  it('o "agora" da placa de vídeo diz o fps calculado e quanto o monitor de 60 Hz mostra', () => {
    const c = ctx();
    const fps = Math.round(c.gpu.derived().porSegundo);
    const txt = TOUR_PIECES['placa-de-video'].agora(c);
    expect(txt).toContain(String(fps));
    const m = TOUR_PIECES.monitor.agora(c);
    expect(m).toContain('60');
    expect(m).toContain(String(fps));
  });

  it('o "agora" da fonte diz os watts das peças', () => {
    const c = ctx();
    expect(TOUR_PIECES.fonte.agora(c)).toContain(`${Math.round(c.report.dc)} W`);
  });

  it('todo "agora" produz texto sem quebrar', () => {
    const c = ctx();
    for (const id of PIECE_IDS) expect(TOUR_PIECES[id].agora(c).length, id).toBeGreaterThan(10);
  });
});

describe('monitor', () => {
  it('mostra no máximo a taxa de atualização do monitor', () => {
    expect(monitorRate(196)).toBe(60);
    expect(monitorRate(12.5)).toBe(12.5);
    expect(monitorRate(200, 144)).toBe(144);
  });
});
