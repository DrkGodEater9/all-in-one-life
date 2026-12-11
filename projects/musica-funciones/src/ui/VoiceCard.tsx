import { memo, useId, type CSSProperties, type Dispatch } from 'react';
import { INSTRUMENTS } from '../audio/instruments';
import type { ProjectAction } from '../model/projectReducer';
import { INSTRUMENT_IDS, STEPS_PER_BEAT_OPTIONS, type Voice } from '../model/types';
import { LIMITS } from '../model/validate';
import type { MusicContext, ResolvedVoice } from '../music/sequencer';
import { CheckField, NumberField, RangeField, SelectField } from './fields';
import { FunctionGraph } from './FunctionGraph';

interface Props {
  rv: ResolvedVoice;
  index: number;
  /** Color propio de la voz (borde, gráfica, cursor). */
  color: string;
  total: number;
  music: MusicContext;
  dispatch: Dispatch<ProjectAction>;
  getBeat: () => number | null;
}

const ROLE_OPTIONS = [
  { value: 'melody', label: 'Melodía' },
  { value: 'chords', label: 'Acordes' },
  { value: 'rhythm', label: 'Ritmo' },
] as const;

const RESOLUTION_LABELS: Record<number, string> = {
  1: '1 por pulso (negras)',
  2: '2 por pulso (corcheas)',
  3: '3 por pulso (tresillos)',
  4: '4 por pulso (semicorcheas)',
  6: '6 por pulso (tresillos de corchea)',
  8: '8 por pulso (fusas)',
};

const RHYTHM_RULES = [
  { value: 'boolean', label: 'Booleana: suena si f ≠ 0' },
  { value: 'threshold', label: 'Umbral: suena si f > θ' },
  { value: 'zeroCross', label: 'Cruce por cero ascendente' },
  { value: 'intChange', label: 'Cambio de valor entero' },
  { value: 'probability', label: 'Probabilidad: f en [0, 1]' },
] as const;

const fmtNum = (v: number) => (Number.isInteger(v) ? String(v) : v.toFixed(2));

function VoiceCardImpl({ rv, index, color, total, music, dispatch, getBeat }: Props) {
  const { voice } = rv;
  const formulaId = useId();
  const errorId = useId();
  const update = (patch: Partial<Omit<Voice, 'id'>>) =>
    dispatch({ type: 'updateVoice', id: voice.id, patch });
  const isRhythm = voice.role === 'rhythm';

  let info = '';
  if (rv.fn) {
    const parts: string[] = [];
    if (voice.domain === 'periodic') {
      parts.push(
        rv.period !== null
          ? `Periodo ${fmtNum(rv.period)} ${rv.period === 1 ? 'pulso' : 'pulsos'}${rv.periodDetected ? ' (detectado)' : ''}`
          : 'Sin periodo detectado en 64 pulsos',
      );
    } else {
      parts.push(`Tramo [0, ${fmtNum(voice.segmentEnd)}) × ${voice.repeats ?? '∞'}`);
    }
    if (!isRhythm && voice.rangeMode !== 'direct')
      parts.push(`y en [${fmtNum(rv.yMin)}, ${fmtNum(rv.yMax)}]`);
    info = parts.join(' · ');
  }

  return (
    <article
      className={`voice panel${voice.muted ? ' is-muted' : ''}`}
      style={{ '--voice': color } as CSSProperties}
      aria-labelledby={`${formulaId}-title`}
    >
      <header className="voice-head">
        <h3 id={`${formulaId}-title`} className="sr-only">
          Voz {index + 1}: {voice.name}
        </h3>
        <input
          className="voice-name"
          aria-label="Nombre de la voz"
          value={voice.name}
          maxLength={40}
          onChange={(e) => update({ name: e.target.value })}
        />
        <SelectField
          label="Tipo"
          value={voice.role}
          options={ROLE_OPTIONS}
          onChange={(role) => update({ role })}
        />
        <SelectField
          label="Instrumento"
          value={voice.instrument}
          options={INSTRUMENT_IDS.map((id) => ({ value: id, label: INSTRUMENTS[id].name }))}
          onChange={(instrument) => update({ instrument })}
        />
        <div className="voice-actions" role="group" aria-label="Acciones de la voz">
          <button
            type="button"
            aria-pressed={voice.muted}
            className={voice.muted ? 'on' : ''}
            onClick={() => update({ muted: !voice.muted })}
            title="Silenciar (mute)"
          >
            M
          </button>
          <button
            type="button"
            aria-pressed={voice.solo}
            className={voice.solo ? 'on' : ''}
            onClick={() => update({ solo: !voice.solo })}
            title="Solo"
          >
            S
          </button>
          <button
            type="button"
            disabled={index === 0}
            onClick={() => dispatch({ type: 'moveVoice', id: voice.id, delta: -1 })}
            aria-label="Subir voz"
            title="Subir"
          >
            ↑
          </button>
          <button
            type="button"
            disabled={index === total - 1}
            onClick={() => dispatch({ type: 'moveVoice', id: voice.id, delta: 1 })}
            aria-label="Bajar voz"
            title="Bajar"
          >
            ↓
          </button>
          <button
            type="button"
            disabled={total >= LIMITS.voices}
            onClick={() => dispatch({ type: 'duplicateVoice', id: voice.id })}
            title="Duplicar"
          >
            Duplicar
          </button>
          <button
            type="button"
            className="danger"
            onClick={() => dispatch({ type: 'removeVoice', id: voice.id })}
            title="Eliminar"
          >
            Eliminar
          </button>
        </div>
      </header>

      <div className="formula">
        <label htmlFor={formulaId}>f(t, x, i, n) =</label>
        <input
          id={formulaId}
          className={rv.error ? 'invalid' : ''}
          value={voice.expression}
          spellCheck={false}
          autoCapitalize="off"
          autoComplete="off"
          aria-invalid={rv.error ? true : undefined}
          aria-describedby={errorId}
          onChange={(e) => update({ expression: e.target.value })}
        />
      </div>
      <p id={errorId} className={rv.error ? 'error' : 'info'} aria-live="polite">
        {rv.error ? (
          <>
            {rv.error.message} (posición {rv.error.position + 1}). Sigue sonando la última versión
            válida.
          </>
        ) : (
          info
        )}
      </p>

      <FunctionGraph rv={rv} music={music} color={color} getBeat={getBeat} />

      {Object.keys(voice.params).length > 0 && (
        <fieldset className="params">
          <legend>Parámetros</legend>
          {Object.entries(voice.params).map(([name, p]) => (
            <div key={name} className="param">
              <RangeField
                label={name}
                value={p.value}
                min={p.min}
                max={p.max}
                step={(p.max - p.min) / 200}
                format={fmtNum}
                onChange={(value) =>
                  dispatch({ type: 'setParam', id: voice.id, name, param: { ...p, value } })
                }
              />
              <NumberField
                label="mín"
                value={p.min}
                step={0.1}
                onChange={(v) =>
                  v !== null &&
                  v < p.max &&
                  dispatch({
                    type: 'setParam',
                    id: voice.id,
                    name,
                    param: { ...p, min: v, value: Math.max(v, p.value) },
                  })
                }
              />
              <NumberField
                label="máx"
                value={p.max}
                step={0.1}
                onChange={(v) =>
                  v !== null &&
                  v > p.min &&
                  dispatch({
                    type: 'setParam',
                    id: voice.id,
                    name,
                    param: { ...p, max: v, value: Math.min(v, p.value) },
                  })
                }
              />
            </div>
          ))}
        </fieldset>
      )}

      <div className="mixer">
        <RangeField
          label="Volumen"
          value={voice.volume}
          min={0}
          max={1}
          step={0.01}
          format={(v) => `${Math.round(v * 100)}%`}
          onChange={(volume) => update({ volume })}
        />
        <RangeField
          label="Paneo"
          value={voice.pan}
          min={-1}
          max={1}
          step={0.05}
          format={(v) =>
            Math.abs(v) < 0.01
              ? 'centro'
              : v < 0
                ? `${Math.round(-v * 100)}% izq.`
                : `${Math.round(v * 100)}% der.`
          }
          onChange={(pan) => update({ pan })}
        />
      </div>

      <details className="settings">
        <summary>Ajustes de la voz</summary>
        <div className="settings-grid">
          <SelectField
            label="Dominio"
            value={voice.domain}
            options={[
              { value: 'periodic', label: 'Cíclica (periódica)' },
              { value: 'segment', label: 'Tramo [0, X) en loop' },
            ]}
            onChange={(domain) => update({ domain })}
          />
          {voice.domain === 'periodic' ? (
            <NumberField
              label="Periodo (pulsos)"
              value={voice.period}
              allowEmpty
              placeholder="auto"
              min={LIMITS.period[0]}
              max={LIMITS.period[1]}
              step={0.25}
              hint="Vacío = detectar automáticamente"
              onChange={(period) => update({ period })}
            />
          ) : (
            <>
              <NumberField
                label="X: fin del tramo (pulsos)"
                value={voice.segmentEnd}
                min={LIMITS.segmentEnd[0]}
                max={LIMITS.segmentEnd[1]}
                step={0.25}
                onChange={(v) => v !== null && update({ segmentEnd: v })}
              />
              <NumberField
                label="Repeticiones"
                value={voice.repeats}
                allowEmpty
                placeholder="∞"
                min={1}
                max={LIMITS.repeats[1]}
                hint="Vacío = infinitas"
                onChange={(repeats) =>
                  update({ repeats: repeats === null ? null : Math.round(repeats) })
                }
              />
            </>
          )}
          <SelectField
            label="Resolución"
            value={voice.stepsPerBeat}
            options={STEPS_PER_BEAT_OPTIONS.map((v) => ({
              value: v,
              label: RESOLUTION_LABELS[v] ?? String(v),
            }))}
            onChange={(stepsPerBeat) => update({ stepsPerBeat })}
          />
          {isRhythm ? (
            <>
              <SelectField
                label="Regla de ritmo"
                value={voice.rhythmRule}
                options={RHYTHM_RULES}
                onChange={(rhythmRule) => update({ rhythmRule })}
              />
              {voice.rhythmRule === 'threshold' && (
                <NumberField
                  label="Umbral θ"
                  value={voice.threshold}
                  step={0.1}
                  onChange={(v) => v !== null && update({ threshold: v })}
                />
              )}
              {voice.rhythmRule === 'probability' && (
                <NumberField
                  label="Semilla"
                  value={voice.seed}
                  min={0}
                  max={1e6}
                  onChange={(v) => v !== null && update({ seed: Math.round(v) })}
                />
              )}
            </>
          ) : (
            <>
              <SelectField
                label="Rango → notas"
                value={voice.rangeMode}
                options={[
                  { value: 'auto', label: 'Automático (muestreado)' },
                  { value: 'manual', label: 'Manual (y mín / y máx)' },
                  { value: 'direct', label: 'Directo: f(t) es el grado' },
                ]}
                onChange={(rangeMode) => update({ rangeMode })}
              />
              {voice.rangeMode === 'manual' && (
                <>
                  <NumberField
                    label="y mín"
                    value={voice.yMin}
                    step={0.1}
                    onChange={(v) => v !== null && v < voice.yMax && update({ yMin: v })}
                  />
                  <NumberField
                    label="y máx"
                    value={voice.yMax}
                    step={0.1}
                    onChange={(v) => v !== null && v > voice.yMin && update({ yMax: v })}
                  />
                </>
              )}
              {voice.rangeMode !== 'direct' && (
                <>
                  <NumberField
                    label="Grado mínimo"
                    value={voice.degreeMin}
                    min={LIMITS.degree[0]}
                    max={voice.degreeMax}
                    onChange={(v) => v !== null && update({ degreeMin: Math.round(v) })}
                  />
                  <NumberField
                    label="Grado máximo"
                    value={voice.degreeMax}
                    min={voice.degreeMin}
                    max={LIMITS.degree[1]}
                    onChange={(v) => v !== null && update({ degreeMax: Math.round(v) })}
                  />
                </>
              )}
              <CheckField
                label="Ligar notas repetidas"
                checked={voice.tie}
                onChange={(tie) => update({ tie })}
              />
            </>
          )}
          <NumberField
            label="Octava (desplazamiento)"
            value={voice.octave}
            min={LIMITS.voiceOctave[0]}
            max={LIMITS.voiceOctave[1]}
            onChange={(v) => v !== null && update({ octave: Math.round(v) })}
          />
        </div>
      </details>
    </article>
  );
}

/** Memorizado: al mover un deslizador de una voz no se re-renderizan las demás. */
export const VoiceCard = memo(VoiceCardImpl);
