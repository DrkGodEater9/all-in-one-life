import { useRef, useState, type Dispatch } from 'react';
import { createProject } from '../model/defaults';
import { PROJECT_TEMPLATES } from '../model/examples';
import type { ProjectAction } from '../model/projectReducer';
import type { Project } from '../model/types';
import { LIMITS } from '../model/validate';
import {
  projectFromJson,
  projectToJson,
  type ProjectRepository,
  type ProjectSummary,
} from '../storage/projects';
import { downloadFile, slugify } from './download';
import { NumberField } from './fields';

interface Props {
  project: Project;
  dispatch: Dispatch<ProjectAction>;
  repo: ProjectRepository;
  exportBars: number;
  onExportMidi: () => void;
  onExportWav: () => Promise<void>;
  notify: (msg: string) => void;
}

export function ProjectMenu({
  project,
  dispatch,
  repo,
  exportBars,
  onExportMidi,
  onExportWav,
  notify,
}: Props) {
  const openDialog = useRef<HTMLDialogElement>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const [saved, setSaved] = useState<ProjectSummary[]>([]);
  const [rendering, setRendering] = useState(false);

  const load = (p: Project, msg: string) => {
    dispatch({ type: 'replace', project: p });
    notify(msg);
  };

  const save = () => {
    try {
      const p = repo.save(project);
      dispatch({ type: 'update', patch: { updatedAt: p.updatedAt } });
      notify(`Guardado "${project.name}"`);
    } catch {
      notify('No se pudo guardar: el almacenamiento del navegador está lleno o bloqueado');
    }
  };

  const showOpen = () => {
    setSaved(repo.summaries());
    openDialog.current?.showModal();
  };

  const importFile = async (file: File) => {
    if (file.size > 1_000_000) {
      notify('El archivo es demasiado grande para ser una composición');
      return;
    }
    const p = projectFromJson(await file.text());
    if (p) load(p, `Importado "${p.name}"`);
    else notify('El archivo no es una composición válida');
  };

  return (
    <section className="project-menu panel" aria-labelledby="project-title">
      <h2 id="project-title">Composición y exportación</h2>
      <input
        className="project-name"
        aria-label="Nombre de la composición"
        value={project.name}
        maxLength={80}
        onChange={(e) => dispatch({ type: 'update', patch: { name: e.target.value } })}
      />
      <div className="menu-row" role="group" aria-label="Archivo">
        <button type="button" onClick={() => load(createProject(), 'Nueva composición')}>
          Nueva
        </button>
        <button type="button" onClick={save}>
          Guardar
        </button>
        <button type="button" onClick={showOpen}>
          Abrir
        </button>
        <button type="button" onClick={() => fileInput.current?.click()}>
          Importar JSON
        </button>
        <button
          type="button"
          onClick={() =>
            downloadFile(
              projectToJson(project),
              `${slugify(project.name)}.json`,
              'application/json',
            )
          }
        >
          Exportar JSON
        </button>
        <input
          ref={fileInput}
          type="file"
          accept="application/json,.json"
          hidden
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) void importFile(file);
            e.target.value = '';
          }}
        />
      </div>
      <div className="menu-row" role="group" aria-label="Exportar audio">
        <NumberField
          label="Compases a exportar"
          value={project.exportBars}
          allowEmpty
          placeholder={`auto (${exportBars})`}
          min={LIMITS.exportBars[0]}
          max={LIMITS.exportBars[1]}
          hint="Vacío = el ciclo total del proyecto"
          onChange={(v) =>
            dispatch({ type: 'update', patch: { exportBars: v === null ? null : Math.round(v) } })
          }
        />
        <button type="button" onClick={onExportMidi}>
          Exportar MIDI
        </button>
        <button
          type="button"
          disabled={rendering}
          onClick={async () => {
            setRendering(true);
            try {
              await onExportWav();
            } finally {
              setRendering(false);
            }
          }}
        >
          {rendering ? 'Renderizando...' : 'Exportar WAV'}
        </button>
      </div>

      <dialog ref={openDialog} className="dialog panel" aria-labelledby="open-title">
        <h2 id="open-title">Abrir composición</h2>
        <h3>Ejemplos</h3>
        <ul className="list">
          {PROJECT_TEMPLATES.map((t) => (
            <li key={t.title}>
              <button
                type="button"
                onClick={() => {
                  load(t.build(), `Ejemplo "${t.title}" cargado`);
                  openDialog.current?.close();
                }}
              >
                {t.title}
              </button>
              <span>{t.description}</span>
            </li>
          ))}
        </ul>
        <h3>Guardadas en este navegador</h3>
        {saved.length === 0 ? (
          <p className="muted">Todavía no hay composiciones guardadas.</p>
        ) : (
          <ul className="list">
            {saved.map((s) => (
              <li key={s.id}>
                <button
                  type="button"
                  onClick={() => {
                    const p = repo.get(s.id);
                    if (p) load(p, `Abierto "${p.name}"`);
                    openDialog.current?.close();
                  }}
                >
                  {s.name}
                </button>
                <span>
                  {s.voices} voces · {new Date(s.updatedAt).toLocaleString('es')}
                </span>
                <button
                  type="button"
                  className="danger"
                  aria-label={`Borrar ${s.name}`}
                  onClick={() => {
                    if (window.confirm(`¿Borrar "${s.name}"? No se puede deshacer.`)) {
                      repo.remove(s.id);
                      setSaved(repo.summaries());
                    }
                  }}
                >
                  Borrar
                </button>
              </li>
            ))}
          </ul>
        )}
        <form method="dialog">
          <button type="submit">Cerrar</button>
        </form>
      </dialog>
    </section>
  );
}
