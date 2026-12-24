import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { PALETTES, PALETTE_INIT_SCRIPT, PALETTE_STORAGE_KEY, parsePalette } from "@/lib/palette";

const css = readFileSync(join(__dirname, "..", "app", "globals.css"), "utf8");

/** Valor de un token dentro del bloque `html[data-palette="id"]:not(.light) { … }`. */
function token(id: string, name: string): string {
  const block = new RegExp(`html\\[data-palette="${id}"\\]:not\\(\\.light\\)\\s*\\{([^}]*)\\}`).exec(css);
  if (!block) throw new Error(`Falta el bloque de la paleta ${id}`);
  const value = new RegExp(`${name}:\\s*(#[0-9a-fA-F]{6})`).exec(block[1]);
  if (!value) throw new Error(`Falta ${name} en la paleta ${id}`);
  return value[1];
}

function luminance(hex: string): number {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const v = parseInt(hex.slice(i, i + 2), 16) / 255;
    return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

describe("parsePalette", () => {
  it("acepta los ids conocidos", () => {
    for (const p of PALETTES) expect(parsePalette(p.id)).toBe(p.id);
  });

  it("cae en la clásica con cualquier otra cosa", () => {
    expect(parsePalette(null)).toBe("clasico");
    expect(parsePalette(undefined)).toBe("clasico");
    expect(parsePalette("rosa")).toBe("clasico");
    expect(parsePalette(3)).toBe("clasico");
  });
});

describe("script de arranque", () => {
  it("lee la misma clave y solo acepta paletas con atributo", () => {
    expect(PALETTE_INIT_SCRIPT).toContain(JSON.stringify(PALETTE_STORAGE_KEY));
    for (const id of PALETTES.map((p) => p.id).filter((id) => id !== "clasico")) {
      expect(PALETTE_INIT_SCRIPT).toContain(`"${id}"`);
    }
    expect(PALETTE_INIT_SCRIPT).not.toContain('"clasico"');
  });
});

describe.each(PALETTES.filter((p) => p.id !== "clasico"))("paleta $id", (p) => {
  it("tiene su bloque de colores en globals.css", () => {
    expect(() => token(p.id, "--color-accent")).not.toThrow();
  });

  it("el texto sobre el acento se lee (≥4,5:1)", () => {
    expect(contrast(token(p.id, "--color-accent"), token(p.id, "--color-on-accent"))).toBeGreaterThanOrEqual(4.5);
  });

  it("el acento, el texto y el texto terciario se leen sobre las superficies (≥4,5:1)", () => {
    for (const bg of ["--color-bg", "--color-surface"]) {
      for (const fg of ["--color-accent", "--color-text", "--color-text-2", "--color-text-3"]) {
        expect(contrast(token(p.id, fg), token(p.id, bg))).toBeGreaterThanOrEqual(4.5);
      }
    }
  });

  it("la miniatura de Configuración usa los mismos colores que el CSS", () => {
    expect(p.preview.bg.toLowerCase()).toBe(token(p.id, "--color-bg").toLowerCase());
    expect(p.preview.accent.toLowerCase()).toBe(token(p.id, "--color-accent").toLowerCase());
    expect(p.preview.onAccent.toLowerCase()).toBe(token(p.id, "--color-on-accent").toLowerCase());
  });
});
