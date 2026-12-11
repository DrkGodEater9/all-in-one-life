import { useEffect, useRef } from 'react'
import type { Project } from '../domain/types'
import { ThemeSwitch } from './ThemeSwitch'

export type SaveState = 'saved' | 'pending' | 'error'

interface Props {
  name: string
  currentId: string
  projects: Project[]
  saveState: SaveState
  canUndo: boolean
  canRedo: boolean
  exporting: boolean
  onRename: (name: string) => void
  onOpen: (id: string) => void
  onNew: () => void
  onDelete: () => void
  onClear: () => void
  onExportWav: () => void
  onExportPng: () => void
  onExportJson: () => void
  onImportJson: (text: string) => void
  onUndo: () => void
  onRedo: () => void
}

const SAVE_LABEL: Record<SaveState, string> = {
  saved: 'Guardado',
  pending: 'Guardando...',
  error: 'Sin guardar',
}

/**
 * Barra del proyecto: identidad del documento, deshacer/rehacer siempre visibles y las acciones
 * de archivo agrupadas en un menú (se usan poco, así no compiten con el lienzo).
 */
export function ProjectBar(p: Props) {
  const fileRef = useRef<HTMLInputElement>(null)
  const menuRef = useRef<HTMLDetailsElement>(null)

  // Como cualquier menú: se cierra al hacer clic fuera o con Escape (y el foco vuelve al botón).
  useEffect(() => {
    const onPointer = (e: PointerEvent) => {
      const menu = menuRef.current
      if (menu?.open && e.target instanceof Node && !menu.contains(e.target)) menu.open = false
    }
    const onKey = (e: KeyboardEvent) => {
      const menu = menuRef.current
      if (e.key !== 'Escape' || !menu?.open) return
      menu.open = false
      menu.querySelector('summary')?.focus()
    }
    document.addEventListener('pointerdown', onPointer)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('pointerdown', onPointer)
      document.removeEventListener('keydown', onKey)
    }
  }, [])

  /** Cierra el menú y ejecuta la acción elegida. */
  const run = (action: () => void) => {
    if (menuRef.current) menuRef.current.open = false
    action()
  }

  return (
    <header className="topbar clay">
      <h1 className="brand">Música con dibujos</h1>

      <div className="topbar-project">
        <label className="field project-name">
          <span>Proyecto</span>
          <input
            value={p.name}
            onChange={(e) => {
              p.onRename(e.target.value)
            }}
          />
        </label>
        <label className="field">
          <span>Abrir</span>
          <select
            value={p.currentId}
            onChange={(e) => {
              p.onOpen(e.target.value)
            }}
          >
            {p.projects.map((proj) => (
              <option key={proj.id} value={proj.id}>
                {proj.name || 'Sin título'}
              </option>
            ))}
          </select>
        </label>
        <span className={`save-state save-${p.saveState}`}>{SAVE_LABEL[p.saveState]}</span>
      </div>

      <div className="topbar-actions">
        <button
          type="button"
          className="btn"
          onClick={p.onUndo}
          disabled={!p.canUndo}
          aria-keyshortcuts="Control+Z"
        >
          Deshacer
        </button>
        <button
          type="button"
          className="btn"
          onClick={p.onRedo}
          disabled={!p.canRedo}
          aria-keyshortcuts="Control+Shift+Z"
        >
          Rehacer
        </button>

        <details className="menu" ref={menuRef}>
          <summary className="btn">Archivo</summary>
          <div className="menu-panel clay" role="group" aria-label="Acciones de archivo">
            <button
              type="button"
              className="btn menu-item"
              onClick={() => {
                run(p.onNew)
              }}
            >
              Nuevo proyecto
            </button>
            <hr />
            <button
              type="button"
              className="btn menu-item"
              onClick={() => {
                run(p.onExportWav)
              }}
              disabled={p.exporting}
            >
              {p.exporting ? 'Exportando audio...' : 'Exportar audio (WAV)'}
            </button>
            <button
              type="button"
              className="btn menu-item"
              onClick={() => {
                run(p.onExportPng)
              }}
            >
              Exportar imagen (PNG)
            </button>
            <button
              type="button"
              className="btn menu-item"
              onClick={() => {
                run(p.onExportJson)
              }}
            >
              Exportar proyecto (JSON)
            </button>
            <button
              type="button"
              className="btn menu-item"
              onClick={() => {
                run(() => fileRef.current?.click())
              }}
            >
              Importar proyecto (JSON)
            </button>
            <hr />
            <button
              type="button"
              className="btn menu-item"
              onClick={() => {
                run(() => {
                  if (window.confirm('¿Limpiar todo el lienzo? Puedes deshacerlo con Ctrl+Z.'))
                    p.onClear()
                })
              }}
            >
              Limpiar lienzo
            </button>
            <button
              type="button"
              className="btn menu-item btn-danger"
              onClick={() => {
                run(() => {
                  if (window.confirm('¿Eliminar este proyecto? No se puede deshacer.')) p.onDelete()
                })
              }}
            >
              Eliminar proyecto
            </button>
          </div>
        </details>
        <input
          ref={fileRef}
          type="file"
          accept="application/json,.json"
          hidden
          onChange={(e) => {
            const file = e.target.files?.[0]
            e.target.value = ''
            if (file) void file.text().then(p.onImportJson)
          }}
        />
        <ThemeSwitch />
      </div>
    </header>
  )
}
