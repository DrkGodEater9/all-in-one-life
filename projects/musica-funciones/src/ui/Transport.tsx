import { useEffect, useRef, type Dispatch } from 'react';
import type { ProjectAction } from '../model/projectReducer';
import type { Project } from '../model/types';
import { LIMITS } from '../model/validate';
import { NOTE_NAMES, SCALES, SCALE_IDS } from '../music/scales';
import { NumberField, RangeField, SelectField } from './fields';

interface Props {
  project: Project;
  dispatch: Dispatch<ProjectAction>;
  playing: boolean;
  onToggle: () => void;
  getBeat: () => number | null;
  cycleBeats: number | null;
}

/** Posición "compás.pulso" que se actualiza sola en cada fotograma, sin re-renderizar la app. */
function Position({ getBeat, beatsPerBar }: { getBeat: () => number | null; beatsPerBar: number }) {
  const ref = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    let frame = 0;
    const loop = () => {
      const beat = getBeat();
      if (ref.current) {
        const b = beat ?? 0;
        const bar = Math.floor(b / beatsPerBar) + 1;
        const inBar = Math.floor(b % beatsPerBar) + 1;
        ref.current.textContent = `${bar}.${inBar}`;
      }
      frame = requestAnimationFrame(loop);
    };
    frame = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(frame);
  }, [getBeat, beatsPerBar]);
  return (
    <span className="position" aria-label="Posición (compás.pulso)" ref={ref}>
      1.1
    </span>
  );
}

export function Transport({ project, dispatch, playing, onToggle, getBeat, cycleBeats }: Props) {
  const update = (patch: Partial<Project>) => dispatch({ type: 'update', patch });
  const scale = SCALES[project.scale];
  const cycleText =
    cycleBeats === null
      ? 'El conjunto no se repite en menos de 256 pulsos'
      : `El conjunto se repite cada ${cycleBeats} pulsos (${+(cycleBeats / project.beatsPerBar).toFixed(2)} compases)`;

  return (
    <section className="transport panel" aria-label="Transporte y ajustes globales">
      <div className="transport-main">
        <button
          type="button"
          className={`btn-primary play${playing ? ' is-playing' : ''}`}
          aria-pressed={playing}
          onClick={onToggle}
          aria-keyshortcuts="Space"
        >
          {playing ? 'Detener' : 'Reproducir'}
        </button>
        <Position getBeat={getBeat} beatsPerBar={project.beatsPerBar} />
        <span className="cycle">{cycleText}</span>
      </div>
      <div className="transport-grid">
        <RangeField
          label="Tempo"
          value={project.bpm}
          min={LIMITS.bpm[0]}
          max={LIMITS.bpm[1]}
          step={1}
          format={(v) => `${v} BPM`}
          onChange={(bpm) => update({ bpm })}
        />
        <SelectField
          label="Compás"
          value={project.beatsPerBar}
          options={[2, 3, 4, 5, 6, 7].map((v) => ({ value: v, label: `${v}/4` }))}
          onChange={(beatsPerBar) => update({ beatsPerBar })}
        />
        <RangeField
          label="Swing"
          value={project.swing}
          min={0}
          max={0.5}
          step={0.01}
          format={(v) => `${Math.round(v * 100)}%`}
          onChange={(swing) => update({ swing })}
        />
        <SelectField
          label="Tónica"
          value={project.root}
          options={NOTE_NAMES.map((name, value) => ({ value, label: name }))}
          onChange={(root) => update({ root })}
        />
        <SelectField
          label="Escala"
          value={project.scale}
          options={SCALE_IDS.map((id) => ({ value: id, label: SCALES[id].name }))}
          onChange={(s) => update({ scale: s })}
        />
        <NumberField
          label="Octava base"
          value={project.baseOctave}
          min={LIMITS.baseOctave[0]}
          max={LIMITS.baseOctave[1]}
          onChange={(v) => v !== null && update({ baseOctave: Math.round(v) })}
        />
      </div>
      <p className="scale-info">
        {scale.name}: {scale.mood}. Semitonos {scale.steps.join(' ')}.
      </p>
    </section>
  );
}
