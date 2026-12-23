/* tourstate.ts — a navegação do tour 3D, sem DOM: mesa → gabinete aberto → peça em foco.
   O monitor fica fora do gabinete, então dá para focá-lo já da mesa; as outras peças só depois de abrir. */
import type { PieceId } from '../content/tour';

export type TourState = { kind: 'mesa' } | { kind: 'aberto' } | { kind: 'foco'; id: PieceId };
export type TourEvent = { type: 'gabinete' } | { type: 'peca'; id: PieceId } | { type: 'voltar' };

export function tourStep(s: TourState, e: TourEvent): TourState {
  switch (e.type) {
    case 'gabinete':
      return s.kind === 'mesa' ? { kind: 'aberto' } : s;
    case 'peca':
      if (s.kind === 'mesa' && e.id !== 'monitor') return s;
      return { kind: 'foco', id: e.id };
    case 'voltar':
      if (s.kind === 'foco') return s.id === 'monitor' ? { kind: 'mesa' } : { kind: 'aberto' };
      return { kind: 'mesa' };
  }
}
