import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { encodeWav } from '../audio/wav'
import { blobToImageData } from '../canvas/image-io'
import { PaintCanvas } from '../canvas/PaintCanvas'
import type { PaintCanvasHandle, PaintOptions, StampImage, Tool } from '../canvas/PaintCanvas'
import type { LibraryItem } from '../domain/types'
import { compositeOver } from '../editor/paint'
import type { Rect } from '../editor/paint'
import { buildBands, rowToPitch } from '../mapping/bands'
import { midiToName, pitchToMidi } from '../mapping/music'
import { PAINT_HEIGHT, PAINT_WIDTH, RASTER_ROWS } from '../mapping/raster'
import { loopSeconds, totalBeats } from '../mapping/timing'
import { downloadBlob, safeFilename } from '../persistence/prefs'
import { LibraryPanel } from './LibraryPanel'
import { ProjectBar } from './ProjectBar'
import { ToolPanel } from './ToolPanel'
import { TOOLS } from './tools'
import { TransportBar } from './TransportBar'
import { useAudio } from './useAudio'
import { useStudio } from './useStudio'

/** Verdadero si ningún píxel tiene opacidad: el lienzo está vacío. */
function isTransparent(img: ImageData): boolean {
  const d = img.data
  for (let i = 3; i < d.length; i += 4) if (d[i] !== 0) return false
  return true
}

function isTypingTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false
  const tag = target.tagName
  return tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA' || target.isContentEditable
}

export function App() {
  const paintRef = useRef<PaintCanvasHandle>(null)
  const getPaint = useCallback(() => paintRef.current, [])
  const studio = useStudio(getPaint)
  const { settings } = studio
  const bands = useMemo(
    () =>
      buildBands(RASTER_ROWS, {
        tuned: settings.tuned,
        scale: settings.scale,
        rootMidi: settings.rootMidi,
        octaves: settings.octaves,
      }),
    [settings.tuned, settings.scale, settings.rootMidi, settings.octaves],
  )
  const audio = useAudio(settings, bands)
  const beats = totalBeats(settings)
  const grid = useMemo(
    () => ({ beats, beatsPerBar: settings.beatsPerBar, guides: bands.guides }),
    [beats, settings.beatsPerBar, bands.guides],
  )

  const [tool, setTool] = useState<Tool>('brush')
  const [options, setOptions] = useState<PaintOptions>({
    color: '#38bdf8',
    size: 10,
    opacity: 0.9,
    fill: true,
  })
  const [showGrid, setShowGrid] = useState(true)
  const [history, setHistory] = useState({ canUndo: false, canRedo: false })
  const [selection, setSelection] = useState<Rect | null>(null)
  const [stamp, setStamp] = useState<(StampImage & { id: string }) | null>(null)
  const [exporting, setExporting] = useState(false)

  const { toggle, stop } = audio
  const { setStatus } = studio
  const undo = useCallback(() => {
    paintRef.current?.undo()
  }, [])
  const redo = useCallback(() => {
    paintRef.current?.redo()
  }, [])

  // Atajos globales. Se ignoran mientras se escribe en un campo.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const mod = e.ctrlKey || e.metaKey
      if (mod && e.key.toLowerCase() === 'z') {
        e.preventDefault()
        if (e.shiftKey) redo()
        else undo()
        return
      }
      if (mod && e.key.toLowerCase() === 'y') {
        e.preventDefault()
        redo()
        return
      }
      if (isTypingTarget(e.target) || mod || e.altKey) return
      if (e.key === ' ' && !(e.target instanceof HTMLButtonElement)) {
        e.preventDefault()
        toggle()
        return
      }
      if (e.key === 'Home') {
        stop()
        return
      }
      const t = TOOLS.find((x) => x.key === e.key.toUpperCase())
      if (t) setTool(t.id)
    }
    window.addEventListener('keydown', onKey)
    return () => {
      window.removeEventListener('keydown', onKey)
    }
  }, [toggle, stop, undo, redo])

  const describe = useCallback(
    (x: number, y: number) => {
      const t = (x / PAINT_WIDTH) * beats
      const bar = Math.floor(t / settings.beatsPerBar) + 1
      const beat = Math.floor(t % settings.beatsPerBar) + 1
      const p = rowToPitch(y, PAINT_HEIGHT)
      const note = midiToName(pitchToMidi(p, settings.rootMidi, settings.octaves))
      return `Compás ${bar}, pulso ${beat}, nota ${note}`
    },
    [beats, settings.beatsPerBar, settings.rootMidi, settings.octaves],
  )

  const { update } = audio
  const { markChanged } = studio
  const [canvasEmpty, setCanvasEmpty] = useState(false)
  const onChange = useCallback(
    (img: ImageData, committed: boolean) => {
      update(img)
      if (committed) {
        markChanged()
        setCanvasEmpty(isTransparent(img))
      }
    },
    [update, markChanged],
  )

  const onHistoryChange = useCallback((canUndo: boolean, canRedo: boolean) => {
    setHistory({ canUndo, canRedo })
  }, [])

  const exportWav = () => {
    const handle = paintRef.current
    if (!handle) return
    setExporting(true)
    // Se cede un cuadro para que la interfaz muestre "Exportando" antes del cálculo.
    setTimeout(() => {
      try {
        const out = audio.render(handle.imageData(), loopSeconds(settings), 44100)
        const wav = encodeWav(out.left, out.right, out.sampleRate)
        downloadBlob(
          new Blob([wav], { type: 'audio/wav' }),
          `${safeFilename(studio.meta.name)}.wav`,
        )
        setStatus('Audio exportado: revisa tus descargas.')
      } catch {
        setStatus('No se pudo exportar el audio.')
      } finally {
        setExporting(false)
      }
    }, 30)
  }

  const exportPng = () => {
    void paintRef.current?.toBlob().then((blob) => {
      downloadBlob(blob, `${safeFilename(studio.meta.name)}.png`)
      setStatus('Imagen exportada: revisa tus descargas.')
    })
  }

  const exportJson = () => {
    void studio.exportJson().then((text) => {
      downloadBlob(
        new Blob([text], { type: 'application/json' }),
        `${safeFilename(studio.meta.name)}.json`,
      )
      setStatus('Proyecto exportado: revisa tus descargas.')
    })
  }

  const selectStamp = async (item: LibraryItem) => {
    const image = await blobToImageData(item.image, item.width, item.height)
    const bitmap = await createImageBitmap(item.image)
    stamp?.bitmap.close()
    setStamp({ id: item.id, image, bitmap })
    setTool('stamp')
    setStatus(`Sello listo: ${item.name}. Haz clic en el lienzo para estamparlo.`)
  }

  /** Escucha un elemento de la librería solo, a la altura donde se recortó. */
  const previewItem = async (item: LibraryItem) => {
    const piece = await blobToImageData(item.image, item.width, item.height)
    const canvasImg = new ImageData(item.width, PAINT_HEIGHT)
    compositeOver(canvasImg, piece, 0, item.originY)
    const seconds = (60 / settings.bpm) * item.lengthBeats
    await audio.playRendered(audio.render(canvasImg, Math.max(0.1, seconds)))
  }

  return (
    <div className="app">
      <ProjectBar
        name={studio.meta.name}
        currentId={studio.meta.id}
        projects={studio.projects}
        saveState={studio.saveState}
        canUndo={history.canUndo}
        canRedo={history.canRedo}
        exporting={exporting}
        onRename={studio.rename}
        onOpen={(id) => {
          setSelection(null)
          void studio.openProject(id)
        }}
        onNew={() => {
          setSelection(null)
          void studio.newProject()
        }}
        onDelete={() => {
          setSelection(null)
          void studio.deleteProject()
        }}
        onClear={() => {
          paintRef.current?.clear()
        }}
        onExportWav={exportWav}
        onExportPng={exportPng}
        onExportJson={exportJson}
        onImportJson={(text) => {
          void studio.importJson(text)
        }}
        onUndo={undo}
        onRedo={redo}
      />

      <div className="workspace">
        <main className="stage">
          <TransportBar
            settings={settings}
            playing={audio.playing}
            volume={audio.volume}
            status={audio.error ?? studio.status}
            onToggle={toggle}
            onStop={stop}
            onSettings={studio.updateSettings}
            onVolume={audio.setVolume}
          />
          <section className="canvas-card clay" aria-label="Lienzo">
            <nav className="ruler" aria-label="Ir a un compás">
              {Array.from({ length: settings.bars }, (_, i) => (
                <button
                  key={i}
                  type="button"
                  className="ruler-bar"
                  onClick={() => {
                    audio.seek(i / settings.bars)
                  }}
                  aria-label={`Ir al compás ${i + 1}`}
                >
                  {i + 1}
                </button>
              ))}
            </nav>
            <PaintCanvas
              ref={paintRef}
              tool={tool}
              options={options}
              showGrid={showGrid}
              grid={grid}
              stamp={stamp}
              selection={selection}
              emptyHint={
                canvasEmpty && studio.ready
                  ? 'Lienzo vacío. Elige un color y pinta: arriba suena agudo, abajo grave.'
                  : null
              }
              onSelectionChange={setSelection}
              onChange={onChange}
              onHistoryChange={onHistoryChange}
              onPickColor={(color) => {
                setOptions((o) => ({ ...o, color }))
                setTool('brush')
              }}
              getPlayhead={audio.getPlayhead}
              describe={describe}
            />
            <p className="hint">
              El tiempo avanza de izquierda a derecha. El color elige el timbre, el brillo y la
              opacidad el volumen, y una mancha alta suena como ruido.
            </p>
          </section>
        </main>

        <ToolPanel
          tool={tool}
          options={options}
          settings={settings}
          showGrid={showGrid}
          onTool={setTool}
          onOptions={(patch) => {
            setOptions((o) => ({ ...o, ...patch }))
          }}
          onSettings={studio.updateSettings}
          onShowGrid={setShowGrid}
        />
        <LibraryPanel
          items={studio.library}
          selection={selection}
          activeStampId={tool === 'stamp' ? (stamp?.id ?? null) : null}
          onSaveSelection={async (name, kind) => {
            if (!selection) return false
            const ok = await studio.saveRegion(selection, name, kind)
            if (ok) setSelection(null)
            return ok
          }}
          onDeleteSelection={() => {
            if (!selection) return
            paintRef.current?.eraseRect(selection)
            setSelection(null)
          }}
          onUse={(item) => {
            void selectStamp(item)
          }}
          onPreview={(item) => {
            void previewItem(item)
          }}
          onRename={(item, name) => {
            void studio.renameLibraryItem(item, name)
          }}
          onDelete={(item) => {
            if (stamp?.id === item.id) setStamp(null)
            void studio.deleteLibraryItem(item.id)
          }}
        />
      </div>
    </div>
  )
}
