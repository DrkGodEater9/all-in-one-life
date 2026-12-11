import {
  TICKS_PER_BEAT,
  isAudible,
  stepEvent,
  swingOffset,
  type MusicContext,
  type ResolvedVoice,
} from '../music/sequencer';
import { createChannel, createMaster, playNote } from './instruments';

/** Todo lo que el motor necesita para tocar; se reemplaza entero cada vez que cambia el proyecto. */
export interface EngineSnapshot {
  voices: readonly ResolvedVoice[];
  music: MusicContext;
  bpm: number;
  swing: number;
}

/** Cada cuánto se despierta el planificador (ms) y cuánto programa por adelantado (s). */
const WAKE_MS = 25;
const SCHEDULE_AHEAD_S = 0.12;
const MASTER_GAIN = 0.8;

/**
 * Motor en vivo con el patrón "dos relojes": un temporizador de JavaScript se despierta cada
 * 25 ms y programa en el reloj de audio (preciso a la muestra) los pasos de los próximos 120 ms.
 * Dentro del bucle no se compila nada: solo se evalúan funciones ya compiladas.
 */
export class AudioEngine {
  private ctx: AudioContext | null = null;
  private master: ReturnType<typeof createMaster> | null = null;
  /** Analizador en la salida: mide el nivel para que el fondo reaccione a la música. */
  private analyser: AnalyserNode | null = null;
  private levelBuffer: Float32Array<ArrayBuffer> | null = null;
  private readonly channels = new Map<string, ReturnType<typeof createChannel>>();
  private snapshot: EngineSnapshot;
  private timer: ReturnType<typeof setInterval> | null = null;
  private tick = 0;
  private nextTickTime = 0;
  /** Pares (instante de audio, pulso) de los ticks ya programados, para ubicar el cursor. */
  private marks: { time: number; beat: number }[] = [];

  constructor(snapshot: EngineSnapshot) {
    this.snapshot = snapshot;
  }

  get playing(): boolean {
    return this.timer !== null;
  }

  /** Debe llamarse desde un gesto del usuario (clic): los navegadores lo exigen para sonar. */
  async start(): Promise<void> {
    if (this.playing) return;
    if (!this.ctx) {
      this.ctx = new AudioContext({ latencyHint: 'interactive' });
      this.master = createMaster(this.ctx);
      this.analyser = new AnalyserNode(this.ctx, { fftSize: 512 });
      this.levelBuffer = new Float32Array(this.analyser.fftSize);
      this.master.output.connect(this.analyser);
    }
    await this.ctx.resume();
    const master = this.master as NonNullable<typeof this.master>;
    master.input.gain.cancelScheduledValues(this.ctx.currentTime);
    master.input.gain.setValueAtTime(MASTER_GAIN, this.ctx.currentTime);
    this.syncChannels();
    this.tick = 0;
    this.marks = [];
    this.nextTickTime = this.ctx.currentTime + 0.06;
    this.timer = setInterval(() => this.schedule(), WAKE_MS);
    this.schedule();
  }

  stop(): void {
    if (this.timer !== null) clearInterval(this.timer);
    this.timer = null;
    this.marks = [];
    if (this.ctx && this.master) {
      // Fundido rápido para cortar las notas ya programadas sin chasquidos.
      this.master.input.gain.setTargetAtTime(0, this.ctx.currentTime, 0.02);
    }
  }

  /** Aplica un proyecto nuevo: entra en el siguiente paso, sin reiniciar la reproducción. */
  update(snapshot: EngineSnapshot): void {
    this.snapshot = snapshot;
    this.syncChannels();
  }

  /** Pulso que está sonando ahora mismo, o null si está detenido. */
  currentBeat(): number | null {
    if (!this.ctx || !this.playing) return null;
    const now = this.ctx.currentTime - this.ctx.outputLatency;
    while (this.marks.length > 1 && (this.marks[1] as { time: number }).time <= now)
      this.marks.shift();
    const mark = this.marks[0];
    if (!mark || mark.time > now) return mark ? Math.max(0, mark.beat) : 0;
    return mark.beat + ((now - mark.time) * this.snapshot.bpm) / 60;
  }

  /**
   * Nivel de la salida en [0, 1] (valor eficaz, RMS, escalado). Es barato: lee 512 muestras
   * que el navegador ya tiene calculadas, sin crear objetos.
   */
  level(): number {
    if (!this.analyser || !this.levelBuffer || !this.playing) return 0;
    this.analyser.getFloatTimeDomainData(this.levelBuffer);
    let sum = 0;
    for (const v of this.levelBuffer) sum += v * v;
    return Math.min(1, Math.sqrt(sum / this.levelBuffer.length) * 4);
  }

  async dispose(): Promise<void> {
    this.stop();
    await this.ctx?.close();
    this.ctx = null;
    this.master = null;
    this.analyser = null;
    this.levelBuffer = null;
    this.channels.clear();
  }

  private syncChannels(): void {
    if (!this.ctx || !this.master) return;
    const ids = new Set<string>();
    for (const rv of this.snapshot.voices) {
      const { id, volume, pan } = rv.voice;
      ids.add(id);
      const ch = this.channels.get(id);
      if (ch) {
        ch.gain.gain.setTargetAtTime(volume, this.ctx.currentTime, 0.02);
        ch.panner.pan.setTargetAtTime(pan, this.ctx.currentTime, 0.02);
      } else {
        this.channels.set(id, createChannel(this.ctx, this.master.input, volume, pan));
      }
    }
    for (const [id, ch] of this.channels) {
      if (!ids.has(id)) {
        ch.panner.disconnect();
        this.channels.delete(id);
      }
    }
  }

  private schedule(): void {
    const ctx = this.ctx;
    if (!ctx) return;
    // Si la pestaña estuvo en segundo plano, no intentar recuperar todos los pasos atrasados.
    if (this.nextTickTime < ctx.currentTime - 0.2) this.nextTickTime = ctx.currentTime + 0.02;
    while (this.nextTickTime < ctx.currentTime + SCHEDULE_AHEAD_S) {
      this.scheduleTick(this.tick, this.nextTickTime);
      this.tick++;
      this.nextTickTime += 60 / this.snapshot.bpm / TICKS_PER_BEAT;
    }
  }

  private scheduleTick(tick: number, time: number): void {
    const ctx = this.ctx;
    if (!ctx) return;
    const { voices, music, bpm, swing } = this.snapshot;
    const secPerBeat = 60 / bpm;
    this.marks.push({ time, beat: tick / TICKS_PER_BEAT });
    const anySolo = voices.some((rv) => rv.voice.solo);
    for (const rv of voices) {
      const { voice } = rv;
      if (!rv.fn || !isAudible(voice, anySolo)) continue;
      const ratio = TICKS_PER_BEAT / voice.stepsPerBeat;
      if (tick % ratio !== 0) continue;
      const n = tick / ratio;
      const ev = stepEvent(rv, music, n);
      const channel = this.channels.get(voice.id);
      if (!ev || !channel) continue;
      const at = time + swingOffset(n, voice.stepsPerBeat, swing) * secPerBeat;
      const stepSec = secPerBeat / voice.stepsPerBeat;
      if (ev.kind === 'hit') {
        playNote(ctx, channel.gain, voice.instrument, {
          time: at,
          duration: stepSec,
          midi: music.rootMidi + 12 * voice.octave,
          velocity: ev.velocity,
        });
      } else {
        for (const midi of ev.midis) {
          playNote(ctx, channel.gain, voice.instrument, {
            time: at,
            duration: ev.steps * stepSec * 0.95,
            midi,
            velocity: ev.velocity,
          });
        }
      }
    }
  }
}
