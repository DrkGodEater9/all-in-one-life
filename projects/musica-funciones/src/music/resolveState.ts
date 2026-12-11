import type { Voice } from '../model/types';
import { resolveVoice, type ResolvedVoice } from './sequencer';

export interface ResolvedState {
  voices: readonly Voice[];
  beatsPerBar: number;
  /** Una entrada por voz, tal como está escrita (puede tener errores). */
  resolved: ResolvedVoice[];
  /** Lo que de verdad suena: si una fórmula tiene error, se usa su última versión válida. */
  playable: ResolvedVoice[];
}

/**
 * Calcula el nuevo estado resuelto reutilizando todo lo posible del anterior:
 * - una voz que no cambió (mismo objeto) no se vuelve a compilar ni a muestrear;
 * - una voz con la fórmula a medio escribir sigue sonando con su última versión válida,
 *   pero con la mezcla actual (volumen, paneo, mute, solo).
 */
export function nextResolvedState(
  prev: ResolvedState | null,
  voices: readonly Voice[],
  beatsPerBar: number,
): ResolvedState {
  const reusable = new Map<Voice, ResolvedVoice>();
  const lastPlayable = new Map<string, ResolvedVoice>();
  if (prev) {
    if (prev.beatsPerBar === beatsPerBar) prev.resolved.forEach((rv) => reusable.set(rv.voice, rv));
    prev.playable.forEach((rv) => lastPlayable.set(rv.voice.id, rv));
  }
  const resolved = voices.map((v) => reusable.get(v) ?? resolveVoice(v, beatsPerBar));
  const playable = resolved.map((rv) => {
    if (rv.fn) return rv;
    const last = lastPlayable.get(rv.voice.id);
    if (!last?.fn) return rv;
    const { volume, pan, muted, solo } = rv.voice;
    return { ...last, voice: { ...last.voice, volume, pan, muted, solo } };
  });
  return { voices, beatsPerBar, resolved, playable };
}
