"use client";

import * as React from "react";
import {
  PALETTE_STORAGE_KEY,
  applyPalette,
  parsePalette,
  type PaletteId,
} from "@/lib/palette";

export interface UsePaletteResult {
  palette: PaletteId;
  /** `false` hasta el primer efecto en el cliente (evita mismatch de hidratación). */
  hydrated: boolean;
  setPalette: (id: PaletteId) => void;
}

/** Paleta elegida: vive en localStorage y se aplica como `data-palette` en <html>. */
export function usePalette(): UsePaletteResult {
  const [palette, setPaletteState] = React.useState<PaletteId>("clasico");
  const [hydrated, setHydrated] = React.useState(false);

  React.useEffect(() => {
    let stored: string | null = null;
    try {
      stored = window.localStorage.getItem(PALETTE_STORAGE_KEY);
    } catch {
      // localStorage bloqueado: se queda la clásica.
    }
    setPaletteState(parsePalette(stored));
    setHydrated(true);
  }, []);

  const setPalette = React.useCallback((id: PaletteId) => {
    setPaletteState(id);
    applyPalette(id);
    try {
      window.localStorage.setItem(PALETTE_STORAGE_KEY, id);
    } catch {
      // Sin localStorage la paleta sigue activa en esta sesión.
    }
  }, []);

  return { palette, hydrated, setPalette };
}
