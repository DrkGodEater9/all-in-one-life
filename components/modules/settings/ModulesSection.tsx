"use client";

import * as React from "react";
import { useModulePrefs } from "@/components/layout/ModulePrefs";
import { Card, CardContent, CardDescription, CardHeader, CardTitle, Switch, toast } from "@/components/ui";
import { TOGGLEABLE_MODULES } from "@/lib/modules";
import { ApiClientError } from "@/lib/api";
import { cn } from "@/lib/utils";

const ROW = "grid grid-cols-[minmax(0,1fr)_3.5rem_4.5rem] items-center gap-2 sm:grid-cols-[minmax(0,1fr)_5rem_5rem] sm:gap-4";
/** Toda la celda se puede tocar, no solo el interruptor. */
const CELL = "flex min-h-11 cursor-pointer items-center justify-center";

/** Qué módulos quieres ver (menú) y cuáles de ellos muestran su card en el Home. */
export function ModulesSection() {
  const { isHidden, isWidgetHidden, setVisible, setWidgetVisible } = useModulePrefs();

  async function run(action: Promise<void>) {
    try {
      await action;
    } catch (e) {
      toast({
        variant: "destructive",
        title: "No se pudo guardar el cambio",
        description: e instanceof ApiClientError ? e.message : "Inténtalo de nuevo",
      });
    }
  }

  const pages = TOGGLEABLE_MODULES.filter((m) => m.id !== "streaks"); // las rachas no tienen página propia
  const active = pages.filter((m) => !isHidden(m.id)).length;

  return (
    <Card>
      <CardHeader>
        <CardTitle role="heading" aria-level={2}>Módulos</CardTitle>
        <CardDescription>
          {active} de {pages.length} activos. Apagar un módulo lo quita del menú y del Home; tus datos no se borran.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <div aria-hidden className={cn(ROW, "border-b border-border pb-2 text-xs text-text-3")}>
          <span>Nombre</span>
          <span className="text-center">Activo</span>
          <span className="text-center">En el Home</span>
        </div>
        <ul className="divide-y divide-border">
          {TOGGLEABLE_MODULES.map((m) => {
            const off = isHidden(m.id);
            const widgetOff = isWidgetHidden(m.id);
            const widgetOnly = m.id === "streaks";
            return (
              <li key={m.id} className={cn(ROW, "py-1.5")}>
                <div className="min-w-0">
                  <p className={cn("text-sm", off ? "text-text-3" : "text-text")}>{m.label}</p>
                  <p className="text-xs text-text-3">{off ? "Apagado" : m.hint}</p>
                </div>

                {widgetOnly ? (
                  <span aria-hidden className="text-center text-xs text-text-3">
                    —
                  </span>
                ) : (
                  <label className={CELL}>
                    <Switch
                      checked={!off}
                      onCheckedChange={(v) => void run(setVisible(m.id, v))}
                      aria-label={`Módulo ${m.label}`}
                    />
                  </label>
                )}

                <label className={CELL}>
                  <Switch
                    checked={!widgetOff && !off}
                    disabled={off}
                    onCheckedChange={(v) => void run(setWidgetVisible(m.id, v))}
                    aria-label={`Card de ${m.label} en el Home`}
                  />
                </label>
              </li>
            );
          })}
        </ul>
      </CardContent>
    </Card>
  );
}
