import { describe, expect, it } from 'vitest'
import { DEFAULT_SETTINGS } from '../domain/defaults'
import { renderImage } from './render'

describe('renderImage', () => {
  it('un lienzo vacío produce silencio de la duración pedida', () => {
    const img = { width: 40, height: 20, data: new Uint8ClampedArray(40 * 20 * 4) }
    const out = renderImage(img, DEFAULT_SETTINGS, 0.5, { sampleRate: 8000 })
    expect(out.left).toHaveLength(4000)
    expect(out.left.every((v) => v === 0)).toBe(true)
  })

  it('una línea blanca horizontal suena durante todo el loop', () => {
    const width = 40
    const height = 20
    const data = new Uint8ClampedArray(width * height * 4)
    for (let x = 0; x < width; x++) data.set([255, 255, 255, 255], (10 * width + x) * 4)
    const out = renderImage({ width, height, data }, DEFAULT_SETTINGS, 0.5, { sampleRate: 8000 })
    const energy = out.left.slice(400, 3600).reduce((acc, v) => acc + v * v, 0)
    expect(energy).toBeGreaterThan(10)
  })
})
