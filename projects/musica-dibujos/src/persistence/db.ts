import type { LibraryItem, Project } from '../domain/types'
import { parseLibraryItem, parseProject } from './validate'

const DB_NAME = 'musica-dibujos'
const DB_VERSION = 1
const PROJECTS = 'projects'
const LIBRARY = 'library'

type StoreName = typeof PROJECTS | typeof LIBRARY

/** Repositorio local: proyectos y librería en IndexedDB (sin servidor). */
export interface Repository {
  listProjects(): Promise<Project[]>
  getProject(id: string): Promise<Project | null>
  saveProject(project: Project): Promise<void>
  deleteProject(id: string): Promise<void>
  listLibrary(): Promise<LibraryItem[]>
  saveLibraryItem(item: LibraryItem): Promise<void>
  deleteLibraryItem(id: string): Promise<void>
}

function promisify<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => {
      resolve(request.result)
    }
    request.onerror = () => {
      reject(request.error ?? new Error('Error de IndexedDB'))
    }
  })
}

function openDb(): Promise<IDBDatabase> {
  const request = indexedDB.open(DB_NAME, DB_VERSION)
  request.onupgradeneeded = () => {
    const db = request.result
    if (!db.objectStoreNames.contains(PROJECTS)) db.createObjectStore(PROJECTS, { keyPath: 'id' })
    if (!db.objectStoreNames.contains(LIBRARY)) db.createObjectStore(LIBRARY, { keyPath: 'id' })
  }
  return promisify(request)
}

export function createIndexedDbRepository(): Repository {
  let dbPromise: Promise<IDBDatabase> | null = null
  const db = () => (dbPromise ??= openDb())

  async function store(name: StoreName, mode: IDBTransactionMode): Promise<IDBObjectStore> {
    return (await db()).transaction(name, mode).objectStore(name)
  }

  async function all<T>(name: StoreName, parse: (v: unknown) => T | null): Promise<T[]> {
    const rows: unknown[] = await promisify((await store(name, 'readonly')).getAll())
    return rows.map(parse).filter((v): v is T => v !== null)
  }

  return {
    async listProjects() {
      const projects = await all(PROJECTS, parseProject)
      return projects.sort((a, b) => b.updatedAt - a.updatedAt)
    },
    async getProject(id) {
      const row: unknown = await promisify((await store(PROJECTS, 'readonly')).get(id))
      return parseProject(row)
    },
    async saveProject(project) {
      await promisify((await store(PROJECTS, 'readwrite')).put(project))
    },
    async deleteProject(id) {
      await promisify((await store(PROJECTS, 'readwrite')).delete(id))
    },
    async listLibrary() {
      const items = await all(LIBRARY, parseLibraryItem)
      return items.sort((a, b) => b.createdAt - a.createdAt)
    },
    async saveLibraryItem(item) {
      await promisify((await store(LIBRARY, 'readwrite')).put(item))
    },
    async deleteLibraryItem(id) {
      await promisify((await store(LIBRARY, 'readwrite')).delete(id))
    },
  }
}
