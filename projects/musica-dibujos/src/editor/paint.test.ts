import { describe, expect, it } from 'vitest'
import { compositeOver, floodFill, hexToRgba, rectFromPoints, rgbToHex } from './paint'

function image(width: number, height: number) {
  return { width, height, data: new Uint8ClampedArray(width * height * 4) }
}

function alphaAt(img: ReturnType<typeof image>, x: number, y: number) {
  return img.data[(y * img.width + x) * 4 + 3]
}

describe('paint', () => {
  it('convierte colores hexadecimales', () => {
    expect(hexToRgba('#ff8000', 0.5)).toEqual([255, 128, 0, 128])
    expect(rgbToHex(255, 128, 0)).toBe('#ff8000')
  })

  it('normaliza un rectángulo entre dos esquinas y lo recorta al lienzo', () => {
    expect(rectFromPoints(50, 40, 10, 10, 100, 100)).toEqual({
      x: 10,
      y: 10,
      width: 40,
      height: 30,
    })
    expect(rectFromPoints(-5, -5, 200, 20, 100, 100)).toEqual({
      x: 0,
      y: 0,
      width: 100,
      height: 20,
    })
  })

  it('el bote rellena solo la zona conectada', () => {
    const img = image(5, 5)
    // Pared vertical opaca en x = 2.
    for (let y = 0; y < 5; y++) img.data.set([255, 255, 255, 255], (y * 5 + 2) * 4)
    const painted = floodFill(img, 0, 0, [255, 0, 0, 255])
    expect(painted).toBe(10)
    expect(alphaAt(img, 1, 4)).toBe(255)
    expect(alphaAt(img, 4, 4)).toBe(0)
    expect(img.data[(0 * 5 + 2) * 4 + 1]).toBe(255) // la pared sigue blanca
  })

  it('el bote no hace nada si el color ya es el mismo o el punto está fuera', () => {
    const img = image(3, 3)
    expect(floodFill(img, 1, 1, [0, 0, 0, 0])).toBe(0)
    expect(floodFill(img, 9, 9, [255, 0, 0, 255])).toBe(0)
  })

  it('pega un sello con mezcla alfa y recorta lo que sale del lienzo', () => {
    const dst = image(4, 4)
    const src = image(2, 2)
    src.data.fill(255)
    compositeOver(dst, src, 3, 3)
    expect(alphaAt(dst, 3, 3)).toBe(255)
    expect(alphaAt(dst, 2, 2)).toBe(0)
  })
})
