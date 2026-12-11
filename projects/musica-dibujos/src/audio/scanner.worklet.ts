import { ScannerCore } from './dsp/scanner-core'
import { applyMessage, PROCESSOR_NAME } from './protocol'
import type { FromWorklet, ToWorklet } from './protocol'

/** Cada cuántos bloques de 128 muestras se informa la posición al hilo principal (~21 ms). */
const REPORT_EVERY = 8

class ScannerProcessor extends AudioWorkletProcessor {
  private readonly core = new ScannerCore(sampleRate)
  private blocks = 0
  /** Canal derecho de respaldo si la salida fuera mono. */
  private scratch = new Float32Array(128)

  constructor() {
    super()
    this.port.onmessage = (e: MessageEvent<ToWorklet>) => {
      applyMessage(this.core, e.data)
      // Tras un cambio de estado se informa enseguida para que la UI no espere un ciclo.
      this.report()
    }
  }

  private send(msg: FromWorklet): void {
    this.port.postMessage(msg)
  }

  private report(): void {
    const { pos, loopSamples, playing } = this.core.state
    this.send({ type: 'position', pos, loopSamples, frame: currentFrame, playing })
  }

  process(_inputs: Float32Array[][], outputs: Float32Array[][]): boolean {
    const out = outputs[0]
    const L = out[0]
    if (this.scratch.length !== L.length) this.scratch = new Float32Array(L.length)
    const R = out.length > 1 ? out[1] : this.scratch
    if (++this.blocks % REPORT_EVERY === 0) this.report()
    const ended = this.core.process(L, R)
    if (ended) {
      this.send({ type: 'ended' })
      this.report()
    }
    return true
  }
}

registerProcessor(PROCESSOR_NAME, ScannerProcessor)
