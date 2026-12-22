"use client";

import * as React from "react";
import { useModulePrefs } from "@/components/layout/ModulePrefs";
import { Card, CardContent, CardDescription, CardHeader, CardTitle, Switch, toast } from "@/components/ui";
import { TOGGLEABLE_MODULES } from "@/lib/modules";
import { ApiClientError } from "@/lib/api";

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

  return (
    <Card>
      <CardHeader>
        <CardTitle>Módulos</CardTitle>
        <CardDescription>
          Apaga un módulo para quitarlo del menú y del Home (tus datos no se borran). También puedes dejarlo
          activo y ocultar solo su card del Home.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <div className="mb-2 hidden grid-cols-[1fr_auto_auto] items-center gap-6 px-1 text-xs text-text-3 sm:grid">
          <span />
          <span className="w-16 text-center">Módulo</span>
          <span className="w-16 text-center">En el Home</span>
        </div>
        <ul className="divide-y divide-border">
          {TOGGLEABLE_MODULES.map((m) => {
            const off = isHidden(m.id);
            const widgetOff = isWidgetHidden(m.id);
            const widgetOnly = m.id === "streaks"; // las rachas no tienen página propia
            return (
              <li key={m.id} className="flex flex-col gap-2 py-3 sm:grid sm:grid-cols-[1fr_auto_auto] sm:items-center sm:gap-6">
                <div className="min-w-0">
                  <p className="truncate text-sm text-text">{m.label}</p>
                  <p className="truncate text-xs text-text-3">{m.hint}</p>
                </div>

                <div className="flex items-center gap-6 sm:contents">
                  <label className="flex items-center gap-2 text-xs text-text-2 sm:w-16 sm:justify-center">
                    {widgetOnly ? (
                      <span className="hidden text-text-3 sm:inline">—</span>
                    ) : (
                      <>
                        <Switch
                          checked={!off}
                          onCheckedChange={(v) => void run(setVisible(m.id, v))}
                          aria-label={`Módulo ${m.label}`}
                        />
                        <span className="sm:hidden">Módulo</span>
                      </>
                    )}
                  </label>

                  <label className="flex items-center gap-2 text-xs text-text-2 sm:w-16 sm:justify-center">
                    <Switch
                      checked={!widgetOff}
                      disabled={off}
                      onCheckedChange={(v) => void run(setWidgetVisible(m.id, v))}
                      aria-label={`Card de ${m.label} en el Home`}
                    />
                    <span className="sm:hidden">Home</span>
                  </label>
                </div>
              </li>
            );
          })}
        </ul>
      </CardContent>
    </Card>
  );
}
