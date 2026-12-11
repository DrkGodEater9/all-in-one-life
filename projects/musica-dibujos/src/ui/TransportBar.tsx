import { LIMITS } from '../domain/defaults'
import type { ProjectSettings } from '../domain/types'
import { loopSeconds } from '../mapping/timing'

interface Props {
  settings: ProjectSettings
  playing: boolean
  volume: number
  exporting: boolean
  onToggle: () => void
  onStop: () => void
  onSettings: (patch: Partial<ProjectSettings>) => void
  onVolume: (v: number) => void
  onExportWav: () => void
}

const BAR_OPTIONS = [1, 2, 4, 8, 16]
const METER_OPTIONS = [2, 3, 4, 5, 6, 7]

export function TransportBar(p: Props) {
  const s = p.settings
  return (
    <section className="transport" aria-label="Reproducción">
      <button
        type="button"
        className="btn btn-primary play-btn"
        onClick={p.onToggle}
        aria-pressed={p.playing}
        title="Reproducir o pausar (Espacio)"
      >
        {p.playing ? 'Pausa' : 'Reproducir'}
      </button>
      <button type="button" className="btn" onClick={p.onStop} title="Detener y volver al inicio">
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
        Loop
      </label>
      <label className="field">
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
      <label className="field">
        <span>Volumen</span>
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
      <span className="loop-length" aria-live="off">
        Loop de {loopSeconds(s).toFixed(1)} s
      </span>
      <button type="button" className="btn" onClick={p.onExportWav} disabled={p.exporting}>
        {p.exporting ? 'Exportando...' : 'Exportar WAV'}
      </button>
    </section>
  )
}
