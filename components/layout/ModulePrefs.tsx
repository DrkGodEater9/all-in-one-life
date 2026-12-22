"use client";

import * as React from "react";
import { api } from "@/lib/api";
import { sanitizeHidden } from "@/lib/modules";

const STORAGE_KEY = "modules-prefs-v1";

interface Prefs {
  /** Módulos apagados: salen del menú y de la pantalla Home. */
  hidden: string[];
  /** Módulos activos cuya card del Home está apagada. */
  hiddenWidgets: string[];
}

interface ModulePrefsValue {
  /** ¿El módulo está apagado (no aparece en el menú)? */
  isHidden: (id: string) => boolean;
  /** ¿Su card del Home está oculta? Lo está si apagaste el módulo o solo el widget. */
  isWidgetHidden: (id: string) => boolean;
  setVisible: (id: string, visible: boolean) => Promise<void>;
  setWidgetVisible: (id: string, visible: boolean) => Promise<void>;
}

const noop = async () => {};
const ModulePrefsContext = React.createContext<ModulePrefsValue>({
  isHidden: () => false,
  isWidgetHidden: () => false,
  setVisible: noop,
  setWidgetVisible: noop,
});

export const useModulePrefs = () => React.useContext(ModulePrefsContext);

const EMPTY: Prefs = { hidden: [], hiddenWidgets: [] };

function parse(raw: { hidden?: unknown; hiddenWidgets?: unknown } | null | undefined): Prefs {
  return raw
    ? { hidden: sanitizeHidden(raw.hidden), hiddenWidgets: sanitizeHidden(raw.hiddenWidgets) }
    : EMPTY;
}

function readLocal(): Prefs {
  try {
    return parse(JSON.parse(window.localStorage.getItem(STORAGE_KEY) ?? "null"));
  } catch {
    return EMPTY;
  }
}

function writeLocal(prefs: Prefs) {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(prefs));
  } catch {
    // sin almacenamiento: solo vive en memoria
  }
}

const toggle = (list: string[], id: string, on: boolean) =>
  on ? [...new Set([...list, id])] : list.filter((x) => x !== id);

/** Qué módulos y widgets están apagados. Sincronizado entre dispositivos vía /api/dashboard/layout. */
export function ModulePrefsProvider({ children }: { children: React.ReactNode }) {
  const [prefs, setPrefs] = React.useState<Prefs>(EMPTY);
  const latest = React.useRef<Prefs>(EMPTY);
  latest.current = prefs;

  React.useEffect(() => {
    // Primero lo del navegador (sin parpadeo), luego lo de la cuenta.
    setPrefs(readLocal());
    let cancelled = false;
    api
      .get<{ hidden?: unknown; hiddenWidgets?: unknown } | null>("/dashboard/layout")
      .then((remote) => {
        if (cancelled || !remote) return;
        const next = parse(remote);
        setPrefs(next);
        writeLocal(next);
      })
      .catch(() => {
        // sin red: se queda con lo local
      });
    return () => {
      cancelled = true;
    };
  }, []);

  /** Optimista: se ve al instante; si el servidor falla, se revierte y se propaga el error. */
  const update = React.useCallback(async (next: Prefs) => {
    const previous = latest.current;
    setPrefs(next);
    writeLocal(next);
    try {
      await api.put("/dashboard/layout", { hidden: next.hidden, hiddenWidgets: next.hiddenWidgets });
    } catch (e) {
      setPrefs(previous);
      writeLocal(previous);
      throw e;
    }
  }, []);

  const value = React.useMemo<ModulePrefsValue>(() => {
    const hidden = new Set(prefs.hidden);
    const widgets = new Set(prefs.hiddenWidgets);
    return {
      isHidden: (id) => hidden.has(id),
      isWidgetHidden: (id) => hidden.has(id) || widgets.has(id),
      setVisible: (id, visible) => update({ ...latest.current, hidden: toggle(latest.current.hidden, id, !visible) }),
      setWidgetVisible: (id, visible) =>
        update({ ...latest.current, hiddenWidgets: toggle(latest.current.hiddenWidgets, id, !visible) }),
    };
  }, [prefs, update]);

  return <ModulePrefsContext.Provider value={value}>{children}</ModulePrefsContext.Provider>;
}
