import { describe, expect, it } from 'vitest';
import { createProject, createVoice } from '../model/defaults';
import { PROJECT_TEMPLATES, VOICE_TEMPLATES, voiceFromTemplate } from '../model/examples';
import { sanitizeProject } from '../model/validate';
import { compileExpression } from '../expr';
import { ProjectRepository, memoryStore, projectFromJson, projectToJson } from './projects';

describe('repositorio de proyectos', () => {
  it('guarda, lista, reemplaza y borra', () => {
    const repo = new ProjectRepository(memoryStore());
    const a = repo.save(createProject({ name: 'A' }));
    repo.save(createProject({ name: 'B' }));
    expect(repo.list()).toHaveLength(2);
    repo.save({ ...a, name: 'A2' });
    expect(repo.list()).toHaveLength(2);
    expect(repo.get(a.id)?.name).toBe('A2');
    repo.remove(a.id);
    expect(repo.summaries().map((s) => s.name)).toEqual(['B']);
  });

  it('ignora datos corruptos en el almacenamiento', () => {
    const store = memoryStore();
    store.setItem('musica-funciones:proyectos', '{no es json');
    expect(new ProjectRepository(store).list()).toEqual([]);
    store.setItem('musica-funciones:proyectos', JSON.stringify([{ hola: 1 }, null]));
    expect(new ProjectRepository(store).list()).toEqual([]);
  });

  it('borrador de trabajo', () => {
    const repo = new ProjectRepository(memoryStore());
    expect(repo.loadDraft()).toBeNull();
    const p = createProject({ name: 'Borrador' });
    repo.saveDraft(p);
    expect(repo.loadDraft()?.name).toBe('Borrador');
  });
});

describe('importar y validar', () => {
  it('ida y vuelta por JSON conserva el proyecto', () => {
    const p = createProject({
      voices: [createVoice({ params: { a: { value: 1, min: 0, max: 2 } } })],
    });
    expect(projectFromJson(projectToJson(p))).toEqual(p);
  });

  it('recorta valores fuera de rango y completa campos faltantes', () => {
    const p = sanitizeProject({
      version: 1,
      bpm: 9999,
      scale: 'inventada',
      voices: [{ stepsPerBeat: 5, volume: 3 }],
    });
    expect(p?.bpm).toBe(300);
    expect(p?.scale).toBe('pentatonic_minor');
    expect(p?.voices[0]?.stepsPerBeat).toBe(4);
    expect(p?.voices[0]?.volume).toBe(1);
    expect(p?.voices[0]?.period).toBeNull();
    expect(p?.exportBars).toBeNull();
  });

  it('rechaza lo que no es un proyecto', () => {
    expect(projectFromJson('[]')).toBeNull();
    expect(projectFromJson('{"version": 2, "voices": []}')).toBeNull();
    expect(projectFromJson('nada')).toBeNull();
  });
});

describe('ejemplos incluidos', () => {
  it('todas las plantillas de voz compilan', () => {
    for (const t of VOICE_TEMPLATES) {
      const r = compileExpression(voiceFromTemplate(t).expression);
      expect(r.ok, `${t.title}: ${r.ok ? '' : r.message}`).toBe(true);
    }
  });

  it('todos los proyectos de ejemplo son válidos y compilan', () => {
    for (const t of PROJECT_TEMPLATES) {
      const p = t.build();
      expect(sanitizeProject(JSON.parse(JSON.stringify(p)))).toEqual(p);
      for (const v of p.voices) expect(compileExpression(v.expression).ok).toBe(true);
    }
  });
});
