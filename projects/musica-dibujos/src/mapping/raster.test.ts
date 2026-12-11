import { describe, expect, it } from 'vitest'
import { foldToBands, imageToRaster, pixelAmplitude, TIMBRE_CODE, timbreFromColor } from './raster'
import type { PixelImage } from './raster'
import { perceptualAmplitude } from './intensity'

function blank(width: number, height: number): PixelImage {
  return { width, height, data: new Uint8ClampedArray(width * height * 4) }
}

function setPixel(img: PixelImage, x: number, y: number, rgba: [number, number, number, number]) {
  img.data.set(rgba, (y * img.width + x) * 4)
}

describe('color a timbre', () => {
  it('asigna timbres por zona de color', () => {
    expect(timbreFromColor(56, 189, 248)).toBe(TIMBRE_CODE.sine) // azul
    expect(timbreFromColor(255, 255, 255)).toBe(TIMBRE_CODE.sine) // blanco
    expect(timbreFromColor(128, 128, 128)).toBe(TIMBRE_CODE.sine) // gris
    expect(timbreFromColor(34, 197, 94)).toBe(TIMBRE_CODE.soft) // verde
    expect(timbreFromColor(239, 68, 68)).toBe(TIMBRE_CODE.bright) // rojo
    expect(timbreFromColor(192, 38, 211)).toBe(TIMBRE_CODE.bright) // violeta
    expect(timbreFromColor(249, 115, 22)).toBe(TIMBRE_CODE.noise) // naranja
    expect(timbreFromColor(253, 224, 71)).toBe(TIMBRE_CODE.noise) // amarillo
  })
})

describe('intensidad', () => {
  it('negro y transparente son silencio; blanco opaco es amplitud 1', () => {
    expect(pixelAmplitude(0, 0, 0, 255)).toBe(0)
    expect(pixelAmplitude(255, 255, 255, 0)).toBe(0)
    expect(pixelAmplitude(255, 255, 255, 255)).toBe(1)
  })

  it('la curva es logarítmica: la mitad de brillo es -24 dB', () => {
    expect(perceptualAmplitude(0.5)).toBeCloseTo(Math.pow(10, -24 / 20))
    expect(pixelAmplitude(255, 0, 0, 128)).toBeLessThan(pixelAmplitude(255, 0, 0, 255))
  })
})

describe('imageToRaster', () => {
  it('agrupa píxeles en celdas y se queda con el más intenso', () => {
    const img = blank(4, 4)
    setPixel(img, 0, 0, [255, 255, 255, 60])
    setPixel(img, 1, 1, [255, 255, 255, 255])
    setPixel(img, 3, 2, [34, 197, 94, 255])
    const r = imageToRaster(img, 2)
    expect(r.columns).toBe(2)
    expect(r.rows).toBe(2)
    // Celda (0, 0): gana el píxel opaco.
    expect(r.amp[0 * 2 + 0]).toBe(1)
    // Celda (1, 1): verde = timbre suave. Orden columna-mayor: x * rows + y.
    expect(r.amp[1 * 2 + 1]).toBeGreaterThan(0)
    expect(r.timbre[1 * 2 + 1]).toBe(TIMBRE_CODE.soft)
    expect(r.amp[1 * 2 + 0]).toBe(0)
  })

  it('foldToBands conserva la fila más intensa de cada banda', () => {
    const raster = {
      columns: 1,
      rows: 3,
      amp: new Float32Array([0.2, 0.9, 0.5]),
      timbre: new Uint8Array([0, 3, 1]),
    }
    const out = foldToBands(raster, {
      freqs: new Float32Array(2),
      rowToBand: new Int32Array([1, 1, 0]),
    })
    expect(out.bands).toBe(2)
    expect(out.amp[1]).toBeCloseTo(0.9)
    expect(out.timbre[1]).toBe(3)
    expect(out.amp[0]).toBeCloseTo(0.5)
  })
})
