import { compileExpression, hash01, type CompiledFn } from '../expr';
import type { Project, Voice } from '../model/types';
import { SCALES, degreeToMidi, rootToMidi, triadDegrees } from './scales';

/**
 * Rejilla interna del reloj: 24 ticks por pulso. Es el mcm de todas las resoluciones admitidas
 * (1, 2, 3, 4, 6, 8 pasos por pulso), así tresillos y semicorcheas conviven sin desfasarse.
 */
export const TICKS_PER_BEAT = 24;

/** Ventana máxima (en pulsos) en la que se busca el periodo de una función. */
export const MAX_DETECT_BEATS = 64;
/** Límite para el ciclo total del proyecto (mcm de los ciclos de cada voz). */
export const MAX_PROJECT_CYCLE_BEATS = 256;

/** Una voz con su fórmula compilada y sus valores automáticos ya calculados. */
export interface ResolvedVoice {
  voice: Voice;
  fn: CompiledFn | null;
  error: { message: string; position: number } | null;
  /** Parámetros libres que aparecen en la fórmula. */
  paramNames: string[];
  /** Periodo efectivo en pulsos (modo periódico); null si no se declaró ni se detectó. */
  period: number | null;
  periodDetected: boolean;
  /** Rango de entrada efectivo usado para normalizar. */
  yMin: number;
  yMax: number;
  /** Cada cuántos pulsos se repite exactamente lo que suena; null si no se repite en la ventana. */
  cycleBeats: number | null;
  /** Duración total si la voz termina (tramo con repeticiones finitas). */
  endBeat: number | null;
}

export interface MusicContext {
  rootMidi: number;
  scaleSteps: readonly number[];
  beatsPerBar: number;
}

export type StepEvent =
  | { kind: 'note'; midis: number[]; steps: number; velocity: number }
  | { kind: 'hit'; velocity: number };

export interface StepTime {
  /** Tiempo global en pulsos. */
  t: number;
  /** Tiempo local (dentro del tramo o del periodo). */
  x: number;
  /** Número de repetición. */
  i: number;
  /** false si la voz ya agotó sus repeticiones. */
  active: boolean;
  /** true en el primer paso de cada vuelta del tramo (fuerza a re-atacar la nota). */
  loopStart: boolean;
}

const EPS = 1e-9;
const clamp = (v: number, lo: number, hi: number) => Math.min(Math.max(v, lo), hi);

export const projectContext = (project: Project): MusicContext => ({
  rootMidi: rootToMidi(project.root, project.baseOctave),
  scaleSteps: SCALES[project.scale].steps,
  beatsPerBar: project.beatsPerBar,
});

/** Calcula t, x, i para el paso n de una voz según su dominio (periódico o tramo en loop). */
export function stepTime(voice: Voice, n: number, period: number | null): StepTime {
  const t = n / voice.stepsPerBeat;
  if (voice.domain === 'segment' && voice.segmentEnd > 0) {
    const X = voice.segmentEnd;
    const i = Math.floor(t / X + EPS);
    const x = Math.max(0, t - i * X);
    const active = voice.repeats === null || i < voice.repeats;
    return { t, x, i, active, loopStart: x < EPS };
  }
  if (period !== null && period > 0) {
    const i = Math.floor(t / period + EPS);
    // Evaluar con x = t mod P mantiene los números pequeños aunque la música dure horas.
    return { t, x: Math.max(0, t - i * period), i, active: true, loopStart: false };
  }
  return { t, x: t, i: 0, active: true, loopStart: false };
}

const paramScope = (voice: Voice): Record<string, number> => {
  const scope: Record<string, number> = {};
  for (const [name, p] of Object.entries(voice.params)) scope[name] = p.value;
  return scope;
};

/** Evalúa la función de la voz en el paso n. Devuelve NaN si no suena (inválida o fuera de rango). */
export function evaluateStep(rv: ResolvedVoice, n: number, params = paramScope(rv.voice)): number {
  if (!rv.fn || n < 0) return NaN;
  const st = stepTime(rv.voice, n, rv.period);
  if (!st.active) return NaN;
  const y = rv.fn({ ...params, t: st.t, x: st.x, i: st.i, n });
  return Number.isFinite(y) ? y : NaN;
}

/** Normaliza un valor y a un grado de escala según el modo de rango de la voz. */
export function valueToDegree(
  y: number,
  voice: Pick<Voice, 'rangeMode' | 'degreeMin' | 'degreeMax'>,
  yMin: number,
  yMax: number,
): number {
  if (voice.rangeMode === 'direct') return Math.round(y);
  const span = yMax - yMin;
  const u = span > EPS ? clamp((y - yMin) / span, 0, 1) : 0;
  return voice.degreeMin + Math.round(u * (voice.degreeMax - voice.degreeMin));
}

/** Notas MIDI que produce el paso n (una para melodía, tres para acordes), o null si calla. */
export function midisAtStep(
  rv: ResolvedVoice,
  ctx: MusicContext,
  n: number,
  params?: Record<string, number>,
): number[] | null {
  const y = evaluateStep(rv, n, params);
  if (Number.isNaN(y)) return null;
  const degree = valueToDegree(y, rv.voice, rv.yMin, rv.yMax);
  const root = ctx.rootMidi + 12 * rv.voice.octave;
  const degrees = rv.voice.role === 'chords' ? triadDegrees(degree) : [degree];
  const midis = degrees.map((d) => degreeToMidi(d, root, ctx.scaleSteps));
  // Fuera del rango MIDI no se puede tocar ni exportar.
  return midis.every((m) => m >= 0 && m <= 127) ? midis : null;
}

const sameNotes = (a: number[] | null, b: number[] | null) =>
  a !== null && b !== null && a.length === b.length && a.every((m, k) => m === b[k]);

/** Decide si un paso de ritmo lleva golpe, según la regla elegida. */
export function isHit(rv: ResolvedVoice, n: number, y: number, prevY: number): boolean {
  const { rhythmRule, threshold, seed } = rv.voice;
  switch (rhythmRule) {
    case 'threshold':
      return y > threshold;
    case 'zeroCross':
      return !Number.isNaN(prevY) && prevY <= 0 && y > 0;
    case 'intChange':
      return !Number.isNaN(prevY) && Math.floor(y + EPS) !== Math.floor(prevY + EPS);
    case 'probability':
      return hash01(n, seed) < clamp(y, 0, 1);
    case 'boolean':
      return Math.abs(y) > EPS;
  }
}

/**
 * Evento del paso n de una voz. Es una función pura: no guarda estado entre llamadas, así que el
 * motor en vivo, la exportación MIDI y la WAV producen exactamente las mismas notas.
 *
 * - Melodía/acordes: si la nota es igual a la del paso anterior y la voz liga, el paso no produce
 *   evento (la nota anterior ya lo cubre); si no, devuelve la nota con su duración en pasos.
 * - Ritmo: un golpe o nada.
 */
export function stepEvent(rv: ResolvedVoice, ctx: MusicContext, n: number): StepEvent | null {
  const params = paramScope(rv.voice);
  if (rv.voice.role === 'rhythm') {
    const y = evaluateStep(rv, n, params);
    if (Number.isNaN(y)) return null;
    const prevY = evaluateStep(rv, n - 1, params);
    if (!isHit(rv, n, y, prevY)) return null;
    const velocity = 0.5 + 0.5 * Math.min(1, Math.abs(y));
    return { kind: 'hit', velocity };
  }

  const current = midisAtStep(rv, ctx, n, params);
  if (!current) return null;
  const { tie, stepsPerBeat } = rv.voice;
  const isLoopStart = (k: number) => stepTime(rv.voice, k, rv.period).loopStart;
  if (tie && n > 0 && !isLoopStart(n) && sameNotes(current, midisAtStep(rv, ctx, n - 1, params))) {
    return null;
  }
  let steps = 1;
  if (tie) {
    // Una nota ligada dura como mucho un compás; después se vuelve a atacar.
    const maxSteps = stepsPerBeat * ctx.beatsPerBar;
    while (
      steps < maxSteps &&
      !isLoopStart(n + steps) &&
      sameNotes(current, midisAtStep(rv, ctx, n + steps, params))
    ) {
      steps++;
    }
  }
  return { kind: 'note', midis: current, steps, velocity: 0.8 };
}

/** Desplazamiento de swing (en pulsos) para el paso n: retrasa los pasos impares. */
export function swingOffset(n: number, stepsPerBeat: number, swing: number): number {
  if (swing <= 0 || (stepsPerBeat !== 2 && stepsPerBeat !== 4)) return 0;
  return n % 2 === 1 ? (clamp(swing, 0, 0.5) * 1) / stepsPerBeat : 0;
}

const approxEqual = (a: number, b: number) =>
  (Number.isNaN(a) && Number.isNaN(b)) || Math.abs(a - b) <= 1e-7 * Math.max(1, Math.abs(a));

/**
 * Busca el menor periodo (en pasos) de una secuencia de valores. Exige que se repita en toda la
 * muestra, que tiene al menos dos ciclos del periodo candidato.
 */
export function detectPeriodSteps(values: readonly number[], maxPeriod: number): number | null {
  const len = values.length;
  for (let p = 1; p <= Math.min(maxPeriod, Math.floor(len / 2)); p++) {
    let ok = true;
    for (let k = 0; k + p < len; k++) {
      if (!approxEqual(values[k] as number, values[k + p] as number)) {
        ok = false;
        break;
      }
    }
    if (ok) return p;
  }
  return null;
}

/** Valores de la voz en los primeros `count` pasos, con un periodo dado (o ninguno). */
function sampleSteps(rv: ResolvedVoice, count: number): number[] {
  const params = paramScope(rv.voice);
  return Array.from({ length: count }, (_, n) => evaluateStep(rv, n, params));
}

/** Rango [min, max] de los valores finitos; si todos son iguales, abre ±1 alrededor. */
export function rangeOf(values: readonly number[]): [number, number] {
  let lo = Infinity;
  let hi = -Infinity;
  for (const v of values) {
    if (Number.isFinite(v)) {
      lo = Math.min(lo, v);
      hi = Math.max(hi, v);
    }
  }
  if (lo === Infinity) return [-1, 1];
  return hi - lo > EPS ? [lo, hi] : [lo - 1, lo + 1];
}

const gcd = (a: number, b: number): number => (b === 0 ? a : gcd(b, a % b));
export const lcm = (a: number, b: number): number => (a / gcd(a, b)) * b;

/**
 * Compila la fórmula y calcula todo lo automático de una voz: periodo, rango y ciclo.
 * Se ejecuta al editar, nunca dentro del reloj de audio.
 */
export function resolveVoice(voice: Voice, beatsPerBar: number): ResolvedVoice {
  const compiled = compileExpression(voice.expression);
  const base: ResolvedVoice = {
    voice,
    fn: compiled.ok ? compiled.fn : null,
    error: compiled.ok ? null : { message: compiled.message, position: compiled.position },
    paramNames: compiled.ok ? compiled.params : [],
    period: null,
    periodDetected: false,
    yMin: voice.yMin,
    yMax: voice.yMax,
    cycleBeats: null,
    endBeat: null,
  };
  if (!base.fn) return base;

  const spb = voice.stepsPerBeat;
  const maxSteps = MAX_DETECT_BEATS * spb;

  // 1. Periodo (solo modo periódico): declarado o detectado sobre la rejilla de pasos.
  if (voice.domain === 'periodic') {
    if (voice.period !== null && voice.period > 0) {
      base.period = voice.period;
    } else {
      const p = detectPeriodSteps(sampleSteps(base, maxSteps * 2), maxSteps);
      if (p !== null) {
        base.period = p / spb;
        base.periodDetected = true;
      }
    }
  } else if (voice.repeats !== null) {
    base.endBeat = voice.segmentEnd * voice.repeats;
  }

  // 2. Rango automático: se muestrea lo que de verdad va a sonar.
  if (voice.rangeMode === 'auto') {
    let spanBeats: number;
    if (voice.domain === 'segment') {
      spanBeats = voice.segmentEnd * Math.min(voice.repeats ?? 4, 4);
    } else {
      spanBeats = base.period ?? beatsPerBar * 4;
    }
    const count = Math.max(1, Math.min(Math.ceil(spanBeats * spb), maxSteps * 2));
    [base.yMin, base.yMax] = rangeOf(sampleSteps(base, count));
  }

  // 3. Ciclo: cada cuánto se repite exactamente la secuencia de valores.
  if (base.endBeat !== null) {
    base.cycleBeats = base.endBeat;
  } else {
    const p = detectPeriodSteps(sampleSteps(base, maxSteps * 2), maxSteps);
    base.cycleBeats = p === null ? null : p / spb;
  }
  return base;
}

/** ¿Debe sonar esta voz, teniendo en cuenta mute y solo? */
export const isAudible = (voice: Voice, anySolo: boolean): boolean =>
  !voice.muted && (!anySolo || voice.solo);

/**
 * Ciclo total del proyecto en pulsos: mcm de los ciclos de las voces que suenan.
 * Devuelve null si alguna voz no se repite o si el ciclo supera el límite.
 */
export function projectCycleBeats(voices: readonly ResolvedVoice[]): number | null {
  const anySolo = voices.some((rv) => rv.voice.solo);
  let ticks = 1;
  let any = false;
  for (const rv of voices) {
    if (!rv.fn || !isAudible(rv.voice, anySolo)) continue;
    if (rv.cycleBeats === null) return null;
    any = true;
    const voiceTicks = Math.max(1, Math.round(rv.cycleBeats * TICKS_PER_BEAT));
    ticks = lcm(ticks, voiceTicks);
    if (ticks > MAX_PROJECT_CYCLE_BEATS * TICKS_PER_BEAT) return null;
  }
  return any ? ticks / TICKS_PER_BEAT : null;
}

/** Una nota ya ubicada en el tiempo (en pulsos), lista para sonar o exportar. */
export interface TimedNote {
  voiceIndex: number;
  startBeat: number;
  durationBeats: number;
  midis: number[];
  velocity: number;
  /** true si es un golpe de percusión (ritmo). */
  hit: boolean;
}

/** Recorre todas las voces audibles durante `totalBeats` pulsos y devuelve sus notas. */
export function renderNotes(
  voices: readonly ResolvedVoice[],
  ctx: MusicContext,
  swing: number,
  totalBeats: number,
): TimedNote[] {
  const notes: TimedNote[] = [];
  const anySolo = voices.some((rv) => rv.voice.solo);
  voices.forEach((rv, voiceIndex) => {
    if (!rv.fn || !isAudible(rv.voice, anySolo)) return;
    const spb = rv.voice.stepsPerBeat;
    const steps = Math.round(totalBeats * spb);
    for (let n = 0; n < steps; n++) {
      const ev = stepEvent(rv, ctx, n);
      if (!ev) continue;
      const startBeat = n / spb + swingOffset(n, spb, swing);
      if (ev.kind === 'hit') {
        notes.push({
          voiceIndex,
          startBeat,
          durationBeats: 1 / spb,
          midis: [],
          velocity: ev.velocity,
          hit: true,
        });
      } else {
        const durationBeats = Math.min(ev.steps / spb, totalBeats - startBeat);
        notes.push({
          voiceIndex,
          startBeat,
          durationBeats,
          midis: ev.midis,
          velocity: ev.velocity,
          hit: false,
        });
      }
    }
  });
  return notes.sort((a, b) => a.startBeat - b.startBeat);
}

/** Compases a exportar: los pedidos, el ciclo total redondeado a compases, o 4 por defecto. */
export function exportLengthBars(project: Project, voices: readonly ResolvedVoice[]): number {
  if (project.exportBars !== null && project.exportBars > 0) return project.exportBars;
  const cycle = projectCycleBeats(voices);
  if (cycle === null) return 8;
  return Math.max(1, Math.min(64, Math.ceil(cycle / project.beatsPerBar)));
}
