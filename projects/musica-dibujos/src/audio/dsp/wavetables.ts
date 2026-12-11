/** Tamaño de cada tabla de onda. Se guarda una muestra extra para interpolar sin condicionales. */
export const TABLE_SIZE = 2048

/** Cantidad de armónicos de cada nivel. Las bandas agudas usan niveles con menos armónicos. */
export const HARMONIC_LEVELS = [1, 2, 4, 8, 16, 32] as const

export interface Wavetables {
  sine: Float32Array
  /** Onda triangular (armónicos impares, caída 1/n²) por nivel. */
  soft: Float32Array[]
  /** Diente de sierra (todos los armónicos, caída 1/n) por nivel. */
  bright: Float32Array[]
}

/** Suma de armónicos normalizada a pico 1 (síntesis aditiva). */
function buildTable(harmonics: number, gain: (n: number) => number): Float32Array {
  const table = new Float32Array(TABLE_SIZE + 1)
  for (let n = 1; n <= harmonics; n++) {
    const g = gain(n)
    if (g === 0) continue
    for (let i = 0; i <= TABLE_SIZE; i++) {
      table[i] += g * Math.sin((2 * Math.PI * n * i) / TABLE_SIZE)
    }
  }
  let peak = 0
  for (const v of table) peak = Math.max(peak, Math.abs(v))
  if (peak > 0) for (let i = 0; i <= TABLE_SIZE; i++) table[i] /= peak
  return table
}

export function buildWavetables(): Wavetables {
  return {
    sine: buildTable(1, () => 1),
    soft: HARMONIC_LEVELS.map((h) =>
      buildTable(h, (n) => (n % 2 === 1 ? (((n - 1) / 2) % 2 === 0 ? 1 : -1) / (n * n) : 0)),
    ),
    bright: HARMONIC_LEVELS.map((h) => buildTable(h, (n) => 1 / n)),
  }
}

/**
 * Nivel de armónicos más rico que no supera la frecuencia de Nyquist (sampleRate / 2).
 * Así se evita el aliasing: armónicos por encima de Nyquist se oirían como tonos falsos.
 */
export function harmonicLevelFor(freq: number, sampleRate: number): number {
  const limit = (sampleRate / 2) * 0.9
  let level = 0
  for (let i = 0; i < HARMONIC_LEVELS.length; i++) {
    if (HARMONIC_LEVELS[i] * freq < limit) level = i
  }
  return level
}
