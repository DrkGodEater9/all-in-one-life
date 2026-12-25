"use client";

import { useCallback, useEffect, useState } from "react";

/**
 * Como `useUrlTab`, pero para valores libres (búsqueda, ids de filtro): se
 * guardan en la URL y sobreviven a recargar y a volver atrás.
 */
export function useUrlParam(param: string, fallback: string) {
  const [value, setValue] = useState(fallback);

  useEffect(() => {
    const stored = new URLSearchParams(window.location.search).get(param);
    if (stored) setValue(stored);
  }, [param]);

  const set = useCallback(
    (next: string) => {
      setValue(next);
      const url = new URL(window.location.href);
      if (next === fallback) url.searchParams.delete(param);
      else url.searchParams.set(param, next);
      window.history.replaceState(window.history.state, "", url);
    },
    [fallback, param]
  );

  return [value, set] as const;
}
