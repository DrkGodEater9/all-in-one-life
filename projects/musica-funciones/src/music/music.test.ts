import { describe, expect, it } from 'vitest';
import { createVoice } from '../model/defaults';
import type { Voice } from '../model/types';
import { SCALES, degreeToMidi, midiToFreq, midiToName, rootToMidi } from './scales';
import {
  detectPeriodSteps,
  lcm,
  midisAtStep,
  projectCycleBeats,
  rangeOf,
  renderNotes,
  resolveVoice,
  stepEvent,
  stepTime,
  swingOffset,
  valueToDegree,
  type MusicContext,
} from './sequencer';

const C_MAJOR: MusicContext = { rootMidi: 60, scaleSteps: SCALES.major.steps, beatsPerBar: 4 };
const voice = (o: Partial<Voice>) => resolveVoice(createVoice(o), 4);

describe('escalas', () => {
  it('grado → MIDI en Do mayor, incluyendo octavas y grados negativos', () => {
    const steps = SCALES.major.steps;
    expect([0, 1, 2, 3, 4, 5, 6, 7].map((d) => degreeToMidi(d, 60, steps))).toEqual([
      60, 62, 64, 65, 67, 69, 71, 72,
    ]);
    expect(degreeToMidi(-1, 60, steps)).toBe(59);
    expect(degreeToMidi(-7, 60, steps)).toBe(48);
    expect(degreeToMidi(14, 60, steps)).toBe(84);
  });

  it('pentatónica menor de La', () => {
    const steps = SCALES.pentatonic_minor.steps;
    expect([0, 1, 2, 3, 4, 5].map((d) => degreeToMidi(d, 57, steps))).toEqual([
      57, 60, 62, 64, 67, 69,
    ]);
  });

  it('frecuencias y nombres', () => {
    expect(midiToFreq(69)).toBeCloseTo(440, 10);
    expect(midiToFreq(81)).toBeCloseTo(880, 10);
    expect(midiToName(60)).toBe('Do4');
    expect(midiToName(70)).toBe('La#4');
    expect(rootToMidi(9, 4)).toBe(69);
  });
});

describe('mapeo de valores a grados', () => {
  const v = { rangeMode: 'auto' as const, degreeMin: 0, degreeMax: 10 };

  it('normaliza el rango [y_min, y_max] a [grado_min, grado_max]', () => {
    expect(valueToDegree(-1, v, -1, 1)).toBe(0);
    expect(valueToDegree(1, v, -1, 1)).toBe(10);
    expect(valueToDegree(0, v, -1, 1)).toBe(5);
  });

  it('recorta los valores fuera de rango', () => {
    expect(valueToDegree(5, v, -1, 1)).toBe(10);
    expect(valueToDegree(-5, v, -1, 1)).toBe(0);
  });

  it('en modo directo el valor redondeado es el grado', () => {
    expect(valueToDegree(3.4, { ...v, rangeMode: 'direct' }, 0, 1)).toBe(3);
    expect(valueToDegree(-1.6, { ...v, rangeMode: 'direct' }, 0, 1)).toBe(-2);
  });

  it('rangeOf ignora NaN e infinitos y abre un rango plano', () => {
    expect(rangeOf([1, NaN, 3, Infinity, -2])).toEqual([-2, 3]);
    expect(rangeOf([2, 2, 2])).toEqual([1, 3]);
    expect(rangeOf([NaN])).toEqual([-1, 1]);
  });
});

describe('dominio: periódico y tramo en loop', () => {
  it('tramo [0, 4) con semicorcheas: x se reinicia e i cuenta las vueltas', () => {
    const v = createVoice({ domain: 'segment', segmentEnd: 4, repeats: null, stepsPerBeat: 4 });
    expect(stepTime(v, 0, null)).toMatchObject({ t: 0, x: 0, i: 0, loopStart: true });
    expect(stepTime(v, 17, null)).toMatchObject({ t: 4.25, x: 0.25, i: 1, loopStart: false });
    expect(stepTime(v, 16, null).loopStart).toBe(true);
  });

  it('con repeticiones finitas la voz calla al terminar', () => {
    const v = createVoice({ domain: 'segment', segmentEnd: 2, repeats: 2, stepsPerBeat: 1 });
    expect(stepTime(v, 3, null).active).toBe(true);
    expect(stepTime(v, 4, null).active).toBe(false);
  });

  it('modo periódico: x = t mod P', () => {
    const v = createVoice({ domain: 'periodic', stepsPerBeat: 2 });
    expect(stepTime(v, 9, 4)).toMatchObject({ t: 4.5, x: 0.5, i: 1 });
  });
});

describe('periodicidad', () => {
  it('detecta el menor periodo de una secuencia', () => {
    expect(detectPeriodSteps([1, 2, 3, 1, 2, 3, 1, 2, 3, 1], 5)).toBe(3);
    expect(detectPeriodSteps([1, 2, 3, 4, 5, 6], 3)).toBeNull();
  });

  it('detecta el periodo de sin(2πt/8) muestreado a semicorcheas: 8 pulsos', () => {
    const rv = voice({ expression: 'sin(2*pi*t/8)' });
    expect(rv.period).toBe(8);
    expect(rv.periodDetected).toBe(true);
    expect(rv.cycleBeats).toBe(8);
  });

  it('el ruido no tiene periodo', () => {
    expect(voice({ expression: 'noise(t, 3)' }).cycleBeats).toBeNull();
  });

  it('un tramo que usa i no se repite cada X, pero sí si termina', () => {
    expect(
      voice({ expression: 'x + i', domain: 'segment', segmentEnd: 4, repeats: null }).cycleBeats,
    ).toBeNull();
    expect(
      voice({ expression: 'x + i', domain: 'segment', segmentEnd: 4, repeats: 3 }).cycleBeats,
    ).toBe(12);
  });

  it('polirritmia: ciclos 3 y 4 → ciclo total de 12 pulsos (mcm)', () => {
    const a = voice({ expression: 'n mod 3 == 0', role: 'rhythm', stepsPerBeat: 1 });
    const b = voice({ expression: 'n mod 4 == 0', role: 'rhythm', stepsPerBeat: 1 });
    expect(projectCycleBeats([a, b])).toBe(12);
    expect(lcm(3, 4)).toBe(12);
  });

  it('mute y solo cuentan para el ciclo total', () => {
    const a = voice({ expression: 'n mod 3 == 0', role: 'rhythm', stepsPerBeat: 1 });
    const b = voice({ expression: 'n mod 4 == 0', role: 'rhythm', stepsPerBeat: 1, solo: true });
    expect(projectCycleBeats([a, b])).toBe(4);
  });

  it('rango automático sale de muestrear un ciclo', () => {
    const rv = voice({ expression: '3*sin(2*pi*t/4) + 1' });
    expect(rv.yMin).toBeCloseTo(-2, 6);
    expect(rv.yMax).toBeCloseTo(4, 6);
  });

  it('fórmula inválida: voz muda con el error', () => {
    const rv = voice({ expression: 'sin(' });
    expect(rv.fn).toBeNull();
    expect(rv.error?.message).toBeTruthy();
    expect(stepEvent(rv, C_MAJOR, 0)).toBeNull();
  });
});

describe('melodía: notas y ligaduras', () => {
  it('modo directo t mod 8 a negras sube la escala de Do mayor', () => {
    const rv = voice({ expression: 't mod 8', rangeMode: 'direct', stepsPerBeat: 1 });
    const midis = [0, 1, 2, 3].map((n) => midisAtStep(rv, C_MAJOR, n)?.[0]);
    expect(midis).toEqual([60, 62, 64, 65]);
  });

  it('liga notas repetidas en una sola nota larga', () => {
    const rv = voice({ expression: 'floor(t)', rangeMode: 'direct', stepsPerBeat: 4, tie: true });
    expect(stepEvent(rv, C_MAJOR, 0)).toEqual({
      kind: 'note',
      midis: [60],
      steps: 4,
      velocity: 0.8,
    });
    expect(stepEvent(rv, C_MAJOR, 1)).toBeNull(); // cubierto por la ligadura
    expect(stepEvent(rv, C_MAJOR, 4)).toMatchObject({ midis: [62], steps: 4 });
  });

  it('sin ligar, cada paso vuelve a atacar', () => {
    const rv = voice({ expression: '0', rangeMode: 'direct', stepsPerBeat: 2, tie: false });
    expect(stepEvent(rv, C_MAJOR, 1)).toMatchObject({ kind: 'note', steps: 1 });
  });

  it('una ligadura no dura más de un compás', () => {
    const rv = voice({ expression: '0', rangeMode: 'direct', stepsPerBeat: 1, tie: true });
    expect(stepEvent(rv, C_MAJOR, 0)).toMatchObject({ steps: 4 });
    expect(stepEvent(rv, C_MAJOR, 4)).toBeNull();
  });

  it('acordes: tríada sobre el grado', () => {
    const rv = voice({ expression: '3', role: 'chords', rangeMode: 'direct', stepsPerBeat: 1 });
    expect(midisAtStep(rv, C_MAJOR, 0)).toEqual([65, 69, 72]); // Fa - La - Do (IV)
  });

  it('la octava de la voz desplaza 12 semitonos', () => {
    const rv = voice({ expression: '0', rangeMode: 'direct', octave: -1 });
    expect(midisAtStep(rv, C_MAJOR, 0)).toEqual([48]);
  });

  it('valores no finitos producen silencio', () => {
    const rv = voice({ expression: '1/(t-1)', rangeMode: 'direct', stepsPerBeat: 1 });
    expect(midisAtStep(rv, C_MAJOR, 1)).toBeNull();
  });

  it('usa los parámetros de la voz', () => {
    const rv = voice({
      expression: 'a',
      rangeMode: 'direct',
      params: { a: { value: 2, min: 0, max: 4 } },
    });
    expect(midisAtStep(rv, C_MAJOR, 0)).toEqual([64]);
  });
});

describe('ritmo: reglas', () => {
  const hits = (o: Partial<Voice>, count = 8) => {
    const rv = voice({ role: 'rhythm', stepsPerBeat: 1, ...o });
    return Array.from({ length: count }, (_, n) => (stepEvent(rv, C_MAJOR, n) ? 'x' : '.')).join(
      '',
    );
  };

  it('booleana', () => {
    expect(hits({ expression: 'n mod 4 == 0', rhythmRule: 'boolean' })).toBe('x...x...');
    expect(hits({ expression: 'euclid(n, 3, 8)', rhythmRule: 'boolean' })).toBe('x..x..x.');
  });

  it('umbral', () => {
    expect(hits({ expression: 'n mod 4', rhythmRule: 'threshold', threshold: 1.5 })).toBe(
      '..xx..xx',
    );
  });

  it('cruce por cero ascendente: un golpe por ciclo', () => {
    expect(hits({ expression: 'sin(2*pi*(n+0.5)/4)', rhythmRule: 'zeroCross' })).toBe('....x...');
  });

  it('cambio de valor entero', () => {
    expect(hits({ expression: 'n/3', rhythmRule: 'intChange' }, 9)).toBe('...x..x..');
  });

  it('probabilidad: 0 nunca suena, 1 siempre, y es reproducible', () => {
    expect(hits({ expression: '0', rhythmRule: 'probability' })).toBe('........');
    expect(hits({ expression: '1', rhythmRule: 'probability' })).toBe('xxxxxxxx');
    const a = hits({ expression: '0.5', rhythmRule: 'probability', seed: 9 }, 32);
    expect(hits({ expression: '0.5', rhythmRule: 'probability', seed: 9 }, 32)).toBe(a);
  });
});

describe('tiempo y render', () => {
  it('swing retrasa solo los pasos impares de corcheas y semicorcheas', () => {
    expect(swingOffset(1, 4, 0.2)).toBeCloseTo(0.05, 10);
    expect(swingOffset(2, 4, 0.2)).toBe(0);
    expect(swingOffset(1, 3, 0.2)).toBe(0);
  });

  it('renderNotes ubica las notas en pulsos y respeta mute', () => {
    const a = voice({ expression: 'floor(t) mod 2', rangeMode: 'direct', stepsPerBeat: 2 });
    const b = voice({ expression: '1', role: 'rhythm', stepsPerBeat: 1, muted: true });
    const notes = renderNotes([a, b], C_MAJOR, 0, 4);
    expect(notes.map((n) => [n.startBeat, n.durationBeats, n.midis[0]])).toEqual([
      [0, 1, 60],
      [1, 1, 62],
      [2, 1, 60],
      [3, 1, 62],
    ]);
  });

  it('las notas no pasan del final del render', () => {
    const a = voice({ expression: '0', rangeMode: 'direct', stepsPerBeat: 1 });
    const notes = renderNotes([a], C_MAJOR, 0, 2);
    expect(notes).toHaveLength(1);
    expect(notes[0]?.durationBeats).toBe(2);
  });
});

describe('estado resuelto', () => {
  it('reutiliza voces sin cambios y mantiene la última versión válida', async () => {
    const { nextResolvedState } = await import('./resolveState');
    const a = createVoice({ expression: 'sin(t)' });
    const b = createVoice({ expression: 't mod 4' });
    const s1 = nextResolvedState(null, [a, b], 4);
    const broken = { ...b, expression: 't mod', volume: 0.3 };
    const s2 = nextResolvedState(s1, [a, broken], 4);
    expect(s2.resolved[0]).toBe(s1.resolved[0]);
    expect(s2.resolved[1]?.fn).toBeNull();
    expect(s2.playable[1]?.fn).toBe(s1.resolved[1]?.fn);
    expect(s2.playable[1]?.voice.volume).toBe(0.3);
  });
});
