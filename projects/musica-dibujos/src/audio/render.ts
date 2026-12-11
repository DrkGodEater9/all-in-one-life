import type { ProjectSettings } from '../domain/types'
import { buildBands } from '../mapping/bands'
import { foldToBands, imageToRaster } from '../mapping/raster'
import type { PixelImage } from '../mapping/raster'
import { ScannerCore } from './dsp/scanner-core'

const BLOCK = 128

export interface RenderedAudio {
  left: Float32Array<ArrayBuffer>
  right: Float32Array<ArrayBuffer>
  sampleRate: number
}

/**
 * Renderiza una imagen sin tiempo real con el mismo motor que suena en el AudioWorklet,
 * así el archivo exportado suena idéntico a lo que se escucha en la app.
 * La imagen completa dura `seconds`.
 */
export function renderImage(
  img: PixelImage,
  settings: ProjectSettings,
  seconds: number,
  options: { sampleRate?: number; repeats?: number; volume?: number } = {},
): RenderedAudio {
  const sampleRate = options.sampleRate ?? 44100
  const repeats = Math.max(1, Math.floor(options.repeats ?? 1))
  const raster = imageToRaster(img)
  const bands = buildBands(raster.rows, settings)
  const image = foldToBands(raster, bands)

  const core = new ScannerCore(sampleRate)
  core.configure(image.columns, bands.freqs)
  core.setImage(image.amp, image.timbre)
  core.setLoop(seconds, true)
  core.setVolume(options.volume ?? 0.8)
  core.setPlaying(true)

  const total = Math.round(seconds * sampleRate) * repeats
  const left = new Float32Array(total)
  const right = new Float32Array(total)
  const blockL = new Float32Array(BLOCK)
  const blockR = new Float32Array(BLOCK)
  for (let offset = 0; offset < total; offset += BLOCK) {
    core.process(blockL, blockR)
    const count = Math.min(BLOCK, total - offset)
    left.set(count === BLOCK ? blockL : blockL.subarray(0, count), offset)
    right.set(count === BLOCK ? blockR : blockR.subarray(0, count), offset)
  }
  fadeEdges(left, right, sampleRate)
  return { left, right, sampleRate }
}

/** Fundido de 5 ms al inicio y al final para que el archivo no empiece ni termine con un clic. */
function fadeEdges(left: Float32Array, right: Float32Array, sampleRate: number): void {
  const n = Math.min(Math.floor(sampleRate * 0.005), Math.floor(left.length / 2))
  for (let i = 0; i < n; i++) {
    const g = i / n
    const j = left.length - 1 - i
    left[i] *= g
    right[i] *= g
    left[j] *= g
    right[j] *= g
  }
}
