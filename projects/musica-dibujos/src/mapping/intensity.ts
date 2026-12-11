/** Rango dinámico en decibeles: el brillo mínimo suena a -48 dB. */
export const DYNAMIC_RANGE_DB = 48

/**
 * Convierte una intensidad visual en [0, 1] en amplitud lineal con una curva
 * logarítmica: el oído percibe el volumen en decibeles, no linealmente.
 * Por debajo de 1/64 se considera silencio para que el ruido de antialiasing no suene.
 */
export function perceptualAmplitude(value: number): number {
  if (value < 1 / 64) return 0
  const v = Math.min(1, value)
  return Math.pow(10, ((v - 1) * DYNAMIC_RANGE_DB) / 20)
}
