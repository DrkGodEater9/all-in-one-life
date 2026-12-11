import { useRef } from 'react'
import type { Project } from '../domain/types'

interface Props {
  name: string
  currentId: string
  projects: Project[]
  canUndo: boolean
  canRedo: boolean
  onRename: (name: string) => void
  onOpen: (id: string) => void
  onNew: () => void
  onDelete: () => void
  onExportJson: () => void
  onExportPng: () => void
  onImportJson: (text: string) => void
  onUndo: () => void
  onRedo: () => void
  onClear: () => void
}

export function ProjectBar(p: Props) {
  const fileRef = useRef<HTMLInputElement>(null)
  return (
    <section className="project-bar" aria-label="Proyecto">
      <label className="field project-name">
        <span>Nombre del proyecto</span>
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
      <div className="button-row">
        <button type="button" className="btn" onClick={p.onNew}>
          Nuevo
        </button>
        <button
          type="button"
          className="btn"
          onClick={p.onUndo}
          disabled={!p.canUndo}
          title="Deshacer (Ctrl+Z)"
        >
          Deshacer
        </button>
        <button
          type="button"
          className="btn"
          onClick={p.onRedo}
          disabled={!p.canRedo}
          title="Rehacer (Ctrl+Shift+Z)"
        >
          Rehacer
        </button>
        <button type="button" className="btn" onClick={p.onClear}>
          Limpiar lienzo
        </button>
        <button type="button" className="btn" onClick={p.onExportPng}>
          Exportar PNG
        </button>
        <button type="button" className="btn" onClick={p.onExportJson}>
          Exportar JSON
        </button>
        <button
          type="button"
          className="btn"
          onClick={() => {
            fileRef.current?.click()
          }}
        >
          Importar JSON
        </button>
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
        <button
          type="button"
          className="btn btn-danger"
          onClick={() => {
            if (window.confirm('¿Eliminar este proyecto? No se puede deshacer.')) p.onDelete()
          }}
        >
          Eliminar
        </button>
      </div>
    </section>
  )
}
