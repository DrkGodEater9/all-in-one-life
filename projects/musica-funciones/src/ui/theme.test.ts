import { describe, expect, it } from 'vitest';
import { VOICE_COLORS, contrastRatio, simulateDeuteranopia, voiceColor, withAlpha } from './theme';

/** Deben coincidir con los tokens --surface, --graph-bg, --text y --text-muted de styles.css. */
const SURFACE = '#161922';
const GRAPH_BG = '#0f1117';
const TEXT = '#e9ebf2';
const TEXT_MUTED = '#a3a9b8';

describe('paleta y contraste', () => {
  it('asigna colores por voz de forma cíclica', () => {
    expect(voiceColor(0)).toBe(VOICE_COLORS[0]);
    expect(voiceColor(VOICE_COLORS.length)).toBe(VOICE_COLORS[0]);
    expect(voiceColor(-1)).toBe(VOICE_COLORS[VOICE_COLORS.length - 1]);
  });

  it('los colores de voz cumplen 3:1 como elementos gráficos (WCAG 1.4.11)', () => {
    for (const c of VOICE_COLORS) {
      expect(contrastRatio(c, GRAPH_BG), c).toBeGreaterThanOrEqual(3);
      expect(contrastRatio(c, SURFACE), c).toBeGreaterThanOrEqual(3);
    }
  });

  it('el texto cumple AA (4.5:1) sobre las superficies', () => {
    expect(contrastRatio(TEXT, SURFACE)).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(TEXT_MUTED, SURFACE)).toBeGreaterThanOrEqual(4.5);
    // Acento (--accent) con su texto (--text-on-accent) y rojo de error (--danger).
    expect(contrastRatio('#0b0d12', '#7aa2f7')).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio('#ff7b72', SURFACE)).toBeGreaterThanOrEqual(4.5);
  });

  it('los colores de voz se distinguen entre sí con deuteranopía', () => {
    const sim = VOICE_COLORS.map(simulateDeuteranopia);
    sim.forEach((a, i) => {
      sim.slice(i + 1).forEach((b, k) => {
        const d = Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
        expect(d, `${VOICE_COLORS[i]} vs ${VOICE_COLORS[i + 1 + k]}`).toBeGreaterThan(40);
      });
    });
  });

  it('convierte hex a rgba', () => {
    expect(withAlpha('#ff0080', 0.5)).toBe('rgba(255, 0, 128, 0.5)');
    expect(withAlpha('rojo', 0.5)).toBe('rojo');
  });
});
