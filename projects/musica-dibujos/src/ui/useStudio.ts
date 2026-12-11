import { useCallback, useEffect, useRef, useState } from 'react'
import { paintDemo, seedLibrary } from '../canvas/demo'
import {
  blobToDataUrl,
  canvasToBlob,
  context2d,
  createCanvas,
  dataUrlToBlob,
} from '../canvas/image-io'
import type { PaintCanvasHandle } from '../canvas/PaintCanvas'
import { createProject, DEFAULT_SETTINGS } from '../domain/defaults'
import { newId } from '../domain/ids'
import type { LibraryItem, LibraryKind, Project, ProjectSettings } from '../domain/types'
import type { Rect } from '../editor/paint'
import { PAINT_HEIGHT, PAINT_WIDTH } from '../mapping/raster'
import { totalBeats } from '../mapping/timing'
import { createIndexedDbRepository } from '../persistence/db'
import type { Repository } from '../persistence/db'
import type { SaveState } from './ProjectBar'
import { readPref, writePref } from '../persistence/prefs'
import { parseProjectFile } from '../persistence/validate'
import type { ProjectFile } from '../persistence/validate'

const AUTOSAVE_MS = 800
const LAST_PROJECT = 'last-project'
const LIBRARY_SEEDED = 'library-seeded'

interface Meta {
  id: string
  name: string
  createdAt: number
}

async function demoImage(): Promise<Blob> {
  const canvas = createCanvas(PAINT_WIDTH, PAINT_HEIGHT)
  paintDemo(context2d(canvas))
  return canvasToBlob(canvas)
}

/**
 * Estado del estudio: proyecto abierto, lista de proyectos y librería. La imagen vive en el
 * lienzo (`getPaint`); aquí solo se guarda y se carga.
 */
export function useStudio(getPaint: () => PaintCanvasHandle | null) {
  const repoRef = useRef<Repository | null>(null)
  const [ready, setReady] = useState(false)
  const [meta, setMeta] = useState<Meta>({ id: '', name: '', createdAt: 0 })
  const [settings, setSettings] = useState<ProjectSettings>(DEFAULT_SETTINGS)
  const [projects, setProjects] = useState<Project[]>([])
  const [library, setLibrary] = useState<LibraryItem[]>([])
  const [status, setStatus] = useState('')
  /** Cambia cada vez que la imagen se modifica; dispara el autoguardado. */
  const [revision, setRevision] = useState(0)
  const [saveState, setSaveState] = useState<SaveState>('saved')
  const persistent = useRef(true)

  const repo = useCallback((): Repository => {
    repoRef.current ??= createIndexedDbRepository()
    return repoRef.current
  }, [])

  const load = useCallback(
    async (p: Project) => {
      setMeta({ id: p.id, name: p.name, createdAt: p.createdAt })
      setSettings(p.settings)
      writePref(LAST_PROJECT, p.id)
      await getPaint()?.load(p.image)
    },
    [getPaint],
  )

  const refreshProjects = useCallback(async () => {
    setProjects(await repo().listProjects())
  }, [repo])

  // Carga inicial (una sola vez, aunque el modo estricto monte el efecto dos veces).
  const initStarted = useRef(false)
  useEffect(() => {
    if (initStarted.current) return
    initStarted.current = true
    const init = async () => {
      try {
        const r = repo()
        const list = await r.listProjects()
        const lastId = readPref(LAST_PROJECT)
        let project = list.find((p) => p.id === lastId) ?? list.at(0) ?? null
        if (!project) {
          project = createProject(newId(), 'Mi primer dibujo', Date.now(), await demoImage())
          await r.saveProject(project)
          list.push(project)
        }
        let items = await r.listLibrary()
        if (items.length === 0 && readPref(LIBRARY_SEEDED) === null) {
          items = await seedLibrary(newId, Date.now())
          await Promise.all(items.map((i) => r.saveLibraryItem(i)))
          writePref(LIBRARY_SEEDED, '1')
        }
        setProjects(list)
        setLibrary(items)
        await load(project)
      } catch {
        // Sin IndexedDB (por ejemplo, algunos modos privados) la app funciona sin guardar.
        persistent.current = false
        await load(createProject(newId(), 'Mi primer dibujo', Date.now(), await demoImage()))
        setStatus('No se pudo abrir el almacenamiento local: los cambios no se guardarán.')
      }
      setReady(true)
    }
    void init()
  }, [repo, load])

  const currentProject = useCallback(async (): Promise<Project> => {
    const image = (await getPaint()?.toBlob()) ?? null
    return {
      version: 2,
      id: meta.id,
      name: meta.name,
      settings,
      image,
      createdAt: meta.createdAt,
      updatedAt: Date.now(),
    }
  }, [getPaint, meta, settings])

  const saveNow = useCallback(async () => {
    if (!persistent.current || !meta.id) return
    await repo().saveProject(await currentProject())
  }, [repo, meta.id, currentProject])

  // Autoguardado con espera: solo cuando el usuario se detiene un momento.
  useEffect(() => {
    if (!ready || !meta.id) return
    const timer = setTimeout(() => {
      saveNow()
        .then(async () => {
          setSaveState(persistent.current ? 'saved' : 'error')
          await refreshProjects()
        })
        .catch(() => {
          setSaveState('error')
          setStatus('No se pudo guardar el proyecto.')
        })
    }, AUTOSAVE_MS)
    return () => {
      clearTimeout(timer)
    }
  }, [ready, meta.id, revision, settings, meta.name, saveNow, refreshProjects])

  const markChanged = useCallback(() => {
    setRevision((r) => r + 1)
    setSaveState('pending')
  }, [])

  const updateSettings = useCallback((patch: Partial<ProjectSettings>) => {
    setSettings((s) => ({ ...s, ...patch }))
    setSaveState('pending')
  }, [])

  const rename = useCallback((name: string) => {
    setMeta((m) => ({ ...m, name }))
    setSaveState('pending')
  }, [])

  const newProject = useCallback(async () => {
    await saveNow()
    const p = createProject(newId(), `Dibujo ${new Date().toLocaleString('es')}`, Date.now())
    if (persistent.current) await repo().saveProject(p)
    await load(p)
    await refreshProjects()
    setStatus('Proyecto nuevo creado.')
  }, [repo, saveNow, load, refreshProjects])

  const openProject = useCallback(
    async (id: string) => {
      await saveNow()
      const p = await repo().getProject(id)
      if (!p) return
      await load(p)
      await refreshProjects()
      setStatus(`Abierto: ${p.name}`)
    },
    [repo, saveNow, load, refreshProjects],
  )

  const deleteProject = useCallback(async () => {
    await repo().deleteProject(meta.id)
    const list = await repo().listProjects()
    let next = list.at(0)
    if (!next) {
      next = createProject(newId(), 'Dibujo nuevo', Date.now())
      await repo().saveProject(next)
    }
    await load(next)
    await refreshProjects()
    setStatus('Proyecto eliminado.')
  }, [repo, meta.id, load, refreshProjects])

  const exportJson = useCallback(async (): Promise<string> => {
    const project = await currentProject()
    const file: ProjectFile = {
      format: 'musica-dibujos',
      version: 2,
      project: { ...project, image: project.image ? await blobToDataUrl(project.image) : null },
      library: await Promise.all(
        library.map(async (i) => ({ ...i, image: await blobToDataUrl(i.image) })),
      ),
    }
    return JSON.stringify(file)
  }, [currentProject, library])

  const importJson = useCallback(
    async (text: string) => {
      const parsed = parseProjectFile(text)
      if (!parsed) {
        setStatus('El archivo no es un proyecto válido.')
        return
      }
      await saveNow()
      const { project: raw } = parsed
      // Se importa como copia para no pisar un proyecto existente con el mismo id.
      const project: Project = {
        ...raw,
        id: newId(),
        image: raw.image ? await dataUrlToBlob(raw.image) : null,
        updatedAt: Date.now(),
      }
      const known = new Set(library.map((i) => i.id))
      const added: LibraryItem[] = await Promise.all(
        parsed.library
          .filter((i) => !known.has(i.id))
          .map(async (i) => ({ ...i, image: await dataUrlToBlob(i.image) })),
      )
      if (persistent.current) {
        await repo().saveProject(project)
        await Promise.all(added.map((i) => repo().saveLibraryItem(i)))
        setLibrary(await repo().listLibrary())
      }
      await load(project)
      await refreshProjects()
      setStatus(`Importado: ${project.name} (${added.length} elementos nuevos en la librería)`)
    },
    [repo, saveNow, library, load, refreshProjects],
  )

  const saveRegion = useCallback(
    async (rect: Rect, name: string, kind: LibraryKind): Promise<boolean> => {
      const handle = getPaint()
      if (!handle || rect.width === 0 || rect.height === 0) return false
      const item: LibraryItem = {
        version: 2,
        id: newId(),
        name,
        kind,
        width: rect.width,
        height: rect.height,
        originY: rect.y,
        lengthBeats: (rect.width / PAINT_WIDTH) * totalBeats(settings),
        image: await handle.crop(rect),
        createdAt: Date.now(),
      }
      await repo().saveLibraryItem(item)
      setLibrary(await repo().listLibrary())
      setStatus(`Guardado en la librería: ${name}`)
      return true
    },
    [repo, getPaint, settings],
  )

  const renameLibraryItem = useCallback(
    async (item: LibraryItem, name: string) => {
      await repo().saveLibraryItem({ ...item, name })
      setLibrary(await repo().listLibrary())
    },
    [repo],
  )

  const deleteLibraryItem = useCallback(
    async (id: string) => {
      await repo().deleteLibraryItem(id)
      setLibrary(await repo().listLibrary())
      setStatus('Elemento eliminado de la librería.')
    },
    [repo],
  )

  return {
    ready,
    saveState,
    meta,
    settings,
    projects,
    library,
    status,
    setStatus,
    markChanged,
    updateSettings,
    rename,
    newProject,
    openProject,
    deleteProject,
    exportJson,
    importJson,
    saveRegion,
    renameLibraryItem,
    deleteLibraryItem,
  }
}
