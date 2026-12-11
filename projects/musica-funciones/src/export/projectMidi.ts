import { INSTRUMENTS } from '../audio/instruments';
import { renderNotes, type MusicContext, type ResolvedVoice } from '../music/sequencer';
import { DRUM_CHANNEL, writeMidi, type MidiTrack } from './midi';

/**
 * Convierte las voces en un archivo MIDI: una pista por voz que suena, canal 10 para percusión
 * y un programa General MIDI aproximado a cada instrumento.
 */
export function projectToMidi(
  voices: readonly ResolvedVoice[],
  music: MusicContext,
  bpm: number,
  swing: number,
  totalBeats: number,
): Uint8Array {
  const notes = renderNotes(voices, music, swing, totalBeats);
  const tracks: MidiTrack[] = [];
  let melodicChannel = 0;
  voices.forEach((rv, index) => {
    const voiceNotes = notes.filter((n) => n.voiceIndex === index);
    if (voiceNotes.length === 0) return;
    const info = INSTRUMENTS[rv.voice.instrument];
    const isDrum = info.kind === 'drum';
    let channel = DRUM_CHANNEL;
    if (!isDrum) {
      channel = melodicChannel++ % 15;
      if (channel >= DRUM_CHANNEL) channel++; // saltar el canal de percusión
    }
    tracks.push({
      name: rv.voice.name,
      channel,
      program: info.gmProgram,
      notes: voiceNotes.flatMap((n) =>
        n.hit
          ? [
              {
                startBeat: n.startBeat,
                durationBeats: n.durationBeats,
                midi: isDrum ? (info.gmDrumNote ?? 36) : music.rootMidi + 12 * rv.voice.octave,
                velocity: n.velocity,
              },
            ]
          : n.midis.map((midi) => ({
              startBeat: n.startBeat,
              durationBeats: n.durationBeats,
              midi,
              velocity: n.velocity,
            })),
      ),
    });
  });
  return writeMidi(bpm, music.beatsPerBar, tracks);
}
