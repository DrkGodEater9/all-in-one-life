import { MAX_EXPRESSION_LENGTH, MAX_PARAMS } from '../expr';
import { isScaleId } from '../music/scales';
import { createProject, createVoice, newId } from './defaults';
import {
  INSTRUMENT_IDS,
  STEPS_PER_BEAT_OPTIONS,
  type Param,
  type Project,
  type Voice,
} from './types';

export const LIMITS = {
  bpm: [20, 300],
  beatsPerBar: [1, 16],
  swing: [0, 0.5],
  baseOctave: [1, 7],
  voiceOctave: [-3, 3],
  degree: [-28, 42],
  segmentEnd: [0.25, 64],
  period: [0.25, 64],
  repeats: [1, 999],
  voices: 16,
  exportBars: [1, 64],
} as const;

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => typeof v === 'object' && v !== null && !Array.isArray(v);

const num = (v: unknown, fallback: number, [lo, hi]: readonly [number, number]): number =>
  typeof v === 'number' && Number.isFinite(v) ? Math.min(Math.max(v, lo), hi) : fallback;

const int = (v: unknown, fallback: number, range: readonly [number, number]): number =>
  Math.round(num(v, fallback, range));

const str = (v: unknown, fallback: string, maxLen = 80): string =>
  typeof v === 'string' ? v.slice(0, maxLen) : fallback;

const bool = (v: unknown, fallback: boolean): boolean => (typeof v === 'boolean' ? v : fallback);

function oneOf<T extends string | number>(v: unknown, options: readonly T[], fallback: T): T {
  return options.includes(v as T) ? (v as T) : fallback;
}

const IDENT = /^[A-Za-z_][A-Za-z0-9_]*$/;

function sanitizeParams(v: unknown): Record<string, Param> {
  const out: Record<string, Param> = {};
  if (!isObj(v)) return out;
  for (const [name, raw] of Object.entries(v).slice(0, MAX_PARAMS)) {
    if (!IDENT.test(name) || !isObj(raw)) continue;
    const min = num(raw.min, 0, [-1e6, 1e6]);
    const max = num(raw.max, Math.max(min + 1, 1), [min + 1e-6, 1e6]);
    out[name] = { min, max, value: num(raw.value, min, [min, max]) };
  }
  return out;
}

/** Convierte datos desconocidos (JSON importado o guardado) en una voz válida, con valores por defecto. */
export function sanitizeVoice(v: unknown): Voice {
  const d = createVoice();
  if (!isObj(v)) return d;
  const yMin = num(v.yMin, d.yMin, [-1e6, 1e6]);
  const degreeMin = int(v.degreeMin, d.degreeMin, LIMITS.degree);
  return {
    id: typeof v.id === 'string' && v.id.length > 0 ? v.id.slice(0, 64) : newId(),
    name: str(v.name, d.name, 40),
    expression: str(v.expression, d.expression, MAX_EXPRESSION_LENGTH),
    role: oneOf(v.role, ['melody', 'chords', 'rhythm'] as const, d.role),
    instrument: oneOf(v.instrument, INSTRUMENT_IDS, d.instrument),
    domain: oneOf(v.domain, ['periodic', 'segment'] as const, d.domain),
    period: v.period == null ? null : num(v.period, 4, LIMITS.period),
    segmentEnd: num(v.segmentEnd, d.segmentEnd, LIMITS.segmentEnd),
    repeats: v.repeats == null ? null : int(v.repeats, 4, LIMITS.repeats),
    stepsPerBeat: oneOf(v.stepsPerBeat, STEPS_PER_BEAT_OPTIONS, d.stepsPerBeat),
    rangeMode: oneOf(v.rangeMode, ['auto', 'manual', 'direct'] as const, d.rangeMode),
    yMin,
    yMax: num(v.yMax, Math.max(d.yMax, yMin + 1), [yMin + 1e-6, 1e6]),
    degreeMin,
    degreeMax: int(v.degreeMax, Math.max(d.degreeMax, degreeMin), [degreeMin, LIMITS.degree[1]]),
    octave: int(v.octave, d.octave, LIMITS.voiceOctave),
    tie: bool(v.tie, d.tie),
    rhythmRule: oneOf(
      v.rhythmRule,
      ['threshold', 'zeroCross', 'intChange', 'probability', 'boolean'] as const,
      d.rhythmRule,
    ),
    threshold: num(v.threshold, d.threshold, [-1e6, 1e6]),
    seed: int(v.seed, d.seed, [0, 1e6]),
    params: sanitizeParams(v.params),
    volume: num(v.volume, d.volume, [0, 1]),
    pan: num(v.pan, d.pan, [-1, 1]),
    muted: bool(v.muted, d.muted),
    solo: bool(v.solo, d.solo),
  };
}

/**
 * Valida un proyecto leído de un archivo o del almacenamiento. Nunca confía en la forma de los
 * datos: todo campo ausente o fuera de rango se reemplaza por un valor por defecto.
 * Devuelve null si los datos no parecen un proyecto de esta app.
 */
export function sanitizeProject(v: unknown): Project | null {
  if (!isObj(v) || v.version !== 1 || !Array.isArray(v.voices)) return null;
  const d = createProject({ voices: [] });
  return {
    version: 1,
    id: typeof v.id === 'string' && v.id.length > 0 ? v.id.slice(0, 64) : newId(),
    name: str(v.name, d.name, 80),
    bpm: num(v.bpm, d.bpm, LIMITS.bpm),
    beatsPerBar: int(v.beatsPerBar, d.beatsPerBar, LIMITS.beatsPerBar),
    swing: num(v.swing, d.swing, LIMITS.swing),
    root: int(v.root, d.root, [0, 11]),
    baseOctave: int(v.baseOctave, d.baseOctave, LIMITS.baseOctave),
    scale: isScaleId(v.scale) ? v.scale : d.scale,
    voices: v.voices.slice(0, LIMITS.voices).map(sanitizeVoice),
    exportBars: v.exportBars == null ? null : int(v.exportBars, 8, LIMITS.exportBars),
    updatedAt: num(v.updatedAt, Date.now(), [0, Number.MAX_SAFE_INTEGER]),
  };
}
