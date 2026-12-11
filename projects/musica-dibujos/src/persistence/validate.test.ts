import { describe, expect, it } from 'vitest'
import { DEFAULT_SETTINGS, LIMITS } from '../domain/defaults'
import { parseLibraryItem, parseProject, parseProjectFile, parseSettings } from './validate'

const PNG = 'data:image/png;base64,iVBORw0KGgo='

describe('validación', () => {
  it('corrige configuraciones fuera de rango y tipos inválidos', () => {
    const s = parseSettings({ bpm: 9999, bars: 'x', scale: 'inventada', loop: false })
    expect(s.bpm).toBe(LIMITS.bpm.max)
    expect(s.bars).toBe(DEFAULT_SETTINGS.bars)
    expect(s.scale).toBe(DEFAULT_SETTINGS.scale)
    expect(s.loop).toBe(false)
  })

  it('descarta proyectos sin id y acepta imagen nula', () => {
    expect(parseProject({ name: 'x' })).toBeNull()
    const p = parseProject({ id: 'a', name: '', image: 'no-es-blob' })
    expect(p?.name).toBe('Sin título')
    expect(p?.image).toBeNull()
  })

  it('exige imagen y tamaño en los elementos de librería', () => {
    expect(parseLibraryItem({ id: 'a', kind: 'rhythm', width: 10, height: 10 })).toBeNull()
    const item = parseLibraryItem({
      id: 'a',
      kind: 'rhythm',
      width: 10,
      height: 5,
      image: new Blob(['x']),
    })
    expect(item?.width).toBe(10)
    expect(item?.kind).toBe('rhythm')
  })

  it('lee un archivo exportado y descarta lo inválido', () => {
    expect(parseProjectFile('no es json')).toBeNull()
    expect(parseProjectFile(JSON.stringify({ format: 'otro' }))).toBeNull()
    const file = parseProjectFile(
      JSON.stringify({
        format: 'musica-dibujos',
        version: 2,
        project: { id: 'p', name: 'Demo', settings: { bpm: 90 }, image: PNG },
        library: [
          { id: 'l1', name: 'Ok', kind: 'pattern', width: 4, height: 4, image: PNG },
          { id: 'l2', name: 'Sin imagen', kind: 'pattern', width: 4, height: 4, image: 'http://x' },
        ],
      }),
    )
    expect(file?.project.settings.bpm).toBe(90)
    expect(file?.project.image).toBe(PNG)
    expect(file?.library.map((i) => i.id)).toEqual(['l1'])
  })
})
