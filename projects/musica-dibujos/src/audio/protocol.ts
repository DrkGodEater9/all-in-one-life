import type { ScannerCore } from './dsp/scanner-core'

export const PROCESSOR_NAME = 'scanner'

/** Mensajes del hilo principal al AudioWorklet. */
export type ToWorklet =
  | { type: 'configure'; columns: number; freqs: Float32Array }
  | { type: 'image'; amp: Float32Array; timbre: Uint8Array }
  | { type: 'loop'; seconds: number; loop: boolean }
  | { type: 'play'; playing: boolean }
  | { type: 'seek'; fraction: number }
  | { type: 'volume'; value: number }

/** Mensajes del AudioWorklet al hilo principal. */
export type FromWorklet =
  | { type: 'position'; pos: number; loopSamples: number; frame: number; playing: boolean }
  | { type: 'ended' }

export function applyMessage(core: ScannerCore, msg: ToWorklet): void {
  switch (msg.type) {
    case 'configure':
      core.configure(msg.columns, msg.freqs)
      break
    case 'image':
      core.setImage(msg.amp, msg.timbre)
      break
    case 'loop':
      core.setLoop(msg.seconds, msg.loop)
      break
    case 'play':
      core.setPlaying(msg.playing)
      break
    case 'seek':
      core.seek(msg.fraction)
      break
    case 'volume':
      core.setVolume(msg.value)
      break
  }
}
