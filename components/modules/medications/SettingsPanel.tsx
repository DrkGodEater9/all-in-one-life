"use client";

import * as React from "react";
import { api } from "@/lib/api";
import { Input, Label, Switch, toast } from "@/components/ui";
import type { MomentId } from "./schedule";
import { enableReminders } from "./reminders";
import { Disclosure } from "./Disclosure";
import { errorText, type MedSettings } from "./types";

const MOMENT_FIELDS: Array<{ id: MomentId; label: string }> = [
  { id: "wake", label: "Despertar" },
  { id: "breakfast", label: "Desayuno" },
  { id: "lunch", label: "Almuerzo" },
  { id: "dinner", label: "Cena" },
  { id: "bed", label: "Acostarme" },
];

/** Recordatorios y horarios del día (para "con el desayuno"…). */
export function SettingsPanel({
  settings,
  onChanged,
  defaultOpen = false,
}: {
  settings: MedSettings;
  onChanged: () => void;
  defaultOpen?: boolean;
}) {
  const [open, setOpen] = React.useState(defaultOpen);
  const [snoozeError, setSnoozeError] = React.useState(false);
  const ref = React.useRef<HTMLDivElement>(null);

  React.useEffect(() => {
    if (defaultOpen) ref.current?.scrollIntoView?.({ block: "start" });
  }, [defaultOpen]);

  async function save(patch: Record<string, unknown>) {
    try {
      await api.put("/medications/settings", patch);
      toast({ title: "Ajustes guardados" });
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
    <div ref={ref}>
      <Disclosure
        title="Recordatorios y horarios"
        summary={`Recordatorios ${settings.remindersOn ? "activados" : "apagados"} · posponer ${settings.snoozeMinutes} min`}
        open={open}
        onToggle={() => setOpen((o) => !o)}
      >
        <label className="flex min-h-10 items-center justify-between gap-3 text-sm text-text-2">
          <span>
            Recordar cada toma
            <span className="block text-xs text-text-3">Solo avisa con la app abierta.</span>
          </span>
          <Switch checked={settings.remindersOn} onCheckedChange={(v) => void toggleReminders(v)} aria-label="Recordatorios" />
        </label>
        <div className="space-y-1.5">
          <Label htmlFor="med-snooze">Al posponer, esperar (minutos)</Label>
          <Input
            id="med-snooze"
            type="number"
            inputMode="numeric"
            min={1}
            max={240}
            className="w-24"
            defaultValue={settings.snoozeMinutes}
            key={settings.snoozeMinutes}
            aria-invalid={snoozeError}
            onBlur={(e) => {
              const n = Math.floor(Number(e.target.value));
              const valid = n >= 1 && n <= 240;
              setSnoozeError(!valid);
              if (valid && n !== settings.snoozeMinutes) void save({ snoozeMinutes: n });
            }}
          />
          {snoozeError && <p className="text-xs text-danger">Escribe un número entre 1 y 240. No se guardó.</p>}
        </div>
        <fieldset className="space-y-2">
          <legend className="text-sm text-text">Tus horarios</legend>
          <p className="text-xs text-text-3">
            Se usan en las tomas “con el desayuno”, “al acostarme” y “veces al día”. Si los cambias, se recalculan solas.
          </p>
          <div className="grid grid-cols-2 gap-3">
            {MOMENT_FIELDS.map((m) => (
              <div key={m.id} className="space-y-1">
                <Label htmlFor={`med-moment-${m.id}`} className="text-xs">
                  {m.label}
                </Label>
                <Input
                  id={`med-moment-${m.id}`}
                  type="time"
                  defaultValue={settings.moments[m.id]}
                  key={settings.moments[m.id]}
                  // Se guarda al salir del campo, no mientras se escribe la hora.
                  onBlur={(e) => {
                    const v = e.target.value;
                    if (v && v !== settings.moments[m.id]) void save({ moments: { [m.id]: v } });
                  }}
                />
              </div>
            ))}
          </div>
        </fieldset>
      </Disclosure>
    </div>
  );
}
