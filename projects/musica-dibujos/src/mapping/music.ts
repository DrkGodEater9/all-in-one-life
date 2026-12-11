export const SCALES = {
  pentatonic_major: { label: 'Pentatónica mayor', steps: [0, 2, 4, 7, 9] },
  pentatonic_minor: { label: 'Pentatónica menor', steps: [0, 3, 5, 7, 10] },
  major: { label: 'Mayor', steps: [0, 2, 4, 5, 7, 9, 11] },
  minor: { label: 'Menor natural', steps: [0, 2, 3, 5, 7, 8, 10] },
  dorian: { label: 'Dórica', steps: [0, 2, 3, 5, 7, 9, 10] },
  blues: { label: 'Blues', steps: [0, 3, 5, 6, 7, 10] },
  chromatic: { label: 'Cromática', steps: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11] },
} as const satisfies Record<string, { label: string; steps: readonly number[] }>

export type ScaleId = keyof typeof SCALES

export const SCALE_IDS = Object.keys(SCALES) as ScaleId[]

export function isScaleId(value: unknown): value is ScaleId {
  return typeof value === 'string' && value in SCALES
}

const NOTE_NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'] as const

export function midiToFreq(midi: number): number {
  return 440 * Math.pow(2, (midi - 69) / 12)
}

export function freqToMidi(freq: number): number {
  return 69 + 12 * Math.log2(freq / 440)
}

/** Nombre de una nota MIDI en notación anglosajona, con Do central = C4. */
export function midiToName(midi: number): string {
  const rounded = Math.round(midi)
  const name = NOTE_NAMES[((rounded % 12) + 12) % 12]
  return `${name}${Math.floor(rounded / 12) - 1}`
}

/** Notas MIDI de la escala desde la tónica, cubriendo `octaves` octavas e incluyendo la tónica final. */
export function scaleNotes(rootMidi: number, scale: ScaleId, octaves: number): number[] {
  const steps = SCALES[scale].steps
  const notes: number[] = []
  for (let o = 0; o < octaves; o++) {
    for (const s of steps) notes.push(rootMidi + 12 * o + s)
  }
  notes.push(rootMidi + 12 * octaves)
  return notes
}

/**
 * Altura continua del lienzo a MIDI: escala logarítmica en frecuencia,
 * de modo que cada octava ocupa la misma altura (como percibe el oído).
 */
export function pitchToMidi(p: number, rootMidi: number, octaves: number): number {
  return rootMidi + p * 12 * octaves
}

export function midiToPitch(midi: number, rootMidi: number, octaves: number): number {
  return (midi - rootMidi) / (12 * octaves)
}

/** Índice de la nota más cercana dentro de una lista de notas. */
export function nearestNoteIndex(midi: number, notes: readonly number[]): number {
  let best = 0
  let bestDist = Infinity
  for (let i = 0; i < notes.length; i++) {
    const d = Math.abs(notes[i] - midi)
    if (d < bestDist) {
      bestDist = d
      best = i
    }
  }
  return best
}
