/**
 * Pseudoaleatorio determinista: el mismo par (n, semilla) siempre da el mismo número.
 * Así una composición con ruido se puede guardar y reproducir idéntica.
 */
export function hash01(n: number, seed = 0): number {
  let h =
    (Math.imul(Math.floor(n) | 0, 0x27d4eb2d) + Math.imul((Math.floor(seed) | 0) + 1, 0x9e3779b1)) |
    0;
  h = Math.imul(h ^ (h >>> 16), 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}

/** Ruido de valor 1D suavizado, en [-1, 1]. Varía con continuidad: útil para "improvisar". */
export function valueNoise(x: number, seed = 0): number {
  const i = Math.floor(x);
  const f = x - i;
  const u = f * f * (3 - 2 * f); // smoothstep
  const a = hash01(i, seed) * 2 - 1;
  const b = hash01(i + 1, seed) * 2 - 1;
  return a + (b - a) * u;
}
