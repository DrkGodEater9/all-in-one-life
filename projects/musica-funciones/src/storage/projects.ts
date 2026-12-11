import { sanitizeProject } from '../model/validate';
import type { Project } from '../model/types';

/** Subconjunto de la Web Storage API; permite probar el repositorio con un almacenamiento en memoria. */
export type KeyValueStore = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

const PREFIX = 'musica-funciones';
const LIBRARY_KEY = `${PREFIX}:proyectos`;
const DRAFT_KEY = `${PREFIX}:borrador`;

export interface ProjectSummary {
  id: string;
  name: string;
  updatedAt: number;
  voices: number;
}

function readJson(store: KeyValueStore, key: string): unknown {
  try {
    const raw = store.getItem(key);
    return raw === null ? null : (JSON.parse(raw) as unknown);
  } catch {
    return null;
  }
}

/**
 * Repositorio de composiciones en el almacenamiento local del navegador.
 * Todo lo que se lee pasa por `sanitizeProject`, así un dato corrupto nunca rompe la app.
 */
export class ProjectRepository {
  private readonly store: KeyValueStore;

  constructor(store: KeyValueStore) {
    this.store = store;
  }

  list(): Project[] {
    const raw = readJson(this.store, LIBRARY_KEY);
    if (!Array.isArray(raw)) return [];
    return raw
      .map(sanitizeProject)
      .filter((p): p is Project => p !== null)
      .sort((a, b) => b.updatedAt - a.updatedAt);
  }

  summaries(): ProjectSummary[] {
    return this.list().map((p) => ({
      id: p.id,
      name: p.name,
      updatedAt: p.updatedAt,
      voices: p.voices.length,
    }));
  }

  get(id: string): Project | null {
    return this.list().find((p) => p.id === id) ?? null;
  }

  /** Guarda (o reemplaza si ya existe el id). Lanza un error si el navegador no tiene espacio. */
  save(project: Project): Project {
    const saved = { ...project, updatedAt: Date.now() };
    const others = this.list().filter((p) => p.id !== project.id);
    this.store.setItem(LIBRARY_KEY, JSON.stringify([saved, ...others]));
    return saved;
  }

  remove(id: string): void {
    this.store.setItem(LIBRARY_KEY, JSON.stringify(this.list().filter((p) => p.id !== id)));
  }

  /** Borrador de trabajo: se guarda solo, para no perder cambios al recargar la página. */
  loadDraft(): Project | null {
    return sanitizeProject(readJson(this.store, DRAFT_KEY));
  }

  saveDraft(project: Project): void {
    try {
      this.store.setItem(DRAFT_KEY, JSON.stringify(project));
    } catch {
      // Sin espacio o almacenamiento bloqueado: el borrador es una comodidad, no es crítico.
    }
  }
}

/** Almacenamiento del navegador si está disponible; si no (modo privado estricto), uno en memoria. */
export function browserStore(): KeyValueStore {
  try {
    const probe = `${PREFIX}:probe`;
    window.localStorage.setItem(probe, '1');
    window.localStorage.removeItem(probe);
    return window.localStorage;
  } catch {
    return memoryStore();
  }
}

export function memoryStore(): KeyValueStore {
  const data = new Map<string, string>();
  return {
    getItem: (k) => data.get(k) ?? null,
    setItem: (k, v) => void data.set(k, String(v)),
    removeItem: (k) => void data.delete(k),
  };
}

/** Exporta un proyecto como JSON legible para compartirlo o respaldarlo. */
export const projectToJson = (project: Project): string => JSON.stringify(project, null, 2);

/** Lee un JSON importado. Devuelve null si no es un proyecto válido. */
export function projectFromJson(text: string): Project | null {
  try {
    return sanitizeProject(JSON.parse(text) as unknown);
  } catch {
    return null;
  }
}
