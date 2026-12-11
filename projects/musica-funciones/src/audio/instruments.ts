import type { InstrumentId } from '../model/types';
import { midiToFreq } from '../music/scales';

export interface InstrumentInfo {
  name: string;
  kind: 'melodic' | 'drum';
  /** Programa General MIDI para exportar (los de percusión usan la nota de su pieza). */
  gmProgram: number;
  /** Nota General MIDI de percusión (canal 10). */
  gmDrumNote?: number;
}

export const INSTRUMENTS: Readonly<Record<InstrumentId, InstrumentInfo>> = {
  epiano: { name: 'Piano eléctrico', kind: 'melodic', gmProgram: 4 },
  lead: { name: 'Sinte lead (sierra)', kind: 'melodic', gmProgram: 81 },
  chip: { name: 'Chiptune (cuadrada)', kind: 'melodic', gmProgram: 80 },
  bell: { name: 'Campana FM', kind: 'melodic', gmProgram: 14 },
  bass: { name: 'Bajo sintetizado', kind: 'melodic', gmProgram: 38 },
  pad: { name: 'Pad', kind: 'melodic', gmProgram: 89 },
  pluck: { name: 'Pulsado (pluck)', kind: 'melodic', gmProgram: 25 },
  kick: { name: 'Bombo', kind: 'drum', gmProgram: 0, gmDrumNote: 36 },
  snare: { name: 'Caja', kind: 'drum', gmProgram: 0, gmDrumNote: 38 },
  hihat: { name: 'Hi-hat', kind: 'drum', gmProgram: 0, gmDrumNote: 42 },
  clap: { name: 'Palmas', kind: 'drum', gmProgram: 0, gmDrumNote: 39 },
};

export interface NoteSpec {
  /** Instante de inicio en el reloj del contexto de audio (segundos). */
  time: number;
  /** Duración de la nota en segundos (los golpes la ignoran). */
  duration: number;
  /** Nota MIDI (los golpes de percusión la ignoran). */
  midi: number;
  /** 0..1 */
  velocity: number;
}

const noiseCache = new WeakMap<BaseAudioContext, AudioBuffer>();

/** Un segundo de ruido blanco determinista, compartido por todos los golpes de un contexto. */
function noiseBuffer(ctx: BaseAudioContext): AudioBuffer {
  let buf = noiseCache.get(ctx);
  if (!buf) {
    buf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const data = buf.getChannelData(0);
    let seed = 12345;
    for (let k = 0; k < data.length; k++) {
      seed = (Math.imul(seed, 1103515245) + 12345) | 0;
      data[k] = ((seed >>> 16) & 0x7fff) / 16384 - 1;
    }
    noiseCache.set(ctx, buf);
  }
  return buf;
}

/** Envolvente ADSR sobre un GainNode. Devuelve el instante en que termina el sonido. */
function adsr(
  g: GainNode,
  start: number,
  dur: number,
  peak: number,
  { a, d, s, r }: { a: number; d: number; s: number; r: number },
): number {
  const gain = g.gain;
  const end = start + Math.max(dur, a + 0.01);
  gain.setValueAtTime(0.0001, start);
  gain.linearRampToValueAtTime(peak, start + a);
  gain.setTargetAtTime(peak * s, start + a, d / 3);
  gain.setValueAtTime(Math.max(peak * s, 0.0001), end);
  gain.exponentialRampToValueAtTime(0.0001, end + r);
  return end + r;
}

function osc(ctx: BaseAudioContext, type: OscillatorType, freq: number, detune = 0) {
  return new OscillatorNode(ctx, { type, frequency: freq, detune });
}

function playMelodic(
  ctx: BaseAudioContext,
  out: AudioNode,
  id: InstrumentId,
  { time, duration, midi, velocity }: NoteSpec,
): void {
  const f = midiToFreq(midi);
  const amp = new GainNode(ctx, { gain: 0 });
  amp.connect(out);
  const sources: OscillatorNode[] = [];
  let stopAt: number;

  switch (id) {
    case 'lead': {
      const filter = new BiquadFilterNode(ctx, { type: 'lowpass', frequency: f * 6, Q: 4 });
      filter.connect(amp);
      for (const det of [-6, 6]) {
        const o = osc(ctx, 'sawtooth', f, det);
        o.connect(filter);
        sources.push(o);
      }
      stopAt = adsr(amp, time, duration, 0.18 * velocity, { a: 0.01, d: 0.15, s: 0.7, r: 0.12 });
      break;
    }
    case 'chip': {
      const o = osc(ctx, 'square', f);
      o.connect(amp);
      sources.push(o);
      stopAt = adsr(amp, time, duration, 0.12 * velocity, { a: 0.003, d: 0.05, s: 0.8, r: 0.03 });
      break;
    }
    case 'bell': {
      // Síntesis FM: una moduladora (relación 3.5) cambia la frecuencia de la portadora.
      const carrier = osc(ctx, 'sine', f);
      const modulator = osc(ctx, 'sine', f * 3.5);
      const index = new GainNode(ctx, { gain: 0 });
      index.gain.setValueAtTime(f * 2.5, time);
      index.gain.exponentialRampToValueAtTime(f * 0.05, time + 1.2);
      modulator.connect(index).connect(carrier.frequency);
      carrier.connect(amp);
      sources.push(carrier, modulator);
      stopAt = adsr(amp, time, Math.min(duration, 0.05), 0.3 * velocity, {
        a: 0.002,
        d: 1.2,
        s: 0.0001,
        r: 1.2,
      });
      break;
    }
    case 'bass': {
      const filter = new BiquadFilterNode(ctx, { type: 'lowpass', Q: 6 });
      filter.frequency.setValueAtTime(f * 8, time);
      filter.frequency.exponentialRampToValueAtTime(f * 2, time + 0.25);
      filter.connect(amp);
      const saw = osc(ctx, 'sawtooth', f);
      const sub = osc(ctx, 'sine', f / 2);
      saw.connect(filter);
      sub.connect(amp);
      sources.push(saw, sub);
      stopAt = adsr(amp, time, duration, 0.32 * velocity, { a: 0.005, d: 0.2, s: 0.6, r: 0.06 });
      break;
    }
    case 'pad': {
      const filter = new BiquadFilterNode(ctx, { type: 'lowpass', frequency: f * 3, Q: 0.7 });
      filter.connect(amp);
      for (const det of [-10, 0, 10]) {
        const o = osc(ctx, 'sawtooth', f, det);
        o.connect(filter);
        sources.push(o);
      }
      stopAt = adsr(amp, time, duration, 0.1 * velocity, { a: 0.25, d: 0.4, s: 0.8, r: 0.6 });
      break;
    }
    case 'pluck': {
      const filter = new BiquadFilterNode(ctx, { type: 'lowpass', Q: 1 });
      filter.frequency.setValueAtTime(f * 10, time);
      filter.frequency.exponentialRampToValueAtTime(f * 1.2, time + 0.3);
      filter.connect(amp);
      const o = osc(ctx, 'triangle', f);
      const o2 = osc(ctx, 'sawtooth', f, 4);
      o.connect(filter);
      o2.connect(filter);
      sources.push(o, o2);
      stopAt = adsr(amp, time, Math.min(duration, 0.05), 0.3 * velocity, {
        a: 0.002,
        d: 0.5,
        s: 0.0001,
        r: 0.4,
      });
      break;
    }
    default: {
      // Piano eléctrico: seno + un poco de triángulo una octava arriba, con decaimiento.
      const o = osc(ctx, 'sine', f);
      const o2 = osc(ctx, 'triangle', f * 2);
      const g2 = new GainNode(ctx, { gain: 0.25 });
      o.connect(amp);
      o2.connect(g2).connect(amp);
      sources.push(o, o2);
      stopAt = adsr(amp, time, duration, 0.3 * velocity, { a: 0.004, d: 0.6, s: 0.35, r: 0.25 });
    }
  }
  for (const s of sources) {
    s.start(time);
    s.stop(stopAt + 0.05);
  }
  sources[0]?.addEventListener('ended', () => amp.disconnect());
}

function playDrum(
  ctx: BaseAudioContext,
  out: AudioNode,
  id: InstrumentId,
  { time, velocity }: NoteSpec,
) {
  const amp = new GainNode(ctx, { gain: 0 });
  amp.connect(out);
  const v = velocity;
  if (id === 'kick') {
    // Senoide con barrido de frecuencia descendente.
    const o = osc(ctx, 'sine', 150);
    o.frequency.setValueAtTime(150, time);
    o.frequency.exponentialRampToValueAtTime(45, time + 0.15);
    o.connect(amp);
    amp.gain.setValueAtTime(0.0001, time);
    amp.gain.linearRampToValueAtTime(0.9 * v, time + 0.003);
    amp.gain.exponentialRampToValueAtTime(0.0001, time + 0.45);
    o.start(time);
    o.stop(time + 0.5);
    o.addEventListener('ended', () => amp.disconnect());
    return;
  }
  const settings = {
    snare: { type: 'bandpass' as const, freq: 1800, q: 0.8, decay: 0.18, peak: 0.6 },
    hihat: { type: 'highpass' as const, freq: 7000, q: 0.5, decay: 0.05, peak: 0.35 },
    clap: { type: 'bandpass' as const, freq: 1200, q: 1.5, decay: 0.2, peak: 0.7 },
  }[id === 'snare' || id === 'clap' ? id : 'hihat'];
  const src = new AudioBufferSourceNode(ctx, { buffer: noiseBuffer(ctx) });
  const filter = new BiquadFilterNode(ctx, {
    type: settings.type,
    frequency: settings.freq,
    Q: settings.q,
  });
  src.connect(filter).connect(amp);
  amp.gain.setValueAtTime(0.0001, time);
  if (id === 'clap') {
    // Tres ráfagas muy seguidas imitan varias manos.
    for (let k = 0; k < 3; k++) {
      amp.gain.setValueAtTime(settings.peak * v, time + k * 0.012);
      amp.gain.exponentialRampToValueAtTime(0.05 * v, time + k * 0.012 + 0.01);
    }
    amp.gain.setValueAtTime(settings.peak * v, time + 0.036);
  } else {
    amp.gain.linearRampToValueAtTime(settings.peak * v, time + 0.002);
  }
  amp.gain.exponentialRampToValueAtTime(0.0001, time + 0.036 + settings.decay);
  if (id === 'snare') {
    const body = osc(ctx, 'triangle', 190);
    const bodyGain = new GainNode(ctx, { gain: 0 });
    bodyGain.gain.setValueAtTime(0.4 * v, time);
    bodyGain.gain.exponentialRampToValueAtTime(0.0001, time + 0.12);
    body.connect(bodyGain).connect(out);
    body.start(time);
    body.stop(time + 0.15);
  }
  src.start(time);
  src.stop(time + 0.3);
  src.addEventListener('ended', () => amp.disconnect());
}

/**
 * Programa una nota en el instante exacto `spec.time` del reloj de audio.
 * Sirve igual para el AudioContext en vivo y para el OfflineAudioContext de la exportación WAV.
 */
export function playNote(
  ctx: BaseAudioContext,
  out: AudioNode,
  id: InstrumentId,
  spec: NoteSpec,
): void {
  if (INSTRUMENTS[id].kind === 'drum') playDrum(ctx, out, id, spec);
  else playMelodic(ctx, out, id, spec);
}

/** Cadena de salida común: compresor suave para que varias voces juntas no saturen. */
export function createMaster(ctx: BaseAudioContext): { input: GainNode; output: AudioNode } {
  const input = new GainNode(ctx, { gain: 0.8 });
  const comp = new DynamicsCompressorNode(ctx, {
    threshold: -14,
    knee: 10,
    ratio: 4,
    attack: 0.005,
    release: 0.15,
  });
  input.connect(comp).connect(ctx.destination);
  return { input, output: comp };
}

/** Canal de mezcla por voz: volumen y paneo. */
export function createChannel(
  ctx: BaseAudioContext,
  master: AudioNode,
  volume: number,
  pan: number,
) {
  const gain = new GainNode(ctx, { gain: volume });
  const panner = new StereoPannerNode(ctx, { pan });
  gain.connect(panner).connect(master);
  return { gain, panner };
}
