/**
 * Codifica audio estéreo como WAV PCM de 16 bits: cabecera RIFF de 44 bytes
 * seguida de las muestras intercaladas (izquierda, derecha, izquierda, ...).
 */
export function encodeWav(
  left: Float32Array,
  right: Float32Array,
  sampleRate: number,
): ArrayBuffer {
  const channels = 2
  const bytesPerSample = 2
  const frames = Math.min(left.length, right.length)
  const dataSize = frames * channels * bytesPerSample
  const buffer = new ArrayBuffer(44 + dataSize)
  const view = new DataView(buffer)

  const writeString = (offset: number, text: string) => {
    for (let i = 0; i < text.length; i++) view.setUint8(offset + i, text.charCodeAt(i))
  }

  writeString(0, 'RIFF')
  view.setUint32(4, 36 + dataSize, true)
  writeString(8, 'WAVE')
  writeString(12, 'fmt ')
  view.setUint32(16, 16, true) // tamaño del bloque fmt
  view.setUint16(20, 1, true) // formato PCM
  view.setUint16(22, channels, true)
  view.setUint32(24, sampleRate, true)
  view.setUint32(28, sampleRate * channels * bytesPerSample, true) // bytes por segundo
  view.setUint16(32, channels * bytesPerSample, true) // bytes por cuadro
  view.setUint16(34, bytesPerSample * 8, true)
  writeString(36, 'data')
  view.setUint32(40, dataSize, true)

  let offset = 44
  for (let i = 0; i < frames; i++) {
    view.setInt16(offset, toInt16(left[i]), true)
    view.setInt16(offset + 2, toInt16(right[i]), true)
    offset += 4
  }
  return buffer
}

function toInt16(sample: number): number {
  const s = Math.max(-1, Math.min(1, sample))
  return s < 0 ? Math.round(s * 0x8000) : Math.round(s * 0x7fff)
}
