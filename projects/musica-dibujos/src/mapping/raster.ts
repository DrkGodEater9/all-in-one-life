import type { TimbreId } from '../domain/types'
import type { Bands } from './bands'
import { perceptualAmplitude } from './intensity'

/** Tamaño del lienzo en píxeles. La imagen completa dura un loop. */
export const PAINT_WIDTH = 1200
export const PAINT_HEIGHT = 480

/** Cada celda del raster de audio agrupa CELL x CELL píxeles. */
export const CELL = 2
export const RASTER_COLUMNS = PAINT_WIDTH / CELL
export const RASTER_ROWS = PAINT_HEIGHT / CELL

export const TIMBRE_CODE: Record<TimbreId, number> = { sine: 0, soft: 1, bright: 2, noise: 3 }

/** Lo mínimo de un `ImageData`: permite probar el mapeo sin navegador. */
export interface PixelImage {
  width: number
  height: number
  data: Uint8ClampedArray
}

/**
 * Timbre según el tono (hue) del color. Los colores poco saturados (grises, blanco)
 * suenan puros; el resto se reparte por zonas del círculo cromático.
 */
export function timbreFromColor(r: number, g: number, b: number): number {
  const max = Math.max(r, g, b)
  const min = Math.min(r, g, b)
  if (max === 0 || (max - min) / max < 0.25) return TIMBRE_CODE.sine
  const d = max - min
  let hue: number
  if (max === r) hue = ((g - b) / d) % 6
  else if (max === g) hue = (b - r) / d + 2
  else hue = (r - g) / d + 4
  hue *= 60
  if (hue < 0) hue += 360
  if (hue >= 20 && hue < 70) return TIMBRE_CODE.noise
  if (hue >= 70 && hue < 170) return TIMBRE_CODE.soft
  if (hue >= 170 && hue < 260) return TIMBRE_CODE.sine
  return TIMBRE_CODE.bright
}

/**
 * Amplitud de un píxel: brillo (valor máximo de los canales) por opacidad, con curva
 * perceptual. El negro y lo transparente son silencio, como en el sintetizador ANS.
 */
export function pixelAmplitude(r: number, g: number, b: number, a: number): number {
  return perceptualAmplitude((Math.max(r, g, b) / 255) * (a / 255))
}

/**
 * Matriz de amplitudes en orden columna-mayor (`x * rows + y`): el escáner lee una columna
 * completa por vez, así que guardar las columnas contiguas hace la lectura más rápida.
 */
export interface Raster {
  columns: number
  rows: number
  amp: Float32Array
  timbre: Uint8Array
}

/**
 * Reduce la imagen a celdas de `cell` x `cell` píxeles. En cada celda gana el píxel más
 * intenso: promediar haría desaparecer los trazos finos.
 */
export function imageToRaster(img: PixelImage, cell = CELL): Raster {
  const columns = Math.ceil(img.width / cell)
  const rows = Math.ceil(img.height / cell)
  const amp = new Float32Array(columns * rows)
  const timbre = new Uint8Array(columns * rows)
  const { data, width, height } = img
  for (let y = 0; y < height; y++) {
    const row = Math.floor(y / cell)
    for (let x = 0; x < width; x++) {
      const i = (y * width + x) * 4
      const a = data[i + 3]
      if (a === 0) continue
      const r = data[i]
      const g = data[i + 1]
      const b = data[i + 2]
      const v = pixelAmplitude(r, g, b, a)
      if (v === 0) continue
      const k = Math.floor(x / cell) * rows + row
      if (v > amp[k]) {
        amp[k] = v
        timbre[k] = timbreFromColor(r, g, b)
      }
    }
  }
  return { columns, rows, amp, timbre }
}

/** Imagen lista para el motor de audio: una amplitud y un timbre por (columna, banda). */
export interface BandImage {
  columns: number
  bands: number
  amp: Float32Array
  timbre: Uint8Array
}

/**
 * Agrupa las filas del raster en bandas de audio. Dentro de una banda gana la fila más intensa:
 * sumar varias filas de la misma frecuencia con fases distintas produciría cancelaciones.
 */
export function foldToBands(r: Raster, bands: Pick<Bands, 'rowToBand' | 'freqs'>): BandImage {
  const B = bands.freqs.length
  const amp = new Float32Array(r.columns * B)
  const timbre = new Uint8Array(r.columns * B)
  const rows = Math.min(r.rows, bands.rowToBand.length)
  for (let x = 0; x < r.columns; x++) {
    const src = x * r.rows
    const dst = x * B
    for (let y = 0; y < rows; y++) {
      const a = r.amp[src + y]
      if (a === 0) continue
      const i = dst + bands.rowToBand[y]
      if (a > amp[i]) {
        amp[i] = a
        timbre[i] = r.timbre[src + y]
      }
    }
  }
  return { columns: r.columns, bands: B, amp, timbre }
}
