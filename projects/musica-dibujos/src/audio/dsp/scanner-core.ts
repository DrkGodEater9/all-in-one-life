import { columnAt } from '../../mapping/timing'
import { buildWavetables, harmonicLevelFor, TABLE_SIZE } from './wavetables'
import type { Wavetables } from './wavetables'

/** Códigos de timbre del raster (ver `TIMBRE_CODE` en mapping/raster). */
const SOFT = 1
const BRIGHT = 2
const NOISE = 3

/** Amplitud por debajo de la cual un oscilador se considera apagado y se salta. */
const SILENCE = 1e-5
/** Constante de tiempo de las rampas de amplitud: evita clics entre columnas. */
const RAMP_SECONDS = 0.006
/** Ancho aproximado de las bandas de ruido. */
const NOISE_BANDWIDTH_HZ = 180
const NOISE_GAIN = 9
/** Ganancia de un único oscilador; con N activos se divide por sqrt(N). */
const HEADROOM = 0.5

/**
 * Motor del escáner: un banco de osciladores (síntesis aditiva) en el que cada banda del lienzo
 * es un oscilador con frecuencia fija y amplitud igual al brillo de la columna que se está leyendo.
 *
 * Es código puro (sin Web Audio) para poder usarlo igual en el AudioWorklet, en la exportación
 * a WAV y en las pruebas. `process` no reserva memoria: el recolector de basura en el hilo de
 * audio provoca cortes.
 */
export class ScannerCore {
  readonly sampleRate: number
  private readonly tables: Wavetables
  private readonly rampK: number
  private readonly noiseK: number

  private columns = 0
  private bands = 0
  private inc = new Float32Array(0)
  private level = new Uint8Array(0)
  private panL = new Float32Array(0)
  private panR = new Float32Array(0)
  private phase = new Float32Array(0)
  private cur = new Float32Array(0)
  private curTimbre = new Uint8Array(0)
  private noise = new Float32Array(0)

  private amp: Float32Array | null = null
  private timbre: Uint8Array | null = null

  private loopSamples: number
  private loop = true
  private playing = false
  private pos = 0
  private volume = 0.8
  private gain = 0
  private rng = 0x9e3779b9

  constructor(sampleRate: number) {
    this.sampleRate = sampleRate
    this.tables = buildWavetables()
    this.rampK = 1 - Math.exp(-1 / (RAMP_SECONDS * sampleRate))
    this.noiseK = Math.min(1, (2 * Math.PI * NOISE_BANDWIDTH_HZ) / sampleRate)
    this.loopSamples = sampleRate * 8
  }

  /** Define la rejilla (columnas) y la frecuencia de cada banda. Reserva memoria: no llamar en `process`. */
  configure(columns: number, freqs: Float32Array): void {
    const B = freqs.length
    this.columns = columns
    this.bands = B
    this.inc = new Float32Array(B)
    this.level = new Uint8Array(B)
    this.panL = new Float32Array(B)
    this.panR = new Float32Array(B)
    this.phase = new Float32Array(B)
    this.cur = new Float32Array(B)
    this.curTimbre = new Uint8Array(B)
    this.noise = new Float32Array(B)
    for (let b = 0; b < B; b++) {
      this.inc[b] = freqs[b] / this.sampleRate
      this.level[b] = harmonicLevelFor(freqs[b], this.sampleRate)
      // Graves al centro y agudos más abiertos, alternando lados: estéreo amplio sin esfuerzo.
      const spread = B > 1 ? b / (B - 1) : 0
      const pan = (b % 2 === 0 ? -1 : 1) * 0.6 * spread
      const angle = ((pan + 1) * Math.PI) / 4
      this.panL[b] = Math.cos(angle)
      this.panR[b] = Math.sin(angle)
    }
    this.amp = null
    this.timbre = null
  }

  /** Recibe la imagen (columnas x bandas). Se ignora si no coincide con la configuración. */
  setImage(amp: Float32Array, timbre: Uint8Array): void {
    const size = this.columns * this.bands
    if (amp.length !== size || timbre.length !== size) return
    this.amp = amp
    this.timbre = timbre
  }

  /** Cambia la duración del loop conservando la posición relativa del cabezal. */
  setLoop(seconds: number, loop: boolean): void {
    const next = Math.max(1, Math.round(seconds * this.sampleRate))
    this.pos = Math.floor((this.pos / this.loopSamples) * next)
    this.loopSamples = next
    this.loop = loop
  }

  setPlaying(playing: boolean): void {
    this.playing = playing
  }

  seek(fraction: number): void {
    const f = Math.min(1, Math.max(0, fraction))
    this.pos = Math.min(this.loopSamples - 1, Math.floor(f * this.loopSamples))
  }

  setVolume(volume: number): void {
    this.volume = Math.min(1, Math.max(0, volume))
  }

  get state(): { pos: number; loopSamples: number; playing: boolean } {
    return { pos: this.pos, loopSamples: this.loopSamples, playing: this.playing }
  }

  /**
   * Llena un bloque de audio estéreo. Devuelve `true` si el loop terminó en este bloque
   * (solo ocurre con el loop desactivado).
   */
  process(L: Float32Array, R: Float32Array): boolean {
    const n = L.length
    L.fill(0)
    R.fill(0)
    const amp = this.amp
    const tim = this.timbre
    if (!amp || !tim || this.bands === 0) return false

    const B = this.bands
    const base = columnAt(this.pos, this.loopSamples, this.columns) * B
    const k = this.rampK
    const nk = this.noiseK
    let rng = this.rng
    let active = 0

    for (let b = 0; b < B; b++) {
      const target = this.playing ? amp[base + b] : 0
      let a = this.cur[b]
      if (target === 0 && a < SILENCE) {
        this.cur[b] = 0
        continue
      }
      if (target > 0) {
        active++
        this.curTimbre[b] = tim[base + b]
      }
      const code = this.curTimbre[b]
      const table =
        code === SOFT
          ? this.tables.soft[this.level[b]]
          : code === BRIGHT
            ? this.tables.bright[this.level[b]]
            : this.tables.sine
      const inc = this.inc[b]
      const gl = this.panL[b]
      const gr = this.panR[b]
      let ph = this.phase[b]
      let nz = this.noise[b]
      for (let i = 0; i < n; i++) {
        a += (target - a) * k
        const idx = ph * TABLE_SIZE
        const j = idx | 0
        let s = table[j] + (table[j + 1] - table[j]) * (idx - j)
        if (code === NOISE) {
          // Ruido de banda: una senoide modulada en amplitud por ruido blanco filtrado.
          rng ^= rng << 13
          rng ^= rng >>> 17
          rng ^= rng << 5
          const white = (rng >>> 0) / 2147483648 - 1
          nz += (white - nz) * nk
          s *= nz * NOISE_GAIN
        }
        const v = a * s
        L[i] += v * gl
        R[i] += v * gr
        ph += inc
        if (ph >= 1) ph -= 1
      }
      this.phase[b] = ph
      this.noise[b] = nz
      this.cur[b] = a
    }
    this.rng = rng

    // Normalización por densidad: muchas bandas activas no deben saturar la salida.
    const targetGain = active > 0 ? HEADROOM / Math.sqrt(active) : this.gain
    let g = this.gain
    const vol = this.volume
    for (let i = 0; i < n; i++) {
      g += (targetGain - g) * k
      // Saturación suave (tanh) como limitador final.
      L[i] = Math.tanh(L[i] * g * vol)
      R[i] = Math.tanh(R[i] * g * vol)
    }
    this.gain = g

    if (!this.playing) return false
    this.pos += n
    if (this.pos < this.loopSamples) return false
    if (this.loop) {
      this.pos %= this.loopSamples
      return false
    }
    this.pos = 0
    this.playing = false
    return true
  }
}
