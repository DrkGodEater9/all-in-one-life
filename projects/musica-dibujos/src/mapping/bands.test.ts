import { describe, expect, it } from 'vitest'
import { buildBands, pitchToRow, rowToPitch, snapPitch } from './bands'
import { midiToFreq } from './music'

const base = { scale: 'pentatonic_major' as const, rootMidi: 48, octaves: 4 }

describe('bandas', () => {
  it('fila 0 es lo más agudo y la última fila lo más grave', () => {
    expect(rowToPitch(0, 100)).toBe(1)
    expect(rowToPitch(99, 100)).toBe(0)
    expect(pitchToRow(rowToPitch(37, 100), 100)).toBeCloseTo(37)
  })

  it('en modo continuo cada fila es una banda y la frecuencia sube hacia arriba', () => {
    const b = buildBands(120, { ...base, tuned: false })
    expect(b.freqs).toHaveLength(120)
    expect(b.freqs[119]).toBeCloseTo(midiToFreq(48), 3)
    expect(b.freqs[0]).toBeCloseTo(midiToFreq(48 + 48), 1)
    for (let y = 1; y < 120; y++) expect(b.freqs[y]).toBeLessThan(b.freqs[y - 1])
    expect(b.guides.filter((g) => g.strong)).toHaveLength(5)
  })

  it('en modo afinado hay una banda por nota de la escala', () => {
    const b = buildBands(240, { ...base, tuned: true })
    expect(b.freqs).toHaveLength(5 * 4 + 1)
    // Todas las filas apuntan a una banda válida y el orden se conserva (más alto = más agudo).
    for (let y = 0; y < 240; y++) {
      expect(b.rowToBand[y]).toBeGreaterThanOrEqual(0)
      expect(b.rowToBand[y]).toBeLessThan(b.freqs.length)
      if (y > 0) expect(b.rowToBand[y]).toBeLessThanOrEqual(b.rowToBand[y - 1])
    }
    expect(b.rowToBand[239]).toBe(0)
    expect(b.rowToBand[0]).toBe(b.freqs.length - 1)
  })

  it('ajusta una altura a la guía más cercana', () => {
    const b = buildBands(240, { ...base, tuned: true })
    const snapped = snapPitch(0.26, b.guides)
    expect(b.guides.some((g) => g.p === snapped)).toBe(true)
    expect(Math.abs(snapped - 0.26)).toBeLessThan(0.05)
  })
})
