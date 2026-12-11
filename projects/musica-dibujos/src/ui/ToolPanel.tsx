import type { PaintOptions, Tool } from '../canvas/PaintCanvas'
import { LIMITS, PALETTE } from '../domain/defaults'
import type { ProjectSettings, TimbreId } from '../domain/types'
import { TIMBRES } from '../domain/types'
import { midiToName, SCALE_IDS, SCALES } from '../mapping/music'
import { TOOL_GROUPS } from './tools'

interface Props {
  tool: Tool
  options: PaintOptions
  settings: ProjectSettings
  showGrid: boolean
  onTool: (t: Tool) => void
  onOptions: (patch: Partial<PaintOptions>) => void
  onSettings: (patch: Partial<ProjectSettings>) => void
  onShowGrid: (v: boolean) => void
}

const ROOT_OPTIONS = Array.from(
  { length: LIMITS.rootMidi.max - LIMITS.rootMidi.min + 1 },
  (_, i) => LIMITS.rootMidi.min + i,
)

const TIMBRE_ORDER: TimbreId[] = ['sine', 'soft', 'bright', 'noise']

/** Formas rellenas solo importa con rectángulo y elipse: se muestra únicamente entonces. */
const SHAPE_TOOLS: Tool[] = ['rect', 'ellipse']

export function ToolPanel(p: Props) {
  const s = p.settings
  const o = p.options
  return (
    <aside className="tool-panel" aria-label="Herramientas y sonido">
      <section className="panel" aria-labelledby="panel-draw">
        <h2 id="panel-draw">Dibujo</h2>

        {TOOL_GROUPS.map((group) => (
          <fieldset key={group.label} className="group">
            <legend className="group-label">{group.label}</legend>
            <div className="tool-grid">
              {group.tools.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  className="btn tool-btn"
                  aria-pressed={p.tool === t.id}
                  aria-keyshortcuts={t.key}
                  title={t.hint}
                  onClick={() => {
                    p.onTool(t.id)
                  }}
                >
                  <span>{t.label}</span>
                  <kbd aria-hidden="true">{t.key}</kbd>
                </button>
              ))}
            </div>
          </fieldset>
        ))}

        <fieldset className="group">
          <legend className="group-label">Color</legend>
          <div className="palette" role="radiogroup" aria-label="Paleta de colores">
            {PALETTE.map((c) => (
              <button
                key={c}
                type="button"
                role="radio"
                aria-checked={o.color === c}
                aria-label={`Color ${c}`}
                className="color-chip"
                style={{ background: c }}
                onClick={() => {
                  p.onOptions({ color: c })
                }}
              />
            ))}
          </div>
          <label className="field field-inline">
            <input
              type="color"
              value={o.color}
              onChange={(e) => {
                p.onOptions({ color: e.target.value })
              }}
            />
            Otro color <span className="mono">{o.color}</span>
          </label>
        </fieldset>

        <fieldset className="group">
          <legend className="group-label">Trazo</legend>
          <label className="field">
            <span>Grosor: {o.size} px</span>
            <input
              type="range"
              min={1}
              max={80}
              step={1}
              value={o.size}
              onChange={(e) => {
                p.onOptions({ size: Number(e.target.value) })
              }}
            />
          </label>
          <label className="field">
            <span>Opacidad (volumen): {Math.round(o.opacity * 100)} %</span>
            <input
              type="range"
              min={0.05}
              max={1}
              step={0.05}
              value={o.opacity}
              onChange={(e) => {
                p.onOptions({ opacity: Number(e.target.value) })
              }}
            />
          </label>
          {SHAPE_TOOLS.includes(p.tool) && (
            <label className="field field-inline">
              <input
                type="checkbox"
                checked={o.fill}
                onChange={(e) => {
                  p.onOptions({ fill: e.target.checked })
                }}
              />
              Formas rellenas
            </label>
          )}
          <label className="field field-inline">
            <input
              type="checkbox"
              checked={p.showGrid}
              onChange={(e) => {
                p.onShowGrid(e.target.checked)
              }}
            />
            Mostrar rejilla de compases y notas
          </label>
        </fieldset>
      </section>

      <section className="panel" aria-labelledby="panel-sound">
        <h2 id="panel-sound">Sonido</h2>
        <label className="field field-inline">
          <input
            type="checkbox"
            checked={s.tuned}
            onChange={(e) => {
              p.onSettings({ tuned: e.target.checked })
            }}
          />
          Afinar a la escala ({SCALES[s.scale].label.toLowerCase()})
        </label>

        <details className="disclosure">
          <summary>Escala y registro</summary>
          <div className="disclosure-body stack">
            <label className="field">
              <span>Escala</span>
              <select
                value={s.scale}
                disabled={!s.tuned}
                onChange={(e) => {
                  const id = SCALE_IDS.find((x) => x === e.target.value)
                  if (id) p.onSettings({ scale: id })
                }}
              >
                {SCALE_IDS.map((id) => (
                  <option key={id} value={id}>
                    {SCALES[id].label}
                  </option>
                ))}
              </select>
            </label>
            <label className="field">
              <span>Nota más grave (tónica)</span>
              <select
                value={s.rootMidi}
                onChange={(e) => {
                  p.onSettings({ rootMidi: Number(e.target.value) })
                }}
              >
                {ROOT_OPTIONS.map((m) => (
                  <option key={m} value={m}>
                    {midiToName(m)}
                  </option>
                ))}
              </select>
            </label>
            <label className="field">
              <span>Octavas: {s.octaves}</span>
              <input
                type="range"
                min={LIMITS.octaves.min}
                max={LIMITS.octaves.max}
                step={1}
                value={s.octaves}
                onChange={(e) => {
                  p.onSettings({ octaves: Number(e.target.value) })
                }}
              />
            </label>
          </div>
        </details>

        <details className="disclosure">
          <summary>Qué suena cada color</summary>
          <ul className="disclosure-body legend-list">
            {TIMBRE_ORDER.map((id) => (
              <li key={id}>
                <strong>{TIMBRES[id].label}</strong>: {TIMBRES[id].colors}. {TIMBRES[id].hint}.
              </li>
            ))}
            <li>Más brillante y opaco suena más fuerte; el negro es silencio.</li>
          </ul>
        </details>
      </section>
    </aside>
  )
}
