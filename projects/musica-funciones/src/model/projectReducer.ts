import { compileExpression } from '../expr';
import { createVoice, newId } from './defaults';
import type { Param, Project, Voice } from './types';
import { LIMITS } from './validate';

export type ProjectAction =
  | { type: 'replace'; project: Project }
  | { type: 'update'; patch: Partial<Omit<Project, 'voices' | 'version'>> }
  | { type: 'addVoice'; voice?: Voice }
  | { type: 'updateVoice'; id: string; patch: Partial<Omit<Voice, 'id'>> }
  | { type: 'setParam'; id: string; name: string; param: Param }
  | { type: 'removeVoice'; id: string }
  | { type: 'duplicateVoice'; id: string }
  | { type: 'moveVoice'; id: string; delta: -1 | 1 };

const DEFAULT_PARAM: Param = { value: 1, min: 0, max: 2 };

/**
 * Mantiene los deslizadores en sincronía con la fórmula: crea uno por cada símbolo libre nuevo,
 * conserva los existentes y quita los que ya no aparecen. Si la fórmula no compila, no toca nada.
 */
export function syncParams(voice: Voice): Voice {
  const r = compileExpression(voice.expression);
  if (!r.ok) return voice;
  const params: Record<string, Param> = {};
  for (const name of r.params) params[name] = voice.params[name] ?? DEFAULT_PARAM;
  const same =
    Object.keys(params).length === Object.keys(voice.params).length &&
    r.params.every((name) => voice.params[name] !== undefined);
  return same ? voice : { ...voice, params };
}

function mapVoice(project: Project, id: string, fn: (v: Voice) => Voice): Project {
  return { ...project, voices: project.voices.map((v) => (v.id === id ? fn(v) : v)) };
}

export function projectReducer(project: Project, action: ProjectAction): Project {
  switch (action.type) {
    case 'replace':
      return action.project;
    case 'update':
      return { ...project, ...action.patch };
    case 'addVoice': {
      if (project.voices.length >= LIMITS.voices) return project;
      const voice = syncParams(
        action.voice ?? createVoice({ name: `Voz ${project.voices.length + 1}` }),
      );
      return { ...project, voices: [...project.voices, voice] };
    }
    case 'updateVoice':
      return mapVoice(project, action.id, (v) => {
        const next = { ...v, ...action.patch };
        return action.patch.expression !== undefined ? syncParams(next) : next;
      });
    case 'setParam':
      return mapVoice(project, action.id, (v) => ({
        ...v,
        params: { ...v.params, [action.name]: action.param },
      }));
    case 'removeVoice':
      return { ...project, voices: project.voices.filter((v) => v.id !== action.id) };
    case 'duplicateVoice': {
      if (project.voices.length >= LIMITS.voices) return project;
      const index = project.voices.findIndex((v) => v.id === action.id);
      const original = project.voices[index];
      if (!original) return project;
      const copy: Voice = {
        ...original,
        id: newId(),
        name: `${original.name} (copia)`,
        solo: false,
      };
      const voices = [...project.voices];
      voices.splice(index + 1, 0, copy);
      return { ...project, voices };
    }
    case 'moveVoice': {
      const index = project.voices.findIndex((v) => v.id === action.id);
      const target = index + action.delta;
      if (index < 0 || target < 0 || target >= project.voices.length) return project;
      const voices = [...project.voices];
      const [moved] = voices.splice(index, 1);
      if (moved) voices.splice(target, 0, moved);
      return { ...project, voices };
    }
  }
}
