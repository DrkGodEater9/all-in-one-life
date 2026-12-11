import { describe, expect, it } from 'vitest'
import { columnAt, estimatePlayhead, loopSeconds, snapBeat, totalBeats } from './timing'

describe('tiempo', () => {
  it('4 compases de 4/4 a 120 BPM duran 8 segundos', () => {
    expect(totalBeats({ beatsPerBar: 4, bars: 4 })).toBe(16)
    expect(loopSeconds({ bpm: 120, beatsPerBar: 4, bars: 4 })).toBeCloseTo(8)
    expect(loopSeconds({ bpm: 60, beatsPerBar: 3, bars: 2 })).toBeCloseTo(6)
  })

  it('calcula la columna que lee el escáner', () => {
    expect(columnAt(0, 1000, 10)).toBe(0)
    expect(columnAt(999, 1000, 10)).toBe(9)
    expect(columnAt(500, 1000, 10)).toBe(5)
    expect(columnAt(2000, 1000, 10)).toBe(9)
  })

  it('cuantiza al paso de la rejilla', () => {
    expect(snapBeat(1.13, 0.25)).toBe(1.25)
    expect(snapBeat(1.1, 0.25)).toBe(1)
    expect(snapBeat(1.1, 0)).toBe(1.1)
  })

  it('extrapola el cabezal con el reloj de audio y compensa la latencia', () => {
    const report = { pos: 900, loopSamples: 1000, frame: 5000, playing: true }
    expect(estimatePlayhead(report, 5050, 0, true)).toBeCloseTo(0.95)
    // Da la vuelta al llegar al final del loop.
    expect(estimatePlayhead(report, 5200, 0, true)).toBeCloseTo(0.1)
    // La latencia de salida atrasa el dibujo para que coincida con lo que se oye.
    expect(estimatePlayhead(report, 5050, 100, true)).toBeCloseTo(0.85)
    // Sin loop se detiene en el final.
    expect(estimatePlayhead(report, 5400, 0, false)).toBe(1)
    // En pausa no avanza.
    expect(estimatePlayhead({ ...report, playing: false }, 9999, 0, true)).toBeCloseTo(0.9)
  })
})
