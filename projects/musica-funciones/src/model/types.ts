import type { ScaleId } from '../music/scales';

/** Cómo se interpreta la función: altura de nota, acordes por grados o golpes de percusión. */
export type VoiceRole = 'melody' | 'chords' | 'rhythm';

/** Periódica: t crece sin reiniciarse. Tramo: se toma [0, X) y se repite. */
export type DomainMode = 'periodic' | 'segment';

/** Auto: rango y calculado muestreando. Manual: el usuario fija y_min/y_max. Directo: f(t) es el grado. */
export type RangeMode = 'auto' | 'manual' | 'direct';

export type RhythmRule = 'threshold' | 'zeroCross' | 'intChange' | 'probability' | 'boolean';

/** Pasos por pulso admitidos. Todos dividen 24, que es la rejilla interna del reloj. */
export const STEPS_PER_BEAT_OPTIONS = [1, 2, 3, 4, 6, 8] as const;
export type StepsPerBeat = (typeof STEPS_PER_BEAT_OPTIONS)[number];

export const INSTRUMENT_IDS = [
  'epiano',
  'lead',
  'chip',
  'bell',
  'bass',
  'pad',
  'pluck',
  'kick',
  'snare',
  'hihat',
  'clap',
] as const;
export type InstrumentId = (typeof INSTRUMENT_IDS)[number];

export interface Param {
  value: number;
  min: number;
  max: number;
}

export interface Voice {
  id: string;
  name: string;
  expression: string;
  role: VoiceRole;
  instrument: InstrumentId;

  domain: DomainMode;
  /** Periodo en pulsos para el modo periódico; null = detectarlo automáticamente. */
  period: number | null;
  /** Fin del tramo X en pulsos para el modo tramo. */
  segmentEnd: number;
  /** Repeticiones del tramo; null = infinitas. */
  repeats: number | null;

  stepsPerBeat: StepsPerBeat;

  rangeMode: RangeMode;
  yMin: number;
  yMax: number;
  degreeMin: number;
  degreeMax: number;
  /** Desplazamiento en octavas respecto a la octava base del proyecto. */
  octave: number;
  /** Si dos pasos seguidos dan la misma nota, se ligan en una nota larga. */
  tie: boolean;

  rhythmRule: RhythmRule;
  threshold: number;
  seed: number;

  params: Record<string, Param>;

  volume: number;
  pan: number;
  muted: boolean;
  solo: boolean;
}

export interface Project {
  version: 1;
  id: string;
  name: string;
  bpm: number;
  beatsPerBar: number;
  /** 0 = recto, 0.5 = swing máximo (retrasa los pasos impares de corcheas/semicorcheas). */
  swing: number;
  /** Clase de la tónica: 0 = Do ... 11 = Si. */
  root: number;
  baseOctave: number;
  scale: ScaleId;
  voices: Voice[];
  /** Compases a exportar; null = usar el ciclo total calculado. */
  exportBars: number | null;
  updatedAt: number;
}
