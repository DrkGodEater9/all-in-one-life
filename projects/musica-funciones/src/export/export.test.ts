import { describe, expect, it } from 'vitest';
import { createVoice } from '../model/defaults';
import { SCALES } from '../music/scales';
import { resolveVoice } from '../music/sequencer';
import { PPQ, encodeVarLen, writeMidi } from './midi';
import { projectToMidi } from './projectMidi';
import { encodeWav } from './wav';

const text = (bytes: Uint8Array, start: number, len: number) =>
  String.fromCharCode(...bytes.slice(start, start + len));

describe('MIDI', () => {
  it('codifica cantidades de longitud variable', () => {
    expect(encodeVarLen(0)).toEqual([0x00]);
    expect(encodeVarLen(0x7f)).toEqual([0x7f]);
    expect(encodeVarLen(0x80)).toEqual([0x81, 0x00]);
    expect(encodeVarLen(0x3fff)).toEqual([0xff, 0x7f]);
    expect(encodeVarLen(0x200000)).toEqual([0x81, 0x80, 0x80, 0x00]);
  });

  it('escribe cabecera y pistas válidas', () => {
    const bytes = writeMidi(120, 4, [
      {
        name: 'Voz',
        channel: 0,
        program: 0,
        notes: [{ startBeat: 0, durationBeats: 1, midi: 60, velocity: 1 }],
      },
    ]);
    expect(text(bytes, 0, 4)).toBe('MThd');
    expect(bytes[9]).toBe(1); // formato 1
    expect(bytes[11]).toBe(2); // pista de tempo + 1 voz
    expect((bytes[12] as number) * 256 + (bytes[13] as number)).toBe(PPQ);
    expect(text(bytes, 14, 4)).toBe('MTrk');
    // Tempo de 120 BPM = 500 000 microsegundos por negra (0x07A120).
    const tempoAt = bytes.findIndex((b, k) => b === 0xff && bytes[k + 1] === 0x51);
    expect([...bytes.slice(tempoAt + 3, tempoAt + 6)]).toEqual([0x07, 0xa1, 0x20]);
    // Note-on de Do4 con velocidad máxima.
    const onAt = bytes.findIndex((b, k) => b === 0x90 && bytes[k + 1] === 60);
    expect(bytes[onAt + 2]).toBe(127);
  });

  it('exporta un proyecto: percusión al canal 10 con la nota GM de la pieza', () => {
    const music = { rootMidi: 60, scaleSteps: SCALES.major.steps, beatsPerBar: 4 };
    const voices = [
      resolveVoice(createVoice({ expression: 't mod 4', rangeMode: 'direct', stepsPerBeat: 1 }), 4),
      resolveVoice(
        createVoice({ expression: '1', role: 'rhythm', instrument: 'kick', stepsPerBeat: 1 }),
        4,
      ),
    ];
    const bytes = projectToMidi(voices, music, 100, 0, 4);
    expect(bytes[11]).toBe(3);
    const drumOn = bytes.findIndex((b, k) => b === 0x99 && bytes[k + 1] === 36);
    expect(drumOn).toBeGreaterThan(0);
  });
});

describe('WAV', () => {
  it('escribe la cabecera RIFF y las muestras PCM de 16 bits intercaladas', () => {
    const left = new Float32Array([0, 1, -1]);
    const right = new Float32Array([0.5, 2, -2]); // fuera de rango: se recorta
    const bytes = encodeWav([left, right], 44100);
    const view = new DataView(bytes.buffer);
    expect(text(bytes, 0, 4)).toBe('RIFF');
    expect(text(bytes, 8, 4)).toBe('WAVE');
    expect(view.getUint16(22, true)).toBe(2);
    expect(view.getUint32(24, true)).toBe(44100);
    expect(view.getUint32(40, true)).toBe(3 * 2 * 2);
    expect(bytes.length).toBe(44 + 12);
    expect(view.getInt16(46, true)).toBe(Math.floor(0.5 * 0x7fff));
    expect(view.getInt16(48, true)).toBe(0x7fff);
    expect(view.getInt16(54, true)).toBe(-0x8000);
  });
});
