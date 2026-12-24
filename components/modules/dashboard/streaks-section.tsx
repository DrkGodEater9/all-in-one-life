"use client";

import * as React from "react";
import { Check, Flame, Plus, Trash2 } from "lucide-react";
import { api, ApiClientError } from "@/lib/api";
import { cn, toDateKey } from "@/lib/utils";
import { Button, EmptyState, Skeleton, toast } from "@/components/ui";
import { WidgetShell } from "./widget-shell";
import { StreakDialog } from "./streak-dialog";
import type { Streak } from "./streak-types";
import { confirmAction } from "@/components/ui/confirm";

const STATUS_LABEL: Record<Streak["status"], string> = {
  done: "Cumplida hoy",
  due: "Toca hoy",
  rest: "Día de descanso",
  lost: "Perdida, empieza de nuevo",
  new: "Sin empezar",
};

/** Rachas debajo del dashboard: se crean aquí y cuentan día a día. */
export function StreaksSection() {
  const [streaks, setStreaks] = React.useState<Streak[] | null>(null);
  const [error, setError] = React.useState<string | null>(null);
  const [creating, setCreating] = React.useState(false);
  const [busyId, setBusyId] = React.useState<number | null>(null);

  React.useEffect(() => {
    api
      .get<Streak[]>(`/streaks?today=${toDateKey()}`)
      .then((data) => {
        setStreaks(data);
        setError(null);
      })
      .catch((err: unknown) =>
        setError(err instanceof ApiClientError ? err.message : "No se pudieron cargar las rachas")
      );
  }, []);

  async function toggle(streak: Streak) {
    setBusyId(streak.id);
    try {
      const updated = await api.put<Streak>(`/streaks/${streak.id}/checkin`, {
        date: toDateKey(),
        done: !streak.doneToday,
      });
      setStreaks((list) => list?.map((s) => (s.id === updated.id ? updated : s)) ?? list);
    } catch (err) {
      toast({
        variant: "destructive",
        title: "No se pudo actualizar la racha",
        description: err instanceof ApiClientError ? err.message : "Inténtalo de nuevo",
      });
    } finally {
      setBusyId(null);
    }
  }

  async function remove(streak: Streak) {
    if (!(await confirmAction({ title: `¿Eliminar la racha «${streak.name}»?`, description: "Se borra todo su historial.", confirmLabel: "Eliminar racha" }))) return;
    try {
      await api.delete(`/streaks/${streak.id}`);
      setStreaks((list) => list?.filter((s) => s.id !== streak.id) ?? list);
    } catch (err) {
      toast({
        variant: "destructive",
        title: "No se pudo eliminar",
        description: err instanceof ApiClientError ? err.message : "Inténtalo de nuevo",
      });
    }
  }

  return (
    <WidgetShell title="Rachas" icon={Flame}>
      {error ? (
        <p className="text-xs text-danger">{error}</p>
      ) : streaks === null ? (
        <div className="space-y-2">
          <Skeleton className="h-9 w-full" />
          <Skeleton className="h-9 w-full" />
        </div>
      ) : streaks.length === 0 ? (
        <EmptyState
          icon={Flame}
          title="Aún no tienes rachas"
          description="Crea una para llevar la cuenta de un hábito."
          className="py-4"
        />
      ) : (
        <ul className="space-y-1.5">
          {streaks.map((s) => (
            <li
              key={s.id}
              className="group flex items-center gap-2.5 rounded-lg py-1.5 pl-2.5 pr-2"
              style={{ backgroundColor: `color-mix(in srgb, ${s.color} 13%, transparent)` }}
              title={`${STATUS_LABEL[s.status]} · mejor racha ${s.best}`}
            >
              <Flame
                className={cn("h-4 w-4 shrink-0", s.current === 0 && "opacity-40")}
                style={{ color: s.color }}
                aria-hidden
              />
              <span className="min-w-0 flex-1 truncate text-sm text-text">{s.name}</span>

              <button
                type="button"
                aria-label={`Eliminar racha ${s.name}`}
                onClick={() => remove(s)}
                className="hover-reveal tap-target rounded-sm text-text-3 transition-opacity hover:text-danger"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>

              <span className="w-6 shrink-0 text-right font-mono text-sm tabular-nums text-text-2">{s.current}</span>

              <button
                type="button"
                role="checkbox"
                aria-checked={s.doneToday}
                aria-label={`${s.doneToday ? "Deshacer" : "Marcar"} ${s.name} hoy`}
                disabled={busyId === s.id}
                onClick={() => toggle(s)}
                className={cn(
                  "tap-target flex h-6 w-6 shrink-0 items-center justify-center rounded-full border transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-accent disabled:opacity-50",
                  s.doneToday ? "border-transparent text-white" : "border-text-3/50 text-transparent hover:border-text"
                )}
                style={s.doneToday ? { backgroundColor: s.color } : undefined}
              >
                <Check className="h-3.5 w-3.5" strokeWidth={3} />
              </button>
            </li>
          ))}
        </ul>
      )}

      <Button type="button" size="sm" variant="ghost" className="-ml-2 mt-2" onClick={() => setCreating(true)}>
        <Plus className="h-3.5 w-3.5" />
        Nueva racha
      </Button>

      <StreakDialog
        open={creating}
        onOpenChange={setCreating}
        onCreated={(s) => setStreaks((list) => [...(list ?? []), s])}
      />
    </WidgetShell>
  );
}
