import type { ProjectSettings } from '../domain/types'
import { midiToFreq, midiToPitch, nearestNoteIndex, pitchToMidi, scaleNotes } from './music'

/**
 * Bandas de audio: grupos de filas del raster que suenan con un mismo oscilador.
 * En modo continuo cada fila es una banda; en modo afinado cada nota de la escala es una banda.
 */
export interface Bands {
  /** Frecuencia en Hz de cada banda. */
  freqs: Float32Array
  /** Para cada fila del raster, el índice de su banda. */
  rowToBand: Int32Array
  /** Líneas guía: notas de la escala en modo afinado, tónicas de cada octava en modo continuo. */
  guides: Guide[]
}

export interface Guide {
  /** Altura normalizada (0 = abajo). */
  p: number
  midi: number
  /** Las tónicas se dibujan más marcadas. */
  strong: boolean
}

export type BandSettings = Pick<ProjectSettings, 'tuned' | 'scale' | 'rootMidi' | 'octaves'>

/** Fila del raster (0 = arriba) a altura normalizada (0 = abajo). */
export function rowToPitch(row: number, rows: number): number {
  return rows <= 1 ? 0 : (rows - 1 - row) / (rows - 1)
}

export function pitchToRow(p: number, rows: number): number {
  return (1 - p) * (rows - 1)
}

export function buildBands(rows: number, s: BandSettings): Bands {
  const rowToBand = new Int32Array(rows)
  if (!s.tuned) {
    const freqs = new Float32Array(rows)
    for (let y = 0; y < rows; y++) {
      freqs[y] = midiToFreq(pitchToMidi(rowToPitch(y, rows), s.rootMidi, s.octaves))
      rowToBand[y] = y
    }
    const guides: Guide[] = []
    for (let o = 0; o <= s.octaves; o++) {
      const midi = s.rootMidi + 12 * o
      guides.push({ p: midiToPitch(midi, s.rootMidi, s.octaves), midi, strong: true })
    }
    return { freqs, rowToBand, guides }
  }

  const notes = scaleNotes(s.rootMidi, s.scale, s.octaves)
  const freqs = new Float32Array(notes.map(midiToFreq))
  for (let y = 0; y < rows; y++) {
    const midi = pitchToMidi(rowToPitch(y, rows), s.rootMidi, s.octaves)
    rowToBand[y] = nearestNoteIndex(midi, notes)
  }
  const guides = notes.map((midi) => ({
    p: midiToPitch(midi, s.rootMidi, s.octaves),
    midi,
    strong: (midi - s.rootMidi) % 12 === 0,
  }))
  return { freqs, rowToBand, guides }
}

/** Ajusta una altura a la línea guía más cercana (la nota de la escala en modo afinado). */
export function snapPitch(p: number, guides: readonly Guide[]): number {
  let best = p
  let bestDist = Infinity
  for (const g of guides) {
    const d = Math.abs(g.p - p)
    if (d < bestDist) {
      bestDist = d
      best = g.p
    }
  }
  return best
}
