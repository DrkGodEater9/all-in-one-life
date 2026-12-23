"use client";

import * as React from "react";
import { api } from "@/lib/api";
import { Input, Label, Switch, toast } from "@/components/ui";
import { MOMENT_LABEL, type MomentId } from "./schedule";
import { enableReminders } from "./reminders";
import { errorText, type MedSettings } from "./types";

/** Momentos del día (para "con el desayuno"…) y recordatorios. */
export function SettingsPanel({ settings, onChanged }: { settings: MedSettings; onChanged: () => void }) {
  async function save(patch: Record<string, unknown>) {
    try {
      await api.put("/medications/settings", patch);
      onChanged();
    } catch (e) {
      toast({ variant: "destructive", title: "No se pudo guardar", description: errorText(e) });
      onChanged();
    }
  }

  async function toggleReminders(on: boolean) {
    if (on) {
      const r = await enableReminders();
      if (!r.ok) {
        toast({ variant: "destructive", title: "No se pudieron activar", description: r.reason });
        return;
      }
    }
    void save({ remindersOn: on });
  }

  return (
    <section className="space-y-3">
      <h3 className="text-sm text-text">Ajustes</h3>
      <div className="space-y-3 rounded-lg border border-border bg-surface p-4">
        <p className="text-xs text-text-3">
          Los momentos del día se usan en las horas “con el desayuno”, “al acostarme” y “N veces al día”. Si los cambias,
          esas tomas se recalculan solas.
        </p>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
          {(Object.keys(MOMENT_LABEL) as MomentId[]).map((m) => (
            <div key={m} className="space-y-1">
              <Label className="text-xs">{MOMENT_LABEL[m].replace("Con el ", "").replace("Con la ", "").replace("Al ", "")}</Label>
              <Input
                type="time"
                value={settings.moments[m]}
                onChange={(e) => e.target.value && void save({ moments: { [m]: e.target.value } })}
              />
            </div>
          ))}
        </div>
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border pt-3 text-sm text-text-2">
          <span>Recordatorios de cada toma (con la app abierta)</span>
          <Switch checked={settings.remindersOn} onCheckedChange={(v) => void toggleReminders(v)} aria-label="Recordatorios" />
        </div>
        <div className="flex flex-wrap items-center justify-between gap-3 text-sm text-text-2">
          <span>Posponer por (minutos)</span>
          <Input
            type="number"
            inputMode="numeric"
            min={1}
            max={240}
            className="w-24"
            defaultValue={settings.snoozeMinutes}
            key={settings.snoozeMinutes}
            onBlur={(e) => {
              const n = Math.floor(Number(e.target.value));
              if (n >= 1 && n <= 240 && n !== settings.snoozeMinutes) void save({ snoozeMinutes: n });
            }}
          />
        </div>
      </div>
    </section>
  );
}
