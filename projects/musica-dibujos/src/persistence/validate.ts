import { DEFAULT_SETTINGS, LIMITS } from '../domain/defaults'
import type { LibraryItem, LibraryKind, Project, ProjectSettings } from '../domain/types'
import { isScaleId } from '../mapping/music'

/**
 * Validación de datos que vienen de fuera (IndexedDB o un archivo importado).
 * Nunca se confía en su forma: lo que no cumple se descarta o se corrige a valores por defecto.
 */

type Rec = Record<string, unknown>

function isRecord(v: unknown): v is Rec {
  return typeof v === 'object' && v !== null && !Array.isArray(v)
}

function num(v: unknown, fallback: number, min = -Infinity, max = Infinity): number {
  return typeof v === 'number' && Number.isFinite(v) ? Math.min(max, Math.max(min, v)) : fallback
}

function str(v: unknown, fallback: string): string {
  return typeof v === 'string' && v.trim().length > 0 ? v : fallback
}

function isKind(v: unknown): v is LibraryKind {
  return v === 'sound' || v === 'rhythm' || v === 'pattern'
}

function isBlob(v: unknown): v is Blob {
  return typeof Blob !== 'undefined' && v instanceof Blob
}

const PNG_DATA_URL = /^data:image\/png;base64,[A-Za-z0-9+/=]+$/

export function isPngDataUrl(v: unknown): v is string {
  return typeof v === 'string' && PNG_DATA_URL.test(v)
}

export function parseSettings(v: unknown): ProjectSettings {
  const r = isRecord(v) ? v : {}
  const d = DEFAULT_SETTINGS
  const int = (value: unknown, fallback: number, lim: { min: number; max: number }) =>
    Math.round(num(value, fallback, lim.min, lim.max))
  return {
    bpm: num(r.bpm, d.bpm, LIMITS.bpm.min, LIMITS.bpm.max),
    beatsPerBar: int(r.beatsPerBar, d.beatsPerBar, LIMITS.beatsPerBar),
    bars: int(r.bars, d.bars, LIMITS.bars),
    loop: typeof r.loop === 'boolean' ? r.loop : d.loop,
    tuned: typeof r.tuned === 'boolean' ? r.tuned : d.tuned,
    scale: isScaleId(r.scale) ? r.scale : d.scale,
    rootMidi: int(r.rootMidi, d.rootMidi, LIMITS.rootMidi),
    octaves: int(r.octaves, d.octaves, LIMITS.octaves),
  }
}

/** Proyecto guardado en IndexedDB (la imagen es un Blob). */
export function parseProject(v: unknown): Project | null {
  if (!isRecord(v) || typeof v.id !== 'string') return null
  const now = Date.now()
  return {
    version: 2,
    id: v.id,
    name: str(v.name, 'Sin título'),
    settings: parseSettings(v.settings),
    image: isBlob(v.image) ? v.image : null,
    createdAt: num(v.createdAt, now),
    updatedAt: num(v.updatedAt, now),
  }
}

/** Datos de un elemento de librería sin la imagen, comunes a IndexedDB y al archivo JSON. */
function parseItemFields(v: Rec): Omit<LibraryItem, 'image'> | null {
  if (typeof v.id !== 'string' || !isKind(v.kind)) return null
  const width = Math.round(num(v.width, 0, 0, 10000))
  const height = Math.round(num(v.height, 0, 0, 10000))
  if (width === 0 || height === 0) return null
  return {
    version: 2,
    id: v.id,
    name: str(v.name, 'Sin nombre'),
    kind: v.kind,
    width,
    height,
    originY: Math.round(num(v.originY, 0, 0, 10000)),
    lengthBeats: num(v.lengthBeats, 1, 0.01, 128),
    createdAt: num(v.createdAt, Date.now()),
  }
}

export function parseLibraryItem(v: unknown): LibraryItem | null {
  if (!isRecord(v) || !isBlob(v.image)) return null
  const fields = parseItemFields(v)
  return fields ? { ...fields, image: v.image } : null
}

/**
 * Formato del archivo JSON exportado. Las imágenes viajan como data URL PNG para que
 * el archivo sea autocontenido.
 */
export interface ProjectFile {
  format: 'musica-dibujos'
  version: 2
  project: Omit<Project, 'image'> & { image: string | null }
  library: (Omit<LibraryItem, 'image'> & { image: string })[]
}

export type ParsedProjectFile = ProjectFile

export function parseProjectFile(text: string): ParsedProjectFile | null {
  let data: unknown
  try {
    data = JSON.parse(text)
  } catch {
    return null
  }
  if (!isRecord(data) || data.format !== 'musica-dibujos' || !isRecord(data.project)) return null
  const p = data.project
  if (typeof p.id !== 'string') return null
  const now = Date.now()
  const project: ProjectFile['project'] = {
    version: 2,
    id: p.id,
    name: str(p.name, 'Sin título'),
    settings: parseSettings(p.settings),
    image: isPngDataUrl(p.image) ? p.image : null,
    createdAt: num(p.createdAt, now),
    updatedAt: num(p.updatedAt, now),
  }
  const library: ProjectFile['library'] = []
  if (Array.isArray(data.library)) {
    for (const raw of data.library) {
      if (!isRecord(raw) || !isPngDataUrl(raw.image)) continue
      const fields = parseItemFields(raw)
      if (fields) library.push({ ...fields, image: raw.image })
    }
  }
  return { format: 'musica-dibujos', version: 2, project, library }
}
