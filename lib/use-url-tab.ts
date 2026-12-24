"use client";

import * as React from "react";

/**
 * Pestaña activa guardada en `?tab=`: sobrevive a recargar y a volver atrás, y
 * se puede compartir. Lee la URL después de montar (así no exige Suspense ni
 * desajusta el HTML del servidor) y usa `replaceState` para no llenar el historial.
 */
export function useUrlTab<T extends string>(tabs: readonly T[], fallback: T, param = "tab") {
  const [tab, setTab] = React.useState<T>(fallback);
  const known = React.useRef(tabs);

  React.useEffect(() => {
    const value = new URLSearchParams(window.location.search).get(param);
    if (value && (known.current as readonly string[]).includes(value)) setTab(value as T);
  }, [param]);

  const select = React.useCallback(
    (next: string) => {
      setTab(next as T);
      const url = new URL(window.location.href);
      if (next === fallback) url.searchParams.delete(param);
      else url.searchParams.set(param, next);
      window.history.replaceState(window.history.state, "", url);
    },
    [fallback, param]
  );

  return [tab, select] as const;
}
