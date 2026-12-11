import { encodeWav } from '../export/wav';
import { renderNotes } from '../music/sequencer';
import type { EngineSnapshot } from './engine';
import { createChannel, createMaster, playNote } from './instruments';

const SAMPLE_RATE = 44_100;
/** Segundos extra al final para que se apaguen las colas de las notas. */
const TAIL_S = 1.5;

/**
 * Renderiza `totalBeats` pulsos del proyecto más rápido que en tiempo real con un
 * OfflineAudioContext, usando exactamente los mismos instrumentos que el motor en vivo.
 */
export async function renderWav(snapshot: EngineSnapshot, totalBeats: number): Promise<Uint8Array> {
  const secPerBeat = 60 / snapshot.bpm;
  const seconds = totalBeats * secPerBeat + TAIL_S;
  const ctx = new OfflineAudioContext(2, Math.ceil(seconds * SAMPLE_RATE), SAMPLE_RATE);
  const master = createMaster(ctx);
  const channels = snapshot.voices.map((rv) =>
    createChannel(ctx, master.input, rv.voice.volume, rv.voice.pan),
  );

  for (const note of renderNotes(snapshot.voices, snapshot.music, snapshot.swing, totalBeats)) {
    const rv = snapshot.voices[note.voiceIndex];
    const ch = channels[note.voiceIndex];
    if (!rv || !ch) continue;
    const time = note.startBeat * secPerBeat;
    const duration = note.durationBeats * secPerBeat * 0.95;
    if (note.hit) {
      playNote(ctx, ch.gain, rv.voice.instrument, {
        time,
        duration,
        midi: snapshot.music.rootMidi + 12 * rv.voice.octave,
        velocity: note.velocity,
      });
    } else {
      for (const midi of note.midis) {
        playNote(ctx, ch.gain, rv.voice.instrument, {
          time,
          duration,
          midi,
          velocity: note.velocity,
        });
      }
    }
  }

  const buffer = await ctx.startRendering();
  const data = Array.from({ length: buffer.numberOfChannels }, (_, c) => buffer.getChannelData(c));
  return encodeWav(data, buffer.sampleRate);
}
