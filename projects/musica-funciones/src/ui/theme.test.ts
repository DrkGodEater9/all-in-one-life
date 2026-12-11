import { describe, expect, it } from 'vitest';
import { VOICE_COLORS, contrastRatio, smoothLevel, voiceColor, withAlpha } from './theme';

/** Peor caso del fondo de un panel de vidrio: la capa oscura sobre la mancha más clara. */
const PANEL_WORST_CASE = '#1c1830';

describe('tema aurora', () => {
  it('asigna colores por voz de forma cíclica', () => {
    expect(voiceColor(0)).toBe(VOICE_COLORS[0]);
    expect(voiceColor(VOICE_COLORS.length)).toBe(VOICE_COLORS[0]);
    expect(voiceColor(-1)).toBe(VOICE_COLORS[VOICE_COLORS.length - 1]);
  });

  it('todos los colores de voz tienen contraste AA sobre el vidrio', () => {
    for (const c of VOICE_COLORS) {
      expect(contrastRatio(c, PANEL_WORST_CASE), c).toBeGreaterThanOrEqual(4.5);
    }
  });

  it('el texto principal y el secundario cumplen AA', () => {
    expect(contrastRatio('#eef0ff', PANEL_WORST_CASE)).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio('#a9b0d0', PANEL_WORST_CASE)).toBeGreaterThanOrEqual(4.5);
  });

  it('convierte hex a rgba', () => {
    expect(withAlpha('#ff0080', 0.5)).toBe('rgba(255, 0, 128, 0.5)');
    expect(withAlpha('rojo', 0.5)).toBe('rojo');
  });

  it('el nivel sube rápido y baja despacio', () => {
    const up = smoothLevel(0, 1);
    const down = smoothLevel(1, 0);
    expect(up).toBeGreaterThan(1 - down);
    expect(smoothLevel(0.5, 0.5)).toBe(0.5);
    expect(smoothLevel(0, 5)).toBeLessThanOrEqual(1);
  });
});
