import type { BandImage } from '../mapping/raster'
import { estimatePlayhead } from '../mapping/timing'
import type { PositionReport } from '../mapping/timing'
import { PROCESSOR_NAME } from './protocol'
import type { FromWorklet, ToWorklet } from './protocol'
import type { RenderedAudio } from './render'
import workletUrl from './scanner.worklet.ts?worker&url'

/**
 * Puente entre la interfaz y el hilo de audio. Guarda la última configuración para enviarla
 * cuando el AudioContext se crea (los navegadores exigen un gesto del usuario para iniciar audio).
 */
export class AudioEngine {
  private ctx: AudioContext | null = null
  private node: AudioWorkletNode | null = null
  private starting: Promise<void> | null = null
  private preview: AudioBufferSourceNode | null = null

  private config: { columns: number; freqs: Float32Array } | null = null
  private image: BandImage | null = null
  private loop = { seconds: 8, loop: true }
  private volume = 0.8
  private report: PositionReport = { pos: 0, loopSamples: 1, frame: 0, playing: false }

  onEnded: (() => void) | null = null

  get started(): boolean {
    return this.node !== null
  }

  /** Crea el contexto y el worklet. Debe llamarse desde un gesto del usuario (clic, tecla). */
  async start(): Promise<void> {
    this.starting ??= this.init()
    await this.starting
    if (this.ctx && this.ctx.state !== 'running') await this.ctx.resume()
  }

  private async init(): Promise<void> {
    const ctx = new AudioContext({ latencyHint: 'interactive' })
    await ctx.audioWorklet.addModule(workletUrl)
    const node = new AudioWorkletNode(ctx, PROCESSOR_NAME, {
      numberOfInputs: 0,
      outputChannelCount: [2],
    })
    node.port.onmessage = (e: MessageEvent<FromWorklet>) => {
      this.handle(e.data)
    }
    node.connect(ctx.destination)
    this.ctx = ctx
    this.node = node
    if (this.config) this.post({ type: 'configure', ...this.config })
    if (this.image) this.sendImage(this.image)
    this.post({ type: 'loop', ...this.loop })
    this.post({ type: 'volume', value: this.volume })
  }

  private handle(msg: FromWorklet): void {
    if (msg.type === 'position') {
      this.report = {
        pos: msg.pos,
        loopSamples: msg.loopSamples,
        frame: msg.frame,
        playing: msg.playing,
      }
    } else {
      this.onEnded?.()
    }
  }

  private post(msg: ToWorklet, transfer: Transferable[] = []): void {
    this.node?.port.postMessage(msg, transfer)
  }

  configure(columns: number, freqs: Float32Array): void {
    this.config = { columns, freqs }
    this.image = null
    this.post({ type: 'configure', columns, freqs })
  }

  setImage(image: BandImage): void {
    this.image = image
    this.sendImage(image)
  }

  private sendImage(image: BandImage): void {
    if (!this.node) return
    // Se envía una copia transferible: la original queda para reenviarla si hiciera falta.
    const amp = image.amp.slice()
    const timbre = image.timbre.slice()
    this.post({ type: 'image', amp, timbre }, [amp.buffer, timbre.buffer])
  }

  setLoop(seconds: number, loop: boolean): void {
    this.loop = { seconds, loop }
    this.post({ type: 'loop', seconds, loop })
  }

  setVolume(value: number): void {
    this.volume = value
    this.post({ type: 'volume', value })
  }

  async play(): Promise<void> {
    await this.start()
    this.stopPreview()
    this.report = { ...this.report, playing: true, frame: this.nowFrame() }
    this.post({ type: 'play', playing: true })
  }

  pause(): void {
    this.report = { ...this.report, playing: false }
    this.post({ type: 'play', playing: false })
  }

  seek(fraction: number): void {
    const pos = Math.floor(fraction * this.report.loopSamples)
    this.report = { ...this.report, pos, frame: this.nowFrame() }
    this.post({ type: 'seek', fraction })
  }

  private nowFrame(): number {
    return this.ctx ? this.ctx.currentTime * this.ctx.sampleRate : 0
  }

  /** Posición visible del cabezal en [0, 1], calculada con el reloj de audio. */
  playhead(): number {
    const ctx = this.ctx
    if (!ctx) return estimatePlayhead(this.report, 0, 0, this.loop.loop)
    const latency = (ctx.outputLatency || ctx.baseLatency || 0) * ctx.sampleRate
    return estimatePlayhead(this.report, this.nowFrame(), latency, this.loop.loop)
  }

  /** Reproduce un audio ya renderizado (vista previa de la librería). */
  async playBuffer(audio: RenderedAudio): Promise<void> {
    await this.start()
    const ctx = this.ctx
    if (!ctx) return
    this.stopPreview()
    const buffer = ctx.createBuffer(2, audio.left.length, audio.sampleRate)
    buffer.copyToChannel(audio.left, 0)
    buffer.copyToChannel(audio.right, 1)
    const source = ctx.createBufferSource()
    source.buffer = buffer
    source.connect(ctx.destination)
    source.start()
    this.preview = source
  }

  private stopPreview(): void {
    this.preview?.stop()
    this.preview = null
  }

  get sampleRate(): number {
    return this.ctx?.sampleRate ?? 44100
  }

  async dispose(): Promise<void> {
    this.node?.disconnect()
    this.node = null
    this.starting = null
    if (this.ctx) await this.ctx.close()
    this.ctx = null
  }
}
