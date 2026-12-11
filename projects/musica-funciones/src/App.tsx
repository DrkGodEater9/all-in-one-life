import { useCallback, useEffect, useMemo, useReducer, useRef, useState } from 'react';
import { AudioEngine, type EngineSnapshot } from './audio/engine';
import { renderWav } from './audio/render';
import { projectToMidi } from './export/projectMidi';
import { PROJECT_TEMPLATES, VOICE_TEMPLATES, voiceFromTemplate } from './model/examples';
import { projectReducer } from './model/projectReducer';
import type { Project, Voice } from './model/types';
import { LIMITS } from './model/validate';
import { exportLengthBars, projectContext, projectCycleBeats } from './music/sequencer';
import { nextResolvedState, type ResolvedState } from './music/resolveState';
import { ProjectRepository, browserStore } from './storage/projects';
import { downloadFile, slugify } from './ui/download';
import { HelpPanel } from './ui/HelpPanel';
import { ProjectMenu } from './ui/ProjectMenu';
import { Transport } from './ui/Transport';
import { voiceColor } from './ui/theme';
import { VoiceCard } from './ui/VoiceCard';

const repo = new ProjectRepository(browserStore());

function initialProject(): Project {
  return repo.loadDraft() ?? (PROJECT_TEMPLATES[0] as (typeof PROJECT_TEMPLATES)[number]).build();
}

/**
 * Mantiene las voces resueltas en estado y las recalcula durante el render solo cuando cambian
 * (patrón "estado derivado" de React): sin refs ni efectos extra.
 */
function useResolvedState(voices: readonly Voice[], beatsPerBar: number): ResolvedState {
  const [state, setState] = useState(() => nextResolvedState(null, voices, beatsPerBar));
  if (state.voices !== voices || state.beatsPerBar !== beatsPerBar) {
    const next = nextResolvedState(state, voices, beatsPerBar);
    setState(next);
    return next;
  }
  return state;
}

export function App() {
  const [project, dispatch] = useReducer(projectReducer, undefined, initialProject);
  const [playing, setPlaying] = useState(false);
  const [message, setMessage] = useState('');
  const { resolved, playable } = useResolvedState(project.voices, project.beatsPerBar);
  const music = useMemo(() => projectContext(project), [project]);

  const snapshot: EngineSnapshot = useMemo(
    () => ({ voices: playable, music, bpm: project.bpm, swing: project.swing }),
    [playable, music, project.bpm, project.swing],
  );

  const engineRef = useRef<AudioEngine | null>(null);
  useEffect(() => {
    engineRef.current?.update(snapshot);
  }, [snapshot]);
  useEffect(() => () => void engineRef.current?.dispose(), []);

  const getBeat = useCallback(() => engineRef.current?.currentBeat() ?? null, []);

  const toggle = useCallback(async () => {
    const engine = (engineRef.current ??= new AudioEngine(snapshot));
    if (engine.playing) {
      engine.stop();
      setPlaying(false);
    } else {
      engine.update(snapshot);
      try {
        await engine.start();
        setPlaying(true);
      } catch {
        setMessage('El navegador no permitió iniciar el audio');
      }
    }
  }, [snapshot]);

  // Barra espaciadora = reproducir/detener (salvo mientras se escribe en un campo).
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const typing = target?.closest('input, textarea, select, button, [contenteditable]');
      if (e.code === 'Space' && !typing) {
        e.preventDefault();
        void toggle();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [toggle]);

  // Autoguardado del borrador (con una pequeña espera para no escribir en cada tecla).
  useEffect(() => {
    const id = setTimeout(() => repo.saveDraft(project), 400);
    return () => clearTimeout(id);
  }, [project]);

  // Los mensajes de estado se borran solos.
  useEffect(() => {
    if (!message) return;
    const id = setTimeout(() => setMessage(''), 4000);
    return () => clearTimeout(id);
  }, [message]);

  const cycleBeats = useMemo(() => projectCycleBeats(playable), [playable]);
  const exportBars = exportLengthBars(project, playable);

  const exportMidi = () => {
    const bytes = projectToMidi(
      playable,
      music,
      project.bpm,
      project.swing,
      exportBars * project.beatsPerBar,
    );
    downloadFile(bytes, `${slugify(project.name)}.mid`, 'audio/midi');
    setMessage(`MIDI exportado (${exportBars} compases)`);
  };

  const exportWav = async () => {
    try {
      const bytes = await renderWav(snapshot, exportBars * project.beatsPerBar);
      downloadFile(bytes, `${slugify(project.name)}.wav`, 'audio/wav');
      setMessage(`WAV exportado (${exportBars} compases)`);
    } catch {
      setMessage('No se pudo renderizar el audio en este navegador');
    }
  };

  return (
    <div className="app">
      <header className="app-header">
        <div>
          <h1>Música con funciones</h1>
          <p className="tagline">Cada función matemática es una voz o un ritmo.</p>
        </div>
        <p className="current-project" aria-label="Composición actual">
          {project.name}
        </p>
      </header>

      <Transport
        project={project}
        dispatch={dispatch}
        playing={playing}
        onToggle={() => void toggle()}
        getBeat={getBeat}
        cycleBeats={cycleBeats}
      />

      <main className="voices" aria-label="Voces">
        {resolved.map((rv, index) => (
          <VoiceCard
            key={rv.voice.id}
            rv={rv}
            index={index}
            color={voiceColor(index)}
            total={resolved.length}
            music={music}
            dispatch={dispatch}
            getBeat={getBeat}
          />
        ))}
        {resolved.length === 0 && (
          <div className="empty panel">
            <p>
              <strong>Todavía no hay voces.</strong> Cada voz es una fórmula: su valor elige la nota
              o decide si suena un golpe.
            </p>
            <div className="menu-row">
              <button
                type="button"
                className="btn-primary"
                onClick={() => {
                  const t = VOICE_TEMPLATES[0];
                  if (t) dispatch({ type: 'addVoice', voice: voiceFromTemplate(t) });
                }}
              >
                Agregar una melodía de ejemplo
              </button>
              <button type="button" onClick={() => dispatch({ type: 'addVoice' })}>
                Empezar en blanco
              </button>
            </div>
          </div>
        )}
      </main>

      <div className="add-voice panel">
        <button
          type="button"
          disabled={project.voices.length >= LIMITS.voices}
          onClick={() => dispatch({ type: 'addVoice' })}
        >
          Agregar voz
        </button>
        <label className="field">
          <span>Agregar desde un ejemplo</span>
          <select
            value=""
            disabled={project.voices.length >= LIMITS.voices}
            onChange={(e) => {
              const t = VOICE_TEMPLATES[Number(e.target.value)];
              if (t) dispatch({ type: 'addVoice', voice: voiceFromTemplate(t) });
            }}
          >
            <option value="" disabled>
              Elegir función...
            </option>
            {VOICE_TEMPLATES.map((t, k) => (
              <option key={t.title} value={k}>
                {t.title}: {t.description}
              </option>
            ))}
          </select>
        </label>
      </div>

      <ProjectMenu
        project={project}
        dispatch={dispatch}
        repo={repo}
        exportBars={exportBars}
        onExportMidi={exportMidi}
        onExportWav={exportWav}
        notify={setMessage}
      />

      <HelpPanel />

      <div className="toast" role="status" aria-live="polite">
        {message}
      </div>
    </div>
  );
}
