import type { ResolvedVoice } from '../music/sequencer';

/**
 * Ancho de la ventana de la gráfica en pulsos: un ciclo de la voz (periodo o tramo),
 * estirado a un compás completo como mínimo y limitado a 16 compases.
 */
export function graphWindowBeats(rv: ResolvedVoice, beatsPerBar: number): number {
  const { voice } = rv;
  let base: number;
  if (voice.domain === 'segment') base = voice.segmentEnd;
  else base = rv.period ?? beatsPerBar * 4;
  if (base < beatsPerBar) base *= Math.ceil(beatsPerBar / base);
  return Math.min(base, beatsPerBar * 16);
}
