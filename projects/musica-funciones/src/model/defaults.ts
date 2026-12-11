import type { Project, Voice } from './types';

export const newId = (): string =>
  typeof crypto !== 'undefined' && 'randomUUID' in crypto
    ? crypto.randomUUID()
    : `id-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;

export function createVoice(overrides: Partial<Voice> = {}): Voice {
  return {
    id: newId(),
    name: 'Voz',
    expression: 'sin(2*pi*t/8)',
    role: 'melody',
    instrument: 'epiano',
    domain: 'periodic',
    period: null,
    segmentEnd: 4,
    repeats: null,
    stepsPerBeat: 4,
    rangeMode: 'auto',
    yMin: -1,
    yMax: 1,
    degreeMin: 0,
    degreeMax: 9,
    octave: 0,
    tie: true,
    rhythmRule: 'boolean',
    threshold: 0,
    seed: 1,
    params: {},
    volume: 0.8,
    pan: 0,
    muted: false,
    solo: false,
    ...overrides,
  };
}

export function createProject(overrides: Partial<Project> = {}): Project {
  return {
    version: 1,
    id: newId(),
    name: 'Composición sin título',
    bpm: 110,
    beatsPerBar: 4,
    swing: 0,
    root: 9,
    baseOctave: 4,
    scale: 'pentatonic_minor',
    voices: [createVoice({ name: 'Melodía' })],
    exportBars: null,
    updatedAt: Date.now(),
    ...overrides,
  };
}
