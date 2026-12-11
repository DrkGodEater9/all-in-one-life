import type { LibraryItem } from '../domain/types'
import { PAINT_HEIGHT, PAINT_WIDTH } from '../mapping/raster'
import { canvasToBlob, context2d, createCanvas } from './image-io'

/** Dibujo de ejemplo para que el primer proyecto suene apenas se pulsa reproducir. */
export function paintDemo(ctx: CanvasRenderingContext2D): void {
  const W = PAINT_WIDTH
  const H = PAINT_HEIGHT
  ctx.lineCap = 'round'

  // Bajo: líneas horizontales azules (tono puro) abajo.
  ctx.strokeStyle = '#38bdf8'
  ctx.lineWidth = 10
  for (const [x0, x1, y] of [
    [10, 280, 0.86],
    [310, 580, 0.86],
    [610, 880, 0.9],
    [910, 1190, 0.86],
  ]) {
    ctx.beginPath()
    ctx.moveTo(x0, y * H)
    ctx.lineTo(x1, y * H)
    ctx.stroke()
  }

  // Golpes: puntos naranjas (ruido) en cada pulso, en la parte más grave.
  ctx.fillStyle = '#f97316'
  for (let i = 0; i < 16; i++) {
    ctx.beginPath()
    ctx.arc(i * (W / 16) + 8, H - 12, i % 4 === 0 ? 11 : 7, 0, Math.PI * 2)
    ctx.fill()
  }

  // Melodía: trazos verdes (suave) a distintas alturas.
  ctx.strokeStyle = '#a3e635'
  ctx.lineWidth = 9
  const melody = [
    0.56, 0.52, 0.48, 0.52, 0.44, 0.44, 0.48, 0.48, 0.56, 0.6, 0.56, 0.6, 0.4, 0.4, 0.48, 0.48,
  ]
  melody.forEach((y, i) => {
    ctx.beginPath()
    ctx.moveTo(i * (W / 16) + 10, y * H)
    ctx.lineTo((i + 1) * (W / 16) - 14, y * H)
    ctx.stroke()
  })

  // Barrido final: diagonal rosada (brillante) que sube, un glissando.
  ctx.strokeStyle = '#f472b6'
  ctx.lineWidth = 4
  ctx.beginPath()
  ctx.moveTo(900, 0.3 * H)
  ctx.quadraticCurveTo(1050, 0.25 * H, 1190, 0.06 * H)
  ctx.stroke()
}

async function makeItem(
  name: string,
  kind: LibraryItem['kind'],
  width: number,
  height: number,
  originY: number,
  lengthBeats: number,
  draw: (ctx: CanvasRenderingContext2D) => void,
  id: string,
  now: number,
): Promise<LibraryItem> {
  const canvas = createCanvas(width, height)
  draw(context2d(canvas))
  return {
    version: 2,
    id,
    name,
    kind,
    width,
    height,
    originY,
    lengthBeats,
    image: await canvasToBlob(canvas),
    createdAt: now,
  }
}

/** Elementos iniciales de la librería: dos ritmos y un sonido para estampar. */
export async function seedLibrary(newId: () => string, now: number): Promise<LibraryItem[]> {
  const beat = PAINT_WIDTH / 16
  return Promise.all([
    makeItem(
      'Bombo y caja',
      'rhythm',
      beat * 4,
      70,
      PAINT_HEIGHT - 70,
      4,
      (ctx) => {
        ctx.fillStyle = '#f97316'
        for (const t of [0, 1.5, 2]) {
          ctx.beginPath()
          ctx.arc(t * beat + 12, 56, 12, 0, Math.PI * 2)
          ctx.fill()
        }
        ctx.fillStyle = '#fde047'
        for (const t of [1, 3]) ctx.fillRect(t * beat + 4, 6, 14, 24)
      },
      newId(),
      now,
    ),
    makeItem(
      'Hi-hat en corcheas',
      'rhythm',
      beat * 4,
      24,
      20,
      4,
      (ctx) => {
        ctx.fillStyle = '#f59e0b'
        for (let i = 0; i < 8; i++) ctx.fillRect(i * (beat / 2) + 2, 8, 6, 8)
      },
      newId(),
      now,
    ),
    makeItem(
      'Barrido brillante',
      'sound',
      beat * 2,
      80,
      140,
      2,
      (ctx) => {
        ctx.strokeStyle = '#f472b6'
        ctx.lineWidth = 5
        ctx.lineCap = 'round'
        ctx.beginPath()
        ctx.moveTo(4, 74)
        ctx.lineTo(beat * 2 - 4, 6)
        ctx.stroke()
      },
      newId(),
      now,
    ),
  ])
}
