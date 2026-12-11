import type { ScaleId } from '../mapping/music'

/** Timbre que el escáner asigna a un píxel según su color. */
export type TimbreId = 'sine' | 'soft' | 'bright' | 'noise'

export interface ProjectSettings {
  bpm: number
  beatsPerBar: number
  bars: number
  loop: boolean
  /** Si es verdadero, cada fila suena en la nota de la escala más cercana. */
  tuned: boolean
  scale: ScaleId
  /** Nota MIDI más grave del lienzo; también es la tónica de la escala. */
  rootMidi: number
  octaves: number
}

/** Un proyecto es un dibujo (imagen PNG) más la configuración musical con que se escucha. */
export interface Project {
  version: 2
  id: string
  name: string
  settings: ProjectSettings
  /** Imagen del lienzo en PNG con transparencia. `null` si está vacío. */
  image: Blob | null
  createdAt: number
  updatedAt: number
}

export type LibraryKind = 'sound' | 'rhythm' | 'pattern'

/** Recorte reutilizable del lienzo: se estampa como un sello. */
export interface LibraryItem {
  version: 2
  id: string
  name: string
  kind: LibraryKind
  /** Tamaño del recorte en píxeles del lienzo. */
  width: number
  height: number
  /** Fila superior donde se recortó; se usa para escucharlo con la misma altura. */
  originY: number
  /** Duración musical del recorte en el momento de guardarlo. */
  lengthBeats: number
  image: Blob
  createdAt: number
}

export const LIBRARY_KIND_LABELS: Record<LibraryKind, string> = {
  sound: 'Sonido',
  rhythm: 'Ritmo',
  pattern: 'Patrón',
}

export const TIMBRES: Record<TimbreId, { label: string; colors: string; hint: string }> = {
  sine: {
    label: 'Puro',
    colors: 'azules, cian, grises y blanco',
    hint: 'Onda senoidal, tono limpio',
  },
  soft: { label: 'Suave', colors: 'verdes', hint: 'Onda triangular, cálida' },
  bright: {
    label: 'Brillante',
    colors: 'rojos, rosados y violetas',
    hint: 'Diente de sierra, áspero',
  },
  noise: { label: 'Ruido', colors: 'naranjas y amarillos', hint: 'Banda de ruido, percusivo' },
}
