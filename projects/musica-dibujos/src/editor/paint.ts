import type { PixelImage } from '../mapping/raster'

/** Rectángulo en píxeles del lienzo. */
export interface Rect {
  x: number
  y: number
  width: number
  height: number
}

/** Rectángulo entre dos esquinas cualesquiera, recortado a los límites del lienzo. */
export function rectFromPoints(
  ax: number,
  ay: number,
  bx: number,
  by: number,
  maxW: number,
  maxH: number,
): Rect {
  const x0 = Math.max(0, Math.min(ax, bx))
  const y0 = Math.max(0, Math.min(ay, by))
  const x1 = Math.min(maxW, Math.max(ax, bx))
  const y1 = Math.min(maxH, Math.max(ay, by))
  return {
    x: Math.round(x0),
    y: Math.round(y0),
    width: Math.max(0, Math.round(x1 - x0)),
    height: Math.max(0, Math.round(y1 - y0)),
  }
}

export type Rgba = [number, number, number, number]

/** Convierte `#rrggbb` en componentes RGBA con la opacidad dada (0 a 1). */
export function hexToRgba(hex: string, opacity = 1): Rgba {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim())
  const n = m ? parseInt(m[1], 16) : 0
  return [
    (n >> 16) & 255,
    (n >> 8) & 255,
    n & 255,
    Math.round(Math.min(1, Math.max(0, opacity)) * 255),
  ]
}

export function rgbToHex(r: number, g: number, b: number): string {
  return `#${[r, g, b].map((v) => v.toString(16).padStart(2, '0')).join('')}`
}

/**
 * Bote de pintura: rellena la zona conectada de color parecido al del píxel inicial.
 * Recorrido por pila (sin recursión) para no desbordar la pila con zonas grandes.
 * Devuelve la cantidad de píxeles pintados.
 */
export function floodFill(
  img: PixelImage,
  sx: number,
  sy: number,
  color: Rgba,
  tolerance = 32,
): number {
  const { width, height, data } = img
  const x0 = Math.floor(sx)
  const y0 = Math.floor(sy)
  if (x0 < 0 || y0 < 0 || x0 >= width || y0 >= height) return 0
  const start = (y0 * width + x0) * 4
  const target: Rgba = [data[start], data[start + 1], data[start + 2], data[start + 3]]
  if (target.every((v, i) => v === color[i])) return 0

  const matches = (i: number) =>
    Math.abs(data[i] - target[0]) <= tolerance &&
    Math.abs(data[i + 1] - target[1]) <= tolerance &&
    Math.abs(data[i + 2] - target[2]) <= tolerance &&
    Math.abs(data[i + 3] - target[3]) <= tolerance

  const visited = new Uint8Array(width * height)
  const stack = [y0 * width + x0]
  let painted = 0
  while (stack.length > 0) {
    const p = stack.pop()
    if (p === undefined || visited[p]) continue
    visited[p] = 1
    const i = p * 4
    if (!matches(i)) continue
    data[i] = color[0]
    data[i + 1] = color[1]
    data[i + 2] = color[2]
    data[i + 3] = color[3]
    painted++
    const x = p % width
    if (x > 0) stack.push(p - 1)
    if (x < width - 1) stack.push(p + 1)
    if (p >= width) stack.push(p - width)
    if (p < width * (height - 1)) stack.push(p + width)
  }
  return painted
}

/** Coloca `src` sobre `dst` en (dx, dy) con mezcla alfa (como pegar un sello). */
export function compositeOver(dst: PixelImage, src: PixelImage, dx: number, dy: number): void {
  const ox = Math.round(dx)
  const oy = Math.round(dy)
  for (let y = 0; y < src.height; y++) {
    const ty = oy + y
    if (ty < 0 || ty >= dst.height) continue
    for (let x = 0; x < src.width; x++) {
      const tx = ox + x
      if (tx < 0 || tx >= dst.width) continue
      const si = (y * src.width + x) * 4
      const sa = src.data[si + 3] / 255
      if (sa === 0) continue
      const di = (ty * dst.width + tx) * 4
      const da = dst.data[di + 3] / 255
      const oa = sa + da * (1 - sa)
      for (let c = 0; c < 3; c++) {
        dst.data[di + c] = Math.round(
          (src.data[si + c] * sa + dst.data[di + c] * da * (1 - sa)) / oa,
        )
      }
      dst.data[di + 3] = Math.round(oa * 255)
    }
  }
}
