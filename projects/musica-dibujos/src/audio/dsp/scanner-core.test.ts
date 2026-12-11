import { describe, expect, it } from 'vitest'
import { ScannerCore } from './scanner-core'
import { harmonicLevelFor, HARMONIC_LEVELS } from './wavetables'

const SR = 48000

function run(core: ScannerCore, samples: number): { left: Float32Array; ended: boolean } {
  const left = new Float32Array(samples)
  const L = new Float32Array(128)
  const R = new Float32Array(128)
  let ended = false
  for (let off = 0; off < samples; off += 128) {
    ended = core.process(L, R) || ended
    left.set(L.subarray(0, Math.min(128, samples - off)), off)
  }
  return { left, ended }
}

function rms(x: Float32Array, from = 0): number {
  let s = 0
  for (let i = from; i < x.length; i++) s += x[i] * x[i]
  return Math.sqrt(s / (x.length - from))
}

/** Estima la frecuencia contando cruces por cero ascendentes. */
function zeroCrossingFreq(x: Float32Array, from: number): number {
  let crossings = 0
  for (let i = from + 1; i < x.length; i++) if (x[i - 1] < 0 && x[i] >= 0) crossings++
  return crossings / ((x.length - from) / SR)
}

function singleBand(freq: number, amp: number, timbre = 0, columns = 4): ScannerCore {
  const core = new ScannerCore(SR)
  core.configure(columns, new Float32Array([freq]))
  core.setImage(new Float32Array(columns).fill(amp), new Uint8Array(columns).fill(timbre))
  core.setLoop(1, true)
  return core
}

describe('ScannerCore', () => {
  it('no suena si no está reproduciendo o si el lienzo está vacío', () => {
    const core = singleBand(440, 1)
    expect(rms(run(core, 4800).left)).toBe(0)
    const empty = singleBand(440, 0)
    empty.setPlaying(true)
    expect(rms(run(empty, 4800).left)).toBe(0)
  })

  it('una banda encendida suena a su frecuencia', () => {
    const core = singleBand(440, 1)
    core.setPlaying(true)
    const { left } = run(core, SR / 2)
    expect(rms(left, 4800)).toBeGreaterThan(0.1)
    expect(zeroCrossingFreq(left, 4800)).toBeGreaterThan(430)
    expect(zeroCrossingFreq(left, 4800)).toBeLessThan(450)
  })

  it('la salida nunca supera [-1, 1] ni tiene NaN aunque todo esté encendido', () => {
    const bands = 120
    const columns = 8
    const core = new ScannerCore(SR)
    const freqs = new Float32Array(bands).map((_, i) => 60 * Math.pow(2, i / 20))
    core.configure(columns, freqs)
    core.setImage(
      new Float32Array(columns * bands).fill(1),
      new Uint8Array(columns * bands).fill(2),
    )
    core.setLoop(0.5, true)
    core.setPlaying(true)
    const { left } = run(core, SR / 4)
    for (const v of left) {
      expect(Number.isFinite(v)).toBe(true)
      expect(Math.abs(v)).toBeLessThanOrEqual(1)
    }
  })

  it('al pausar hace un fundido corto en vez de cortar en seco', () => {
    const core = singleBand(220, 1)
    core.setPlaying(true)
    run(core, 4800)
    core.setPlaying(false)
    const { left } = run(core, 4800)
    expect(Math.abs(left[0])).toBeGreaterThan(0)
    expect(rms(left, 3600)).toBeLessThan(1e-3)
  })

  it('con el loop desactivado termina al final y vuelve al inicio', () => {
    const core = singleBand(220, 1)
    core.setLoop(0.05, false)
    core.setPlaying(true)
    const { ended } = run(core, SR / 10)
    expect(ended).toBe(true)
    expect(core.state.playing).toBe(false)
    expect(core.state.pos).toBe(0)
  })

  it('lee la columna que corresponde a la posición', () => {
    // Solo la segunda mitad del lienzo tiene sonido.
    const core = new ScannerCore(SR)
    core.configure(2, new Float32Array([440]))
    core.setImage(new Float32Array([0, 1]), new Uint8Array(2))
    core.setLoop(0.2, true)
    core.setPlaying(true)
    const { left } = run(core, Math.round(SR * 0.2))
    const half = left.length / 2
    expect(rms(left.subarray(0, half - 512))).toBeLessThan(1e-4)
    expect(rms(left.subarray(half + 512))).toBeGreaterThan(0.1)
  })

  it('las ondas ricas limitan sus armónicos bajo Nyquist', () => {
    expect(HARMONIC_LEVELS[harmonicLevelFor(100, SR)]).toBe(32)
    expect(HARMONIC_LEVELS[harmonicLevelFor(5000, SR)]).toBeLessThanOrEqual(4)
    expect(HARMONIC_LEVELS[harmonicLevelFor(5000, SR)] * 5000).toBeLessThan(SR / 2)
  })
})
