import { describe, expect, it } from 'vitest'
import { encodeWav } from './wav'

function text(view: DataView, offset: number, length: number): string {
  return String.fromCharCode(...Array.from({ length }, (_, i) => view.getUint8(offset + i)))
}

describe('encodeWav', () => {
  it('escribe una cabecera RIFF/WAVE PCM 16 bits estéreo válida', () => {
    const left = new Float32Array([0, 0.5, -0.5, 1])
    const right = new Float32Array([0, -1, 2, -2])
    const buf = encodeWav(left, right, 44100)
    const v = new DataView(buf)
    expect(buf.byteLength).toBe(44 + 4 * 4)
    expect(text(v, 0, 4)).toBe('RIFF')
    expect(v.getUint32(4, true)).toBe(36 + 16)
    expect(text(v, 8, 4)).toBe('WAVE')
    expect(text(v, 12, 4)).toBe('fmt ')
    expect(v.getUint16(20, true)).toBe(1)
    expect(v.getUint16(22, true)).toBe(2)
    expect(v.getUint32(24, true)).toBe(44100)
    expect(v.getUint32(28, true)).toBe(44100 * 4)
    expect(v.getUint16(34, true)).toBe(16)
    expect(text(v, 36, 4)).toBe('data')
    expect(v.getUint32(40, true)).toBe(16)
  })

  it('intercala canales y recorta valores fuera de [-1, 1]', () => {
    const buf = encodeWav(new Float32Array([0.5, 1]), new Float32Array([-1, 3]), 8000)
    const v = new DataView(buf)
    expect(v.getInt16(44, true)).toBe(Math.round(0.5 * 0x7fff))
    expect(v.getInt16(46, true)).toBe(-0x8000)
    expect(v.getInt16(48, true)).toBe(0x7fff)
    expect(v.getInt16(50, true)).toBe(0x7fff)
  })
})
