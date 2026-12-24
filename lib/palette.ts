/**
 * Paletas de la app (Configuración → Paleta).
 *
 * Los colores reales viven en `app/globals.css` bajo `html[data-palette="…"]`;
 * aquí solo están los ids, los textos y los colores de la vista previa. Si se
 * cambia un color en el CSS, hay que cambiar también la muestra de aquí.
 *
 * La elegida se guarda en localStorage (como el resto de preferencias de
 * apariencia) y se aplica con el atributo `data-palette` en <html>. "clasico"
 * es la paleta de siempre y no lleva atributo.
 */

export const PALETTE_STORAGE_KEY = "personal-os:palette";

export type PaletteId = "clasico" | "atardecer" | "oceano" | "ciruela";

export interface PaletteInfo {
  id: PaletteId;
  name: string;
  description: string;
  /** Vista previa: fondo, tres manchas de aurora y color de la acción. */
  preview: { bg: string; blobs: [string, string, string]; accent: string; onAccent: string };
}

export const PALETTES: readonly PaletteInfo[] = [
  {
    id: "clasico",
    name: "Clásica",
    description: "El diseño de siempre: Home en 3 columnas, gris oscuro y acento violeta.",
    preview: { bg: "#0f0f11", blobs: ["#17171a", "#1f1f24", "#17171a"], accent: "#7c6af7", onAccent: "#ffffff" },
  },
  {
    id: "atardecer",
    name: "Atardecer",
    description: "Bento con vidrio líquido. Azul noche con coral y magenta; cálida y personal.",
    preview: { bg: "#0e1020", blobs: ["#ff7a59", "#c2457f", "#3b4fd9"], accent: "#ffb48a", onAccent: "#1a0f0a" },
  },
  {
    id: "oceano",
    name: "Océano profundo",
    description: "Bento con vidrio líquido. Azul marino con azul cielo e índigo; la más tranquila.",
    preview: { bg: "#0a1224", blobs: ["#3aa0ff", "#4a5bd9", "#1f7aa8"], accent: "#8cc8ff", onAccent: "#07121f" },
  },
  {
    id: "ciruela",
    name: "Ciruela y ámbar",
    description: "Bento con vidrio líquido. Ciruela oscuro con magenta y ámbar; la más dramática.",
    preview: { bg: "#17101f", blobs: ["#5a2a6e", "#b83a7a", "#f0a23b"], accent: "#ffc15e", onAccent: "#1f1405" },
  },
] as const;

const IDS = new Set<string>(PALETTES.map((p) => p.id));

/** Devuelve un id válido; cualquier otra cosa cae en la clásica. */
export function parsePalette(value: unknown): PaletteId {
  return typeof value === "string" && IDS.has(value) ? (value as PaletteId) : "clasico";
}

/** Pone o quita el atributo en <html>. La clásica no lleva atributo. */
export function applyPalette(id: PaletteId): void {
  const root = document.documentElement;
  if (id === "clasico") root.removeAttribute("data-palette");
  else root.setAttribute("data-palette", id);
}

/**
 * Script que corre antes de pintar (va en el <head>) para que no parpadee la
 * paleta clásica antes de aplicar la elegida. Debe quedar en sintonía con
 * `parsePalette`.
 */
export const PALETTE_INIT_SCRIPT = `(function(){try{var p=localStorage.getItem(${JSON.stringify(
  PALETTE_STORAGE_KEY
)});if(p==="atardecer"||p==="oceano"||p==="ciruela")document.documentElement.setAttribute("data-palette",p)}catch(e){}})();`;
