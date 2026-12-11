import { useEffect, useRef, useState } from 'react'
import type { SyntheticEvent } from 'react'
import type { LibraryItem, LibraryKind } from '../domain/types'
import { LIBRARY_KIND_LABELS } from '../domain/types'
import type { Rect } from '../editor/paint'

interface Props {
  items: LibraryItem[]
  selection: Rect | null
  activeStampId: string | null
  onSaveSelection: (name: string, kind: LibraryKind) => Promise<boolean>
  onDeleteSelection: () => void
  onUse: (item: LibraryItem) => void
  onPreview: (item: LibraryItem) => void
  onRename: (item: LibraryItem, name: string) => void
  onDelete: (item: LibraryItem) => void
}

type Filter = LibraryKind | 'all'

const KINDS: LibraryKind[] = ['sound', 'rhythm', 'pattern']

const PLURALS: Record<Filter, string> = {
  all: 'elementos',
  sound: 'sonidos',
  rhythm: 'ritmos',
  pattern: 'patrones',
}

function Thumbnail({ item }: { item: LibraryItem }) {
  const ref = useRef<HTMLImageElement>(null)
  useEffect(() => {
    const url = URL.createObjectURL(item.image)
    if (ref.current) ref.current.src = url
    return () => {
      URL.revokeObjectURL(url)
    }
  }, [item.image])
  return (
    <span className="thumb" aria-hidden="true">
      <img ref={ref} alt="" />
    </span>
  )
}

export function LibraryPanel(p: Props) {
  const [filter, setFilter] = useState<Filter>('all')
  const [name, setName] = useState('')
  const [kind, setKind] = useState<LibraryKind>('pattern')
  const visible = filter === 'all' ? p.items : p.items.filter((i) => i.kind === filter)

  const onSubmit = (e: SyntheticEvent) => {
    e.preventDefault()
    const trimmed = name.trim()
    if (!trimmed) return
    void p.onSaveSelection(trimmed, kind).then((ok) => {
      if (ok) setName('')
    })
  }

  return (
    <section className="panel library" aria-label="Librería de sonidos, ritmos y patrones">
      <header className="library-head">
        <h2>Librería</h2>
        <div className="tabs" role="group" aria-label="Filtrar librería">
          {(['all', ...KINDS] as Filter[]).map((f) => (
            <button
              key={f}
              type="button"
              className={`btn btn-small${filter === f ? ' is-active' : ''}`}
              aria-pressed={filter === f}
              onClick={() => {
                setFilter(f)
              }}
            >
              {f === 'all' ? 'Todo' : LIBRARY_KIND_LABELS[f]}
            </button>
          ))}
        </div>
      </header>

      {p.selection ? (
        <form className="save-form" onSubmit={onSubmit}>
          <label className="field">
            <span>Nombre de la selección</span>
            <input
              value={name}
              onChange={(e) => {
                setName(e.target.value)
              }}
              placeholder="Por ejemplo: groove de bombo"
              required
            />
          </label>
          <label className="field">
            <span>Tipo</span>
            <select
              value={kind}
              onChange={(e) => {
                const k = KINDS.find((x) => x === e.target.value)
                if (k) setKind(k)
              }}
            >
              {KINDS.map((k) => (
                <option key={k} value={k}>
                  {LIBRARY_KIND_LABELS[k]}
                </option>
              ))}
            </select>
          </label>
          <button type="submit" className="btn btn-primary">
            Guardar en la librería
          </button>
          <button type="button" className="btn" onClick={p.onDeleteSelection}>
            Borrar lo seleccionado
          </button>
        </form>
      ) : (
        <p className="hint">
          Usa la herramienta Selección para marcar parte del dibujo y guardarla aquí como sonido,
          ritmo o patrón.
        </p>
      )}

      {visible.length === 0 ? (
        <div className="empty-state">
          <p className="empty-title">
            {p.items.length === 0 ? 'Tu librería está vacía' : `Todavía no hay ${PLURALS[filter]}`}
          </p>
          <p className="hint">
            Pulsa S (Selección), arrastra sobre una parte del dibujo y guárdala con un nombre.
            Después la escuchas aquí o la estampas con el botón Usar.
          </p>
        </div>
      ) : (
        <ul className="library-list">
          {visible.map((item) => (
            <li
              key={item.id}
              className={`library-item${p.activeStampId === item.id ? ' is-active' : ''}`}
            >
              <Thumbnail item={item} />
              <div className="library-info">
                <input
                  className="library-name"
                  defaultValue={item.name}
                  aria-label={`Nombre de ${item.name}`}
                  onBlur={(e) => {
                    const v = e.target.value.trim()
                    if (v && v !== item.name) p.onRename(item, v)
                  }}
                />
                <span className="library-meta">
                  {LIBRARY_KIND_LABELS[item.kind]} ·{' '}
                  {item.lengthBeats.toFixed(1).replace(/\.0$/, '')} pulsos
                </span>
              </div>
              <div className="library-actions">
                <button
                  type="button"
                  className="btn btn-small"
                  onClick={() => {
                    p.onPreview(item)
                  }}
                  aria-label={`Escuchar ${item.name}`}
                >
                  Escuchar
                </button>
                <button
                  type="button"
                  className="btn btn-small"
                  onClick={() => {
                    p.onUse(item)
                  }}
                  aria-pressed={p.activeStampId === item.id}
                  aria-label={`Usar ${item.name} como sello`}
                >
                  Usar
                </button>
                <button
                  type="button"
                  className="btn btn-small btn-danger"
                  onClick={() => {
                    p.onDelete(item)
                  }}
                  aria-label={`Eliminar ${item.name}`}
                >
                  Eliminar
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
