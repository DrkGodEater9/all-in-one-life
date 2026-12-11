/**
 * Paleta categórica de las voces: Okabe-Ito (Okabe e Ito, 2008), diseñada para que los colores
 * se distingan entre sí también con daltonismo (deuteranopía, protanopía). Cada voz usa su color
 * solo para identificarse: la franja de su tarjeta y el trazo de su gráfica. El orden alterna
 * tonos cálidos y fríos para que voces vecinas contrasten.
 */
export const VOICE_COLORS = [
  '#56B4E9', // azul cielo
  '#E69F00', // naranja
  '#009E73', // verde azulado
  '#F0E442', // amarillo
  '#CC79A7', // púrpura rojizo
  '#D55E00', // bermellón
  '#0072B2', // azul
  '#BBBBBB', // gris
] as const;

/** Color de la voz según su posición; se repite cíclicamente si hay más voces que colores. */
export function voiceColor(index: number): string {
  const n = VOICE_COLORS.length;
  return VOICE_COLORS[((Math.floor(index) % n) + n) % n] as string;
}

const parseHex = (hex: string): [number, number, number] | null => {
  const m = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(hex);
  return m
    ? [parseInt(m[1] as string, 16), parseInt(m[2] as string, 16), parseInt(m[3] as string, 16)]
    : null;
};

const toLinear = (c: number) => {
  const v = c / 255;
  return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
};

const toSrgb = (v: number) => {
  const c = Math.min(1, Math.max(0, v));
  return 255 * (c <= 0.0031308 ? 12.92 * c : 1.055 * Math.pow(c, 1 / 2.4) - 0.055);
};

/** Convierte "#rrggbb" a "rgba(r, g, b, a)" para dibujar con transparencia en el canvas. */
export function withAlpha(hex: string, alpha: number): string {
  const rgb = parseHex(hex);
  if (!rgb) return hex;
  return `rgba(${rgb.join(', ')}, ${Math.min(1, Math.max(0, alpha))})`;
}

/** Luminancia relativa WCAG de un color "#rrggbb". */
export function relativeLuminance(hex: string): number {
  const rgb = parseHex(hex);
  if (!rgb) return 0;
  const [r, g, b] = rgb.map(toLinear) as [number, number, number];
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

/** Matriz de simulación de deuteranopía (Machado, Oliveira y Fernandes, 2009; severidad 1). */
const DEUTERANOPIA = [
  [0.367322, 0.860646, -0.227968],
  [0.280085, 0.672501, 0.047413],
  [-0.01182, 0.04294, 0.968881],
] as const;

/** Cómo ve una persona con deuteranopía el color dado, en RGB 0..255. */
export function simulateDeuteranopia(hex: string): [number, number, number] {
  const rgb = parseHex(hex) ?? [0, 0, 0];
  const lin = rgb.map(toLinear);
  return DEUTERANOPIA.map((row) =>
    toSrgb(row[0] * (lin[0] as number) + row[1] * (lin[1] as number) + row[2] * (lin[2] as number)),
  ) as [number, number, number];
}
