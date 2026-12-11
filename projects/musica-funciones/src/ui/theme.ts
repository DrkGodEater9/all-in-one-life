/**
 * Paleta de las voces, tomada de los tonos de una aurora: violeta, cian, magenta, verde...
 * Cada voz usa su color en el borde de la tarjeta, en el trazo de su gráfica y en el cursor.
 * Todos tienen contraste AA (>= 4.5:1) sobre el fondo oscuro de los paneles.
 */
export const VOICE_COLORS = [
  '#b69cff', // violeta
  '#3ee0f5', // cian
  '#ff7ac6', // magenta
  '#5cf29a', // verde aurora
  '#7fb2ff', // azul
  '#ffd166', // ámbar
  '#ff8f8f', // coral
  '#5eead4', // turquesa
] as const;

/** Color de la voz según su posición; se repite cíclicamente si hay más voces que colores. */
export function voiceColor(index: number): string {
  const n = VOICE_COLORS.length;
  return VOICE_COLORS[((Math.floor(index) % n) + n) % n] as string;
}

/** Convierte "#rrggbb" a "rgba(r, g, b, a)" para dibujar con transparencia en el canvas. */
export function withAlpha(hex: string, alpha: number): string {
  const m = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(hex);
  if (!m) return hex;
  const [r, g, b] = [m[1], m[2], m[3]].map((h) => parseInt(h as string, 16));
  return `rgba(${r}, ${g}, ${b}, ${Math.min(1, Math.max(0, alpha))})`;
}

/** Luminancia relativa WCAG de un color "#rrggbb". */
export function relativeLuminance(hex: string): number {
  const m = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(hex);
  if (!m) return 0;
  const [r, g, b] = [m[1], m[2], m[3]].map((h) => {
    const c = parseInt(h as string, 16) / 255;
    return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
  }) as [number, number, number];
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** Relación de contraste WCAG entre dos colores. */
export function contrastRatio(a: string, b: string): number {
  const [hi, lo] = [relativeLuminance(a), relativeLuminance(b)].sort((x, y) => y - x) as [
    number,
    number,
  ];
  return (hi + 0.05) / (lo + 0.05);
}

/**
 * Suaviza el nivel de audio para la aurora: sube rápido (ataque) y baja despacio (relajación),
 * como el VU de una consola. Devuelve el nuevo nivel en [0, 1].
 */
export function smoothLevel(
  previous: number,
  target: number,
  attack = 0.35,
  release = 0.06,
): number {
  const t = Math.min(1, Math.max(0, target));
  const k = t > previous ? attack : release;
  return previous + (t - previous) * k;
}
