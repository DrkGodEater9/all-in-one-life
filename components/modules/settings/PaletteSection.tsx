"use client";

import * as React from "react";
import { Check } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui";
import { PALETTES, type PaletteInfo } from "@/lib/palette";
import { cn } from "@/lib/utils";
import { usePalette } from "./use-palette";

/** Miniatura de cómo se ve la paleta: fondo aurora, un bloque de vidrio y el botón. */
function Swatch({ p }: { p: PaletteInfo }) {
  const { bg, blobs, accent, onAccent } = p.preview;
  const aurora = p.id !== "clasico";
  return (
    <span
      aria-hidden
      className="relative block h-20 w-full overflow-hidden rounded-lg border border-white/10"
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
        className="absolute bottom-2 left-2 flex h-5 items-center rounded px-2 text-[10px] font-semibold leading-none"
        style={{ background: accent, color: onAccent }}
      >
        Tomada
      </span>
    </span>
  );
}

/** Paleta de la app: fondo aurora con bloques de vidrio y botones a juego (solo en tema oscuro). */
export function PaletteSection() {
  const { palette, hydrated, setPalette } = usePalette();

  return (
    <Card>
      <CardHeader>
        <CardTitle>Estilo</CardTitle>
        <CardDescription>
          La clásica es el diseño de siempre. Las otras tres cambian el Home a bloques bento de distinto tamaño,
          con vidrio líquido sobrio (botones, pestañas y campos translúcidos con un filo de luz) sobre un fondo aurora tenue, sin neón (solo en tema oscuro; en claro cambia el
          acento). Se guarda en este navegador.
        </CardDescription>
      </CardHeader>
      <CardContent>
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
                  "flex flex-col gap-2.5 rounded-lg border p-3 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/60 disabled:opacity-60",
                  selected ? "border-accent bg-accent-soft" : "border-border hover:bg-surface-2"
                )}
              >
                <Swatch p={p} />
                <span className="flex items-start justify-between gap-2">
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
