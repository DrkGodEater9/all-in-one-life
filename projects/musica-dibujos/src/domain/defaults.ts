import type { Project, ProjectSettings } from './types'

export const DEFAULT_SETTINGS: ProjectSettings = {
  bpm: 100,
  beatsPerBar: 4,
  bars: 4,
  loop: true,
  tuned: true,
  // Con la pentatónica casi cualquier garabato suena bien: buen punto de partida.
  scale: 'pentatonic_major',
  rootMidi: 48,
  octaves: 5,
}

export const LIMITS = {
  bpm: { min: 30, max: 300 },
  bars: { min: 1, max: 16 },
  beatsPerBar: { min: 2, max: 7 },
  octaves: { min: 2, max: 7 },
  rootMidi: { min: 24, max: 60 },
} as const

export function createProject(
  id: string,
  name: string,
  now: number,
  image: Blob | null = null,
): Project {
  return {
    version: 2,
    id,
    name,
    settings: { ...DEFAULT_SETTINGS },
    image,
    createdAt: now,
    updatedAt: now,
  }
}

/** Paleta inicial al estilo de un programa de dibujo. */
export const PALETTE = [
  '#ffffff',
  '#94a3b8',
  '#475569',
  '#38bdf8',
  '#2563eb',
  '#22d3ee',
  '#a3e635',
  '#22c55e',
  '#15803d',
  '#fde047',
  '#f59e0b',
  '#f97316',
  '#ef4444',
  '#f472b6',
  '#c026d3',
  '#8b5cf6',
]
