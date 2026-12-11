import { useEffect, useImperativeHandle, useLayoutEffect, useRef, useState } from 'react'
import type { KeyboardEvent, PointerEvent, Ref } from 'react'
import { compositeOver, floodFill, hexToRgba, rectFromPoints, rgbToHex } from '../editor/paint'
import type { Rect } from '../editor/paint'
import { createHistory, historyReducer } from '../editor/history'
import type { History, HistoryAction } from '../editor/history'
import { PAINT_HEIGHT, PAINT_WIDTH } from '../mapping/raster'
import { blobToImageData, canvasToBlob, context2d, createCanvas } from './image-io'
import {
  drawBrushCursor,
  drawGrid,
  drawPlayhead,
  drawSegment,
  drawSelection,
  drawShape,
  drawSpray,
} from './renderer'
import type { GridOptions, ShapeKind } from './renderer'

export type Tool =
  | 'pencil'
  | 'brush'
  | 'spray'
  | 'line'
  | 'rect'
  | 'ellipse'
  | 'fill'
  | 'eraser'
  | 'picker'
  | 'select'
  | 'stamp'

export interface PaintOptions {
  color: string
  /** Grosor en píxeles del lienzo. */
  size: number
  /** Opacidad del trazo en [0, 1]: más opaco = más volumen. */
  opacity: number
  /** Rectángulos y elipses rellenos en lugar de solo contorno. */
  fill: boolean
}

export interface StampImage {
  image: ImageData
  bitmap: ImageBitmap
}

export interface PaintCanvasHandle {
  /** Carga una imagen (o deja el lienzo vacío) y reinicia el historial. */
  load: (image: Blob | null) => Promise<void>
  undo: () => void
  redo: () => void
  clear: () => void
  toBlob: () => Promise<Blob>
  crop: (rect: Rect) => Promise<Blob>
  eraseRect: (rect: Rect) => void
  imageData: () => ImageData
}

export interface PaintCanvasProps {
  ref?: Ref<PaintCanvasHandle>
  tool: Tool
  options: PaintOptions
  showGrid: boolean
  grid: GridOptions
  stamp: StampImage | null
  selection: Rect | null
  /** Indicación sobre el lienzo cuando está vacío (no recibe clics). */
  emptyHint: string | null
  onSelectionChange: (rect: Rect | null) => void
  /** La imagen cambió. `committed` es falso mientras se está dibujando. */
  onChange: (image: ImageData, committed: boolean) => void
  onHistoryChange: (canUndo: boolean, canRedo: boolean) => void
  onPickColor: (hex: string) => void
  getPlayhead: () => number
  describe: (x: number, y: number) => string
}

type Working =
  | { kind: 'free'; x: number; y: number; erase: boolean }
  | { kind: 'spray'; x: number; y: number }
  | { kind: 'shape'; shape: ShapeKind; ax: number; ay: number; bx: number; by: number }
  | { kind: 'select'; ax: number; ay: number; bx: number; by: number }

const W = PAINT_WIDTH
const H = PAINT_HEIGHT
/** Cada paso guarda la imagen completa (~2,3 MB), por eso el límite es menor que el general. */
const HISTORY_LIMIT = 30
const PREVIEW_MS = 40
const SHAPES: Partial<Record<Tool, ShapeKind>> = { line: 'line', rect: 'rect', ellipse: 'ellipse' }

/** Herramientas que pintan en la capa temporal y se aplican al soltar con la opacidad elegida. */
function usesLayer(tool: Tool): boolean {
  return tool === 'pencil' || tool === 'brush' || tool === 'spray' || tool in SHAPES
}

export function PaintCanvas({ ref, ...props }: PaintCanvasProps) {
  const gridRef = useRef<HTMLCanvasElement>(null)
  const paintRef = useRef<HTMLCanvasElement>(null)
  const layerRef = useRef<HTMLCanvasElement>(null)
  const overlayRef = useRef<HTMLCanvasElement>(null)
  const [announcement, setAnnouncement] = useState('')

  const latest = useRef<Omit<PaintCanvasProps, 'ref'>>(props)
  const working = useRef<Working | null>(null)
  const keyAnchor = useRef<{ x: number; y: number } | null>(null)
  const hover = useRef<{ x: number; y: number } | null>(null)
  const cursor = useRef({ x: W / 8, y: H / 2 })
  const focused = useRef(false)
  const history = useRef<History<ImageData> | null>(null)
  const previewTimer = useRef<number | null>(null)
  const scratch = useRef<HTMLCanvasElement | null>(null)

  useLayoutEffect(() => {
    latest.current = props
  })

  const paintCtx = () => (paintRef.current ? context2d(paintRef.current) : null)
  const layerCtx = () => (layerRef.current ? context2d(layerRef.current) : null)

  const snapshot = (): ImageData => {
    const ctx = paintCtx()
    return ctx ? ctx.getImageData(0, 0, W, H) : new ImageData(W, H)
  }

  /** Aplica una acción al historial; si cambia la imagen, la pinta y avisa. */
  const applyHistory = (action: HistoryAction<ImageData>, paint: boolean) => {
    const prev = history.current
    const next = prev ? historyReducer(prev, action, HISTORY_LIMIT) : createHistory(snapshot())
    if (next === prev) return
    history.current = next
    if (paint) paintCtx()?.putImageData(next.present, 0, 0)
    latest.current.onHistoryChange(next.past.length > 0, next.future.length > 0)
    latest.current.onChange(next.present, true)
  }

  /** Registra el estado actual del lienzo como un paso del historial. */
  const commit = () => {
    applyHistory({ type: 'commit', value: snapshot() }, false)
  }

  /** Imagen combinada (lienzo + trazo en curso) para escuchar mientras se dibuja. */
  const composedImage = (): ImageData => {
    const paint = paintRef.current
    const layer = layerRef.current
    if (!paint || !layer || !working.current || !usesLayer(latest.current.tool)) return snapshot()
    scratch.current ??= createCanvas(W, H)
    const ctx = context2d(scratch.current)
    ctx.clearRect(0, 0, W, H)
    ctx.drawImage(paint, 0, 0)
    ctx.globalAlpha = latest.current.options.opacity
    ctx.drawImage(layer, 0, 0)
    ctx.globalAlpha = 1
    return ctx.getImageData(0, 0, W, H)
  }

  const schedulePreview = () => {
    if (previewTimer.current !== null) return
    previewTimer.current = window.setTimeout(() => {
      previewTimer.current = null
      if (working.current) latest.current.onChange(composedImage(), false)
    }, PREVIEW_MS)
  }

  /** Aplica la capa temporal al lienzo con la opacidad elegida. */
  const commitLayer = () => {
    const ctx = paintCtx()
    const layer = layerRef.current
    if (!ctx || !layer) return
    ctx.globalAlpha = latest.current.options.opacity
    ctx.drawImage(layer, 0, 0)
    ctx.globalAlpha = 1
    layerCtx()?.clearRect(0, 0, W, H)
    commit()
  }

  useImperativeHandle(ref, () => ({
    async load(image) {
      const ctx = paintCtx()
      if (!ctx) return
      ctx.clearRect(0, 0, W, H)
      if (image) ctx.putImageData(await blobToImageData(image, W, H), 0, 0)
      history.current = null
      applyHistory({ type: 'reset', value: snapshot() }, false)
    },
    undo() {
      applyHistory({ type: 'undo' }, true)
    },
    redo() {
      applyHistory({ type: 'redo' }, true)
    },
    clear() {
      paintCtx()?.clearRect(0, 0, W, H)
      commit()
    },
    toBlob() {
      if (!paintRef.current) return Promise.reject(new Error('Lienzo no disponible'))
      return canvasToBlob(paintRef.current)
    },
    crop(rect) {
      const img = paintCtx()?.getImageData(rect.x, rect.y, rect.width, rect.height)
      if (!img) return Promise.reject(new Error('Lienzo no disponible'))
      const c = createCanvas(rect.width, rect.height)
      context2d(c).putImageData(img, 0, 0)
      return canvasToBlob(c)
    },
    eraseRect(rect) {
      paintCtx()?.clearRect(rect.x, rect.y, rect.width, rect.height)
      commit()
    },
    imageData: snapshot,
  }))

  // Rejilla de referencia (capa inferior, no forma parte de la imagen ni suena).
  useEffect(() => {
    const canvas = gridRef.current
    if (!canvas) return
    const ctx = context2d(canvas)
    if (props.showGrid) drawGrid(ctx, W, H, props.grid)
    else ctx.clearRect(0, 0, W, H)
  }, [props.showGrid, props.grid])

  // Capa superior animada: cabezal, selección, cursor y fantasma del sello.
  useEffect(() => {
    let frame = 0
    const loop = () => {
      const canvas = overlayRef.current
      if (canvas) {
        const ctx = context2d(canvas)
        const p = latest.current
        const w = working.current
        ctx.clearRect(0, 0, W, H)
        if (w?.kind === 'spray') {
          const lctx = layerCtx()
          if (lctx) drawSpray(lctx, w.x, w.y, p.options.color, p.options.size)
          schedulePreview()
        }
        const at = hover.current ?? (focused.current ? cursor.current : null)
        if (p.tool === 'stamp' && p.stamp && at && !w) {
          ctx.globalAlpha = 0.5
          ctx.drawImage(
            p.stamp.bitmap,
            at.x - p.stamp.image.width / 2,
            at.y - p.stamp.image.height / 2,
          )
          ctx.globalAlpha = 1
        }
        if (w?.kind === 'select') drawSelection(ctx, rectFromPoints(w.ax, w.ay, w.bx, w.by, W, H))
        else if (keyAnchor.current) {
          const a = keyAnchor.current
          drawSelection(ctx, rectFromPoints(a.x, a.y, cursor.current.x, cursor.current.y, W, H))
        } else if (p.selection) drawSelection(ctx, p.selection)
        drawPlayhead(ctx, p.getPlayhead(), W, H)
        if (hover.current && p.tool !== 'stamp' && p.tool !== 'select') {
          drawBrushCursor(ctx, hover.current.x, hover.current.y, p.options.size, false)
        }
        if (focused.current && !hover.current) {
          drawBrushCursor(ctx, cursor.current.x, cursor.current.y, p.options.size, true)
        }
      }
      frame = requestAnimationFrame(loop)
    }
    frame = requestAnimationFrame(loop)
    return () => {
      cancelAnimationFrame(frame)
      if (previewTimer.current !== null) clearTimeout(previewTimer.current)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- el bucle lee todo desde refs.
  }, [])

  const toCanvas = (e: { clientX: number; clientY: number }) => {
    const rect = overlayRef.current?.getBoundingClientRect()
    if (!rect || rect.width === 0) return { x: 0, y: 0 }
    return {
      x: ((e.clientX - rect.left) / rect.width) * W,
      y: ((e.clientY - rect.top) / rect.height) * H,
    }
  }

  /** Grosor efectivo: con lápiz óptico la presión lo modula. */
  const widthFor = (pressure: number, pointerType: string) => {
    const size = latest.current.options.size
    return pointerType === 'pen' ? size * (0.3 + 0.7 * pressure) : size
  }

  const freeSegment = (
    w: Extract<Working, { kind: 'free' }>,
    x: number,
    y: number,
    width: number,
  ) => {
    const p = latest.current
    if (w.erase) {
      const ctx = paintCtx()
      if (!ctx) return
      ctx.globalCompositeOperation = 'destination-out'
      drawSegment(ctx, w.x, w.y, x, y, '#000', width)
      ctx.globalCompositeOperation = 'source-over'
    } else {
      const ctx = layerCtx()
      if (!ctx) return
      if (p.tool === 'brush') {
        // Pincel: bordes difuminados con una sombra del mismo color.
        ctx.shadowColor = p.options.color
        ctx.shadowBlur = width / 2
      }
      drawSegment(ctx, w.x, w.y, x, y, p.options.color, width)
      ctx.shadowBlur = 0
    }
    w.x = x
    w.y = y
  }

  const fillAt = (x: number, y: number) => {
    const ctx = paintCtx()
    if (!ctx) return
    const img = ctx.getImageData(0, 0, W, H)
    const { color, opacity } = latest.current.options
    if (floodFill(img, x, y, hexToRgba(color, opacity)) > 0) {
      ctx.putImageData(img, 0, 0)
      commit()
      setAnnouncement('Zona rellenada')
    }
  }

  const pickAt = (x: number, y: number) => {
    const d = paintCtx()?.getImageData(Math.floor(x), Math.floor(y), 1, 1).data
    if (!d || d[3] === 0) {
      setAnnouncement('Ahí no hay color: el lienzo está vacío en ese punto.')
      return
    }
    const hex = rgbToHex(d[0], d[1], d[2])
    latest.current.onPickColor(hex)
    setAnnouncement(`Color tomado: ${hex}`)
  }

  const stampAt = (x: number, y: number) => {
    const { stamp } = latest.current
    const ctx = paintCtx()
    if (!ctx) return
    if (!stamp) {
      setAnnouncement('Elige primero un elemento de la librería para estampar.')
      return
    }
    const img = ctx.getImageData(0, 0, W, H)
    compositeOver(img, stamp.image, x - stamp.image.width / 2, y - stamp.image.height / 2)
    ctx.putImageData(img, 0, 0)
    commit()
    setAnnouncement('Sello estampado')
  }

  /** Inicio de una acción en (x, y). Compartido por el puntero y el teclado. */
  const begin = (x: number, y: number, width: number): boolean => {
    const p = latest.current
    const shape = SHAPES[p.tool]
    if (shape) {
      working.current = { kind: 'shape', shape, ax: x, ay: y, bx: x, by: y }
      return true
    }
    switch (p.tool) {
      case 'pencil':
      case 'brush':
      case 'eraser': {
        const w: Working = { kind: 'free', x, y, erase: p.tool === 'eraser' }
        working.current = w
        freeSegment(w, x, y, width)
        return true
      }
      case 'spray':
        working.current = { kind: 'spray', x, y }
        return true
      case 'select':
        working.current = { kind: 'select', ax: x, ay: y, bx: x, by: y }
        return true
      case 'fill':
        fillAt(x, y)
        return false
      case 'picker':
        pickAt(x, y)
        return false
      case 'stamp':
        stampAt(x, y)
        return false
      default:
        return false
    }
  }

  const redrawShape = (w: Extract<Working, { kind: 'shape' }>) => {
    const ctx = layerCtx()
    if (!ctx) return
    ctx.clearRect(0, 0, W, H)
    const o = latest.current.options
    drawShape(ctx, w.shape, w.ax, w.ay, w.bx, w.by, { color: o.color, size: o.size, fill: o.fill })
  }

  const finish = () => {
    const w = working.current
    working.current = null
    if (!w) return
    if (w.kind === 'select') {
      const rect = rectFromPoints(w.ax, w.ay, w.bx, w.by, W, H)
      latest.current.onSelectionChange(rect.width < 4 || rect.height < 4 ? null : rect)
    } else if (w.kind === 'free' && w.erase) {
      commit()
    } else {
      commitLayer()
    }
  }

  const onPointerDown = (e: PointerEvent<HTMLCanvasElement>) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return
    e.currentTarget.setPointerCapture(e.pointerId)
    e.currentTarget.focus({ preventScroll: true })
    const { x, y } = toCanvas(e)
    if (begin(x, y, widthFor(e.pressure, e.pointerType))) {
      const w = working.current
      if (w?.kind === 'shape') redrawShape(w)
      schedulePreview()
    }
  }

  const onPointerMove = (e: PointerEvent<HTMLCanvasElement>) => {
    const pt = toCanvas(e)
    hover.current = pt
    const w = working.current
    if (!w) return
    if (w.kind === 'free') {
      const events = e.nativeEvent.getCoalescedEvents()
      for (const ev of events.length > 0 ? events : [e.nativeEvent]) {
        const q = toCanvas(ev)
        freeSegment(w, q.x, q.y, widthFor(ev.pressure, ev.pointerType))
      }
    } else if (w.kind === 'spray') {
      w.x = pt.x
      w.y = pt.y
      const ctx = layerCtx()
      if (ctx) drawSpray(ctx, pt.x, pt.y, latest.current.options.color, latest.current.options.size)
    } else if (w.kind === 'shape') {
      w.bx = pt.x
      w.by = pt.y
      redrawShape(w)
    } else {
      w.bx = pt.x
      w.by = pt.y
      return
    }
    schedulePreview()
  }

  const moveCursor = (dx: number, dy: number) => {
    const c = cursor.current
    const x = Math.min(W - 1, Math.max(0, c.x + dx))
    const y = Math.min(H - 1, Math.max(0, c.y + dy))
    cursor.current = { x, y }
    setAnnouncement(latest.current.describe(x, y))
  }

  const onKeyDown = (e: KeyboardEvent<HTMLCanvasElement>) => {
    const step = e.shiftKey ? 40 : 8
    const p = latest.current
    switch (e.key) {
      case 'ArrowLeft':
        moveCursor(-step, 0)
        break
      case 'ArrowRight':
        moveCursor(step, 0)
        break
      case 'ArrowUp':
        moveCursor(0, -step)
        break
      case 'ArrowDown':
        moveCursor(0, step)
        break
      case 'Enter': {
        const { x, y } = cursor.current
        const twoStep = p.tool === 'select' || p.tool in SHAPES
        if (twoStep && !keyAnchor.current) {
          keyAnchor.current = { x, y }
          setAnnouncement('Primer punto marcado. Mueve el cursor y pulsa Enter otra vez.')
        } else if (twoStep && keyAnchor.current) {
          const a = keyAnchor.current
          keyAnchor.current = null
          begin(a.x, a.y, p.options.size)
          const w = working.current
          if (w && (w.kind === 'shape' || w.kind === 'select')) {
            w.bx = x
            w.by = y
            if (w.kind === 'shape') redrawShape(w)
          }
          finish()
          setAnnouncement(p.tool === 'select' ? 'Selección creada' : 'Forma dibujada')
        } else if (begin(x, y, p.options.size)) {
          const w = working.current
          if (w?.kind === 'spray') {
            const lctx = layerCtx()
            if (lctx) drawSpray(lctx, x, y, p.options.color, p.options.size)
          }
          finish()
          setAnnouncement(`Punto pintado: ${p.describe(x, y)}`)
        }
        break
      }
      case 'Escape':
        keyAnchor.current = null
        working.current = null
        layerCtx()?.clearRect(0, 0, W, H)
        p.onSelectionChange(null)
        break
      default:
        return
    }
    e.preventDefault()
  }

  const layerOpacity = usesLayer(props.tool) ? props.options.opacity : 1

  return (
    <div className="canvas-wrap">
      <div className="canvas-stack">
        <canvas ref={gridRef} width={W} height={H} className="canvas-layer" aria-hidden="true" />
        <canvas ref={paintRef} width={W} height={H} className="canvas-layer" aria-hidden="true" />
        <canvas
          ref={layerRef}
          width={W}
          height={H}
          className="canvas-layer"
          style={{ opacity: layerOpacity }}
          aria-hidden="true"
        />
        <canvas
          ref={overlayRef}
          width={W}
          height={H}
          className={`canvas-layer canvas-input tool-${props.tool}`}
          tabIndex={0}
          role="application"
          aria-label="Lienzo de dibujo. El eje horizontal es el tiempo y el vertical la altura del sonido."
          aria-describedby="canvas-help"
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={finish}
          onPointerCancel={finish}
          onPointerLeave={() => {
            hover.current = null
          }}
          onKeyDown={onKeyDown}
          onFocus={() => {
            focused.current = true
          }}
          onBlur={() => {
            focused.current = false
          }}
        />
        {props.emptyHint && (
          <p className="canvas-empty" aria-hidden="true">
            {props.emptyHint}
          </p>
        )}
      </div>
      <p id="canvas-help" className="sr-only">
        Con el teclado: las flechas mueven el cursor (con Mayúsculas, más rápido). Enter pinta un
        punto, rellena, toma el color o estampa según la herramienta; con línea, rectángulo, elipse
        y selección marca el primer punto y luego el segundo. Escape cancela.
      </p>
      <p className="sr-only" aria-live="polite">
        {announcement}
      </p>
    </div>
  )
}
