import type { Rect } from '../editor/paint'
import type { Guide } from '../mapping/bands'
import { midiToName } from '../mapping/music'

/** Dibujo de las capas auxiliares (rejilla, cabezal, selección) y de las herramientas. */

export const BACKGROUND = '#05070d'

export interface GridOptions {
  beats: number
  beatsPerBar: number
  guides: readonly Guide[]
}

/** Rejilla de referencia: compases y pulsos en vertical, notas en horizontal. No suena. */
export function drawGrid(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  g: GridOptions,
): void {
  ctx.clearRect(0, 0, w, h)
  ctx.lineWidth = 1
  for (const guide of g.guides) {
    const y = Math.round((1 - guide.p) * (h - 1)) + 0.5
    ctx.strokeStyle = guide.strong ? 'rgba(148,163,184,0.30)' : 'rgba(148,163,184,0.10)'
    ctx.beginPath()
    ctx.moveTo(0, y)
    ctx.lineTo(w, y)
    ctx.stroke()
  }
  for (let beat = 1; beat < g.beats; beat++) {
    const isBar = beat % g.beatsPerBar === 0
    ctx.strokeStyle = isBar ? 'rgba(226,232,240,0.28)' : 'rgba(226,232,240,0.09)'
    const x = Math.round((beat / g.beats) * w) + 0.5
    ctx.beginPath()
    ctx.moveTo(x, 0)
    ctx.lineTo(x, h)
    ctx.stroke()
  }
  ctx.fillStyle = 'rgba(203,213,225,0.6)'
  ctx.font = '12px system-ui, sans-serif'
  ctx.textBaseline = 'bottom'
  for (const guide of g.guides) {
    if (!guide.strong) continue
    const y = (1 - guide.p) * (h - 1)
    ctx.fillText(midiToName(guide.midi), 4, Math.max(13, y - 2))
  }
}

export function drawPlayhead(
  ctx: CanvasRenderingContext2D,
  fraction: number,
  w: number,
  h: number,
): void {
  const x = Math.round(fraction * w) + 0.5
  ctx.fillStyle = 'rgba(248,250,252,0.10)'
  ctx.fillRect(x - 8, 0, 16, h)
  ctx.strokeStyle = '#f8fafc'
  ctx.lineWidth = 2
  ctx.beginPath()
  ctx.moveTo(x, 0)
  ctx.lineTo(x, h)
  ctx.stroke()
}

export function drawSelection(ctx: CanvasRenderingContext2D, r: Rect): void {
  ctx.fillStyle = 'rgba(56,189,248,0.12)'
  ctx.fillRect(r.x, r.y, r.width, r.height)
  ctx.strokeStyle = '#38bdf8'
  ctx.lineWidth = 1.5
  ctx.setLineDash([6, 5])
  ctx.strokeRect(r.x + 0.5, r.y + 0.5, r.width, r.height)
  ctx.setLineDash([])
}

/** Círculo que muestra el tamaño del pincel bajo el puntero o el cursor de teclado. */
export function drawBrushCursor(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  size: number,
  keyboard: boolean,
): void {
  ctx.strokeStyle = keyboard ? '#fde68a' : 'rgba(255,255,255,0.7)'
  ctx.lineWidth = keyboard ? 2 : 1
  ctx.beginPath()
  ctx.arc(x, y, Math.max(2, size / 2), 0, Math.PI * 2)
  ctx.stroke()
  if (keyboard) {
    ctx.beginPath()
    ctx.moveTo(x - size / 2 - 8, y)
    ctx.lineTo(x + size / 2 + 8, y)
    ctx.moveTo(x, y - size / 2 - 8)
    ctx.lineTo(x, y + size / 2 + 8)
    ctx.stroke()
  }
}

export interface PaintStyle {
  color: string
  size: number
  fill: boolean
}

/** Segmento de lápiz o pincel con extremos redondos (trazo continuo sin huecos). */
export function drawSegment(
  ctx: CanvasRenderingContext2D,
  ax: number,
  ay: number,
  bx: number,
  by: number,
  color: string,
  width: number,
): void {
  ctx.strokeStyle = color
  ctx.fillStyle = color
  ctx.lineWidth = Math.max(1, width)
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'
  if (ax === bx && ay === by) {
    ctx.beginPath()
    ctx.arc(ax, ay, Math.max(0.5, width / 2), 0, Math.PI * 2)
    ctx.fill()
    return
  }
  ctx.beginPath()
  ctx.moveTo(ax, ay)
  ctx.lineTo(bx, by)
  ctx.stroke()
}

/** Aerosol: puntos dispersos dentro de un círculo. En sonido produce un crepitar granular. */
export function drawSpray(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  color: string,
  size: number,
  random: () => number = Math.random,
): void {
  ctx.fillStyle = color
  const radius = Math.max(4, size)
  const dots = Math.ceil(radius * 1.5)
  for (let i = 0; i < dots; i++) {
    const angle = random() * Math.PI * 2
    const dist = Math.sqrt(random()) * radius
    ctx.fillRect(x + Math.cos(angle) * dist, y + Math.sin(angle) * dist, 2, 2)
  }
}

export type ShapeKind = 'line' | 'rect' | 'ellipse'

export function drawShape(
  ctx: CanvasRenderingContext2D,
  kind: ShapeKind,
  ax: number,
  ay: number,
  bx: number,
  by: number,
  style: PaintStyle,
): void {
  ctx.strokeStyle = style.color
  ctx.fillStyle = style.color
  ctx.lineWidth = Math.max(1, style.size)
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'
  ctx.beginPath()
  if (kind === 'line') {
    ctx.moveTo(ax, ay)
    ctx.lineTo(bx, by)
    ctx.stroke()
    return
  }
  const x = Math.min(ax, bx)
  const y = Math.min(ay, by)
  const w = Math.abs(bx - ax)
  const h = Math.abs(by - ay)
  if (kind === 'rect') ctx.rect(x, y, w, h)
  else ctx.ellipse(x + w / 2, y + h / 2, w / 2, h / 2, 0, 0, Math.PI * 2)
  if (style.fill) ctx.fill()
  else ctx.stroke()
}
