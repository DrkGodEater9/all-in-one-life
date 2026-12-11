import { describe, expect, it } from 'vitest'
import {
  freqToMidi,
  midiToFreq,
  midiToName,
  nearestNoteIndex,
  pitchToMidi,
  scaleNotes,
} from './music'

describe('music', () => {
  it('convierte MIDI a frecuencia con La4 = 440 Hz', () => {
    expect(midiToFreq(69)).toBeCloseTo(440)
    expect(midiToFreq(81)).toBeCloseTo(880)
    expect(midiToFreq(57)).toBeCloseTo(220)
  })

  it('freqToMidi es la inversa de midiToFreq', () => {
    for (const m of [24, 48, 60, 69, 100]) expect(freqToMidi(midiToFreq(m))).toBeCloseTo(m)
  })

  it('nombra notas con Do central = C4', () => {
    expect(midiToName(60)).toBe('C4')
    expect(midiToName(69)).toBe('A4')
    expect(midiToName(49)).toBe('C#3')
  })

  it('genera las notas de una escala por octavas e incluye la tónica final', () => {
    expect(scaleNotes(60, 'pentatonic_major', 1)).toEqual([60, 62, 64, 67, 69, 72])
    expect(scaleNotes(48, 'major', 2)).toHaveLength(7 * 2 + 1)
  })

  it('reparte las octavas a la misma altura (escala logarítmica)', () => {
    expect(pitchToMidi(0, 48, 4)).toBe(48)
    expect(pitchToMidi(0.25, 48, 4)).toBe(60)
    expect(pitchToMidi(1, 48, 4)).toBe(96)
  })

  it('encuentra la nota más cercana', () => {
    const notes = [60, 62, 64, 67, 69]
    expect(nearestNoteIndex(63.4, notes)).toBe(2)
    expect(nearestNoteIndex(65.6, notes)).toBe(3)
    expect(nearestNoteIndex(10, notes)).toBe(0)
  })
})
