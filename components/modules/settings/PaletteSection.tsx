"use client";

import * as React from "react";
import { Check } from "lucide-react";
import { useTheme } from "next-themes";
import { Card, CardContent, CardDescription, CardHeader, CardTitle, Switch } from "@/components/ui";
import { PALETTES, type PaletteInfo } from "@/lib/palette";
import { LIGHT_THEME_DISABLED_TITLE, LIGHT_THEME_ENABLED } from "@/lib/theme";
import { cn } from "@/lib/utils";
import { usePalette } from "./use-palette";

/** Miniatura de cómo se ve la paleta: fondo aurora, un bloque translúcido y el botón. */
function Swatch({ p }: { p: PaletteInfo }) {
  const { bg, blobs, accent, onAccent } = p.preview;
  const aurora = p.id !== "clasico";
  return (
    <span
      aria-hidden
      className="relative block h-16 w-20 shrink-0 overflow-hidden sm:h-20 sm:w-full rounded-lg border border-white/10"
      style={{
        backgroundColor: bg,
        backgroundImage: aurora
          ? `radial-gradient(60% 70% at 10% 0%, ${blobs[0]}99, transparent 70%), radial-gradient(55% 60% at 100% 40%, ${blobs[1]}88, transparent 70%), radial-gradient(60% 60% at 30% 110%, ${blobs[2]}88, transparent 70%)`
          : undefined,
      }}
    >
      <span
        className="absolute inset-x-2 top-2 h-7 rounded-md border border-white/20"
        style={{ background: aurora ? "rgba(255,255,255,0.10)" : blobs[1] }}
      />
      <span
        className="absolute bottom-2 left-2 flex h-5 items-center rounded px-2 text-[11px] font-semibold leading-none"
        style={{ background: accent, color: onAccent }}
      >
        Tomada
      </span>
    </span>
  );
}

/** Tema claro/oscuro (next-themes). */
function ThemeRow() {
  const { theme, setTheme } = useTheme();
  const [mounted, setMounted] = React.useState(false);

  React.useEffect(() => setMounted(true), []);

  return (
    <label
      title={LIGHT_THEME_ENABLED ? undefined : LIGHT_THEME_DISABLED_TITLE}
      className={cn(
        "flex min-h-11 items-center justify-between gap-4 rounded-md border border-border px-4 py-2",
        LIGHT_THEME_ENABLED ? "cursor-pointer" : "cursor-not-allowed"
      )}
    >
      <span className="min-w-0">
        <span className="block text-sm text-text">Tema oscuro</span>
        {LIGHT_THEME_ENABLED ? null : (
          <span className="block text-xs text-text-2">{LIGHT_THEME_DISABLED_TITLE}</span>
        )}
      </span>
      <Switch
        checked={!LIGHT_THEME_ENABLED || !mounted || theme !== "light"}
        onCheckedChange={(checked) => setTheme(checked ? "dark" : "light")}
        disabled={!LIGHT_THEME_ENABLED || !mounted}
        aria-label="Alternar tema oscuro/claro"
      />
    </label>
  );
}

/** Apariencia: tema y paleta de la app (fondo aurora y botones a juego en tema oscuro). */
export function PaletteSection() {
  const { palette, hydrated, setPalette } = usePalette();

  return (
    <Card>
      <CardHeader>
        <CardTitle role="heading" aria-level={2}>Apariencia</CardTitle>
        <CardDescription>El estilo se guarda en este navegador.</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <ThemeRow />
        <div className="space-y-1">
          <h3 className="text-sm font-medium text-text">Estilo</h3>
          <p className="text-xs text-text-2">
            {LIGHT_THEME_ENABLED
              ? "Con tema oscuro cambia fondo, botones y el acomodo del Home; con tema claro solo el color de acento."
              : "Cambia fondo, botones y el acomodo del Home."}
          </p>
        </div>
        <div role="radiogroup" aria-label="Estilo" className="grid gap-3 sm:grid-cols-2">
          {PALETTES.map((p) => {
            const selected = hydrated && palette === p.id;
            return (
              <button
                key={p.id}
                type="button"
                role="radio"
                aria-checked={selected}
                disabled={!hydrated}
                onClick={() => setPalette(p.id)}
                className={cn(
                  "flex items-center gap-3 rounded-lg border p-3 sm:flex-col sm:items-stretch sm:gap-2.5 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/60 disabled:opacity-60",
                  selected ? "border-accent bg-accent-soft" : "border-border hover:bg-surface-2"
                )}
              >
                <Swatch p={p} />
                <span className="flex min-w-0 flex-1 items-start justify-between gap-2">
                  <span className="min-w-0">
                    <span className="block text-sm font-medium text-text">{p.name}</span>
                    <span className="block text-xs text-text-2">{p.description}</span>
                  </span>
                  {selected ? <Check className="mt-0.5 h-4 w-4 shrink-0 text-accent" aria-label="Activa" /> : null}
                </span>
              </button>
            );
          })}
        </div>
      </CardContent>
    </Card>
  );
}
