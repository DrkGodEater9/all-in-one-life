import type { ProjectSettings } from '../domain/types'

export function totalBeats(s: Pick<ProjectSettings, 'beatsPerBar' | 'bars'>): number {
  return s.beatsPerBar * s.bars
}

/** Duración del loop en segundos: un pulso dura 60 / BPM. */
export function loopSeconds(s: Pick<ProjectSettings, 'bpm' | 'beatsPerBar' | 'bars'>): number {
  return (60 / s.bpm) * totalBeats(s)
}

/** Columna del raster que se lee en la muestra `pos` del loop. */
export function columnAt(pos: number, loopSamples: number, columns: number): number {
  if (loopSamples <= 0) return 0
  const x = Math.floor((pos / loopSamples) * columns)
  return Math.min(columns - 1, Math.max(0, x))
}

export function snapBeat(t: number, step: number): number {
  return step > 0 ? Math.round(t / step) * step : t
}

export interface PositionReport {
  /** Muestra dentro del loop cuando el hilo de audio envió el reporte. */
  pos: number
  loopSamples: number
  /** Reloj del contexto de audio (en muestras) en el momento del reporte. */
  frame: number
  playing: boolean
}

/**
 * Posición visible del cabezal en [0, 1]. El reloj de audio manda: se extrapola desde el
 * último reporte del hilo de audio y se resta la latencia de salida para que lo que se ve
 * coincida con lo que se oye.
 */
export function estimatePlayhead(
  report: PositionReport,
  nowFrame: number,
  latencyFrames: number,
  loop: boolean,
): number {
  if (report.loopSamples <= 0) return 0
  let pos = report.pos
  if (report.playing) pos += Math.max(0, nowFrame - report.frame) - latencyFrames
  if (loop) {
    pos %= report.loopSamples
    if (pos < 0) pos += report.loopSamples
  } else {
    pos = Math.min(report.loopSamples, Math.max(0, pos))
  }
  return pos / report.loopSamples
}
