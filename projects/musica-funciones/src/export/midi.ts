/**
 * Escritor mínimo de archivos MIDI estándar (SMF formato 1), sin dependencias.
 * Las notas que genera la app ya son eventos discretos, así que la conversión es directa.
 */

export const PPQ = 480;
/** Canal 10 (índice 9) es el de percusión en General MIDI. */
export const DRUM_CHANNEL = 9;

export interface MidiNote {
  /** Inicio y duración en pulsos (negras). */
  startBeat: number;
  durationBeats: number;
  midi: number;
  /** 0..1 */
  velocity: number;
}

export interface MidiTrack {
  name: string;
  channel: number;
  /** Programa General MIDI (0..127); se ignora en el canal de percusión. */
  program: number;
  notes: MidiNote[];
}

/** Cantidad de longitud variable (VLQ): 7 bits por byte, bit alto = "siguen más bytes". */
export function encodeVarLen(value: number): number[] {
  let v = Math.max(0, Math.floor(value));
  const bytes = [v & 0x7f];
  v >>>= 7;
  while (v > 0) {
    bytes.unshift((v & 0x7f) | 0x80);
    v >>>= 7;
  }
  return bytes;
}

const u32 = (v: number) => [(v >>> 24) & 0xff, (v >>> 16) & 0xff, (v >>> 8) & 0xff, v & 0xff];
const u16 = (v: number) => [(v >>> 8) & 0xff, v & 0xff];
const ascii = (s: string) => Array.from(s, (c) => c.charCodeAt(0) & 0x7f);

function chunk(type: string, data: number[]): number[] {
  return [...ascii(type), ...u32(data.length), ...data];
}

interface RawEvent {
  tick: number;
  /** Orden dentro del mismo tick: note-off antes que note-on para no cortar notas repetidas. */
  order: number;
  bytes: number[];
}

function trackChunk(events: RawEvent[]): number[] {
  events.sort((a, b) => a.tick - b.tick || a.order - b.order);
  const data: number[] = [];
  let last = 0;
  for (const ev of events) {
    data.push(...encodeVarLen(ev.tick - last), ...ev.bytes);
    last = ev.tick;
  }
  data.push(0x00, 0xff, 0x2f, 0x00); // fin de pista
  return chunk('MTrk', data);
}

/** Genera los bytes de un archivo .mid con una pista de tempo y una pista por voz. */
export function writeMidi(
  bpm: number,
  beatsPerBar: number,
  tracks: readonly MidiTrack[],
): Uint8Array {
  const usPerBeat = Math.round(60_000_000 / bpm);
  const tempoTrack = trackChunk([
    {
      tick: 0,
      order: 0,
      bytes: [
        0xff,
        0x51,
        0x03,
        (usPerBeat >>> 16) & 0xff,
        (usPerBeat >>> 8) & 0xff,
        usPerBeat & 0xff,
      ],
    },
    // Compás beatsPerBar/4, 24 clocks por metrónomo, 8 fusas por negra.
    { tick: 0, order: 1, bytes: [0xff, 0x58, 0x04, beatsPerBar & 0xff, 2, 24, 8] },
  ]);

  const trackChunks = tracks.map((track) => {
    const ch = track.channel & 0x0f;
    const name = ascii(track.name.normalize('NFD').replace(/[\u0300-\u036f]/g, '')).slice(0, 64);
    const events: RawEvent[] = [
      { tick: 0, order: 0, bytes: [0xff, 0x03, ...encodeVarLen(name.length), ...name] },
    ];
    if (ch !== DRUM_CHANNEL)
      events.push({ tick: 0, order: 1, bytes: [0xc0 | ch, track.program & 0x7f] });
    for (const note of track.notes) {
      const midi = Math.min(127, Math.max(0, Math.round(note.midi)));
      const velocity = Math.min(127, Math.max(1, Math.round(note.velocity * 127)));
      const on = Math.round(note.startBeat * PPQ);
      const off = Math.max(on + 1, Math.round((note.startBeat + note.durationBeats) * PPQ));
      events.push({ tick: on, order: 3, bytes: [0x90 | ch, midi, velocity] });
      events.push({ tick: off, order: 2, bytes: [0x80 | ch, midi, 0] });
    }
    return trackChunk(events);
  });

  const header = chunk('MThd', [...u16(1), ...u16(trackChunks.length + 1), ...u16(PPQ)]);
  return new Uint8Array([...header, ...tempoTrack, ...trackChunks.flat()]);
}
