import { mod } from '../expr';

export interface ScaleDef {
  name: string;
  /** Semitonos desde la tónica. */
  steps: readonly number[];
  mood: string;
}

export const SCALES = {
  major: { name: 'Mayor (jónica)', steps: [0, 2, 4, 5, 7, 9, 11], mood: 'Alegre, estable' },
  minor: { name: 'Menor natural (eólica)', steps: [0, 2, 3, 5, 7, 8, 10], mood: 'Triste, seria' },
  harmonic_minor: {
    name: 'Menor armónica',
    steps: [0, 2, 3, 5, 7, 8, 11],
    mood: 'Dramática',
  },
  dorian: { name: 'Dórica', steps: [0, 2, 3, 5, 7, 9, 10], mood: 'Menor con luz (jazz, funk)' },
  phrygian: { name: 'Frigia', steps: [0, 1, 3, 5, 7, 8, 10], mood: 'Oscura, flamenca' },
  lydian: { name: 'Lidia', steps: [0, 2, 4, 6, 7, 9, 11], mood: 'Soñadora' },
  mixolydian: { name: 'Mixolidia', steps: [0, 2, 4, 5, 7, 9, 10], mood: 'Mayor bluesera, rock' },
  pentatonic_major: { name: 'Pentatónica mayor', steps: [0, 2, 4, 7, 9], mood: 'Nunca suena mal' },
  pentatonic_minor: { name: 'Pentatónica menor', steps: [0, 3, 5, 7, 10], mood: 'Rock, blues' },
  blues: { name: 'Blues', steps: [0, 3, 5, 6, 7, 10], mood: 'Blues' },
  whole_tone: { name: 'Tonos enteros', steps: [0, 2, 4, 6, 8, 10], mood: 'Ambigua, onírica' },
  chromatic: {
    name: 'Cromática',
    steps: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11],
    mood: 'Sin filtro',
  },
} as const satisfies Record<string, ScaleDef>;

export type ScaleId = keyof typeof SCALES;
export const SCALE_IDS = Object.keys(SCALES) as ScaleId[];

export const isScaleId = (v: unknown): v is ScaleId => typeof v === 'string' && v in SCALES;

export const NOTE_NAMES = [
  'Do',
  'Do#',
  'Re',
  'Re#',
  'Mi',
  'Fa',
  'Fa#',
  'Sol',
  'Sol#',
  'La',
  'La#',
  'Si',
];

/**
 * Grado de escala → nota MIDI. Funciona con grados negativos y mayores que el tamaño de la escala:
 * cada vuelta completa sube o baja una octava.
 */
export function degreeToMidi(degree: number, rootMidi: number, steps: readonly number[]): number {
  const k = steps.length;
  const octave = Math.floor(degree / k);
  return rootMidi + 12 * octave + (steps[mod(degree, k)] as number);
}

/** Frecuencia en Hz de una nota MIDI (La4 = 69 = 440 Hz). */
export const midiToFreq = (midi: number): number => 440 * Math.pow(2, (midi - 69) / 12);

/** Nombre legible de una nota MIDI: 60 → "Do4". */
export function midiToName(midi: number): string {
  const octave = Math.floor(midi / 12) - 1;
  return `${NOTE_NAMES[mod(midi, 12)] ?? '?'}${octave}`;
}

/** Nota MIDI de la tónica a partir de su clase (0 = Do ... 11 = Si) y su octava. */
export const rootToMidi = (pitchClass: number, octave: number): number =>
  12 * (octave + 1) + pitchClass;

/** Grados de una tríada construida sobre un grado de la escala (g, g+2, g+4). */
export const triadDegrees = (degree: number): [number, number, number] => [
  degree,
  degree + 2,
  degree + 4,
];
