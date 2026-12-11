import { LIMITS } from '../domain/defaults'
import type { ProjectSettings } from '../domain/types'
import { loopSeconds } from '../mapping/timing'

interface Props {
  settings: ProjectSettings
  playing: boolean
  volume: number
  status: string
  onToggle: () => void
  onStop: () => void
  onSettings: (patch: Partial<ProjectSettings>) => void
  onVolume: (v: number) => void
}

const BAR_OPTIONS = [1, 2, 4, 8, 16]
const METER_OPTIONS = [2, 3, 4, 5, 6, 7]

/**
 * Transporte pegado al lienzo: lo que se usa todo el tiempo (reproducir, tempo, repetir, volumen)
 * queda visible; la métrica, que se ajusta una vez, va en un desplegable.
 */
export function TransportBar(p: Props) {
  const s = p.settings
  return (
    <section className="transport" aria-label="Reproducción">
      <button
        type="button"
        className="btn btn-primary play-btn"
        onClick={p.onToggle}
        aria-keyshortcuts="Space"
      >
        <span className={`play-icon${p.playing ? ' is-playing' : ''}`} aria-hidden="true" />
        {p.playing ? 'Pausa' : 'Reproducir'}
      </button>
      <button type="button" className="btn" onClick={p.onStop} aria-keyshortcuts="Home">
        Detener
      </button>

      <label className="field field-inline">
        <input
          type="checkbox"
          checked={s.loop}
          onChange={(e) => {
            p.onSettings({ loop: e.target.checked })
          }}
        />
        Repetir
      </label>

      <label className="field field-compact">
        <span>Tempo (BPM)</span>
        <input
          type="number"
          min={LIMITS.bpm.min}
          max={LIMITS.bpm.max}
          value={s.bpm}
          onChange={(e) => {
            const v = Number(e.target.value)
            if (Number.isFinite(v) && v >= LIMITS.bpm.min && v <= LIMITS.bpm.max)
              p.onSettings({ bpm: v })
          }}
        />
      </label>

      <label className="field field-compact volume">
        <span>Volumen {Math.round(p.volume * 100)} %</span>
        <input
          type="range"
          min={0}
          max={1}
          step={0.01}
          value={p.volume}
          onChange={(e) => {
            p.onVolume(Number(e.target.value))
          }}
        />
      </label>

      <details className="disclosure">
        <summary>
          {s.bars} compases de {s.beatsPerBar} pulsos · {loopSeconds(s).toFixed(1)} s
        </summary>
        <div className="disclosure-body">
          <label className="field">
            <span>Compases</span>
            <select
              value={s.bars}
              onChange={(e) => {
                p.onSettings({ bars: Number(e.target.value) })
              }}
            >
              {BAR_OPTIONS.map((b) => (
                <option key={b} value={b}>
                  {b}
                </option>
              ))}
            </select>
          </label>
          <label className="field">
            <span>Pulsos por compás</span>
            <select
              value={s.beatsPerBar}
              onChange={(e) => {
                p.onSettings({ beatsPerBar: Number(e.target.value) })
              }}
            >
              {METER_OPTIONS.map((b) => (
                <option key={b} value={b}>
                  {b}
                </option>
              ))}
            </select>
          </label>
        </div>
      </details>

      <p className="status" role="status" aria-live="polite">
        {p.status}
      </p>
    </section>
  )
}
