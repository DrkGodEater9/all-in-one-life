"use client";

import * as React from "react";
import { Check, Flame, MoreVertical, Plus, Trash2 } from "lucide-react";
import { api, ApiClientError } from "@/lib/api";
import { cn, toDateKey } from "@/lib/utils";
import {
  Button,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
  Skeleton,
  toast,
} from "@/components/ui";
import { WidgetError, WidgetShell } from "./widget-shell";
import { StreakDialog } from "./streak-dialog";
import type { Streak } from "./streak-types";
import { confirmAction } from "@/components/ui/confirm";

const STATUS_LABEL: Record<Streak["status"], string> = {
  done: "Cumplida hoy",
  due: "Toca hoy",
  rest: "Día de descanso",
  lost: "Perdida",
  new: "Sin empezar",
};

/** Card de rachas: se crean, marcan y eliminan aquí mismo. */
export function StreaksSection() {
  const [streaks, setStreaks] = React.useState<Streak[] | null>(null);
  const [error, setError] = React.useState<string | null>(null);
  const [creating, setCreating] = React.useState(false);
  const [busyId, setBusyId] = React.useState<number | null>(null);

  const due = streaks?.filter((s) => s.status === "due").length ?? 0;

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
        <WidgetError message={error} />
      ) : streaks === null ? (
        <div className="space-y-2">
          <Skeleton className="h-11 w-full" />
          <Skeleton className="h-11 w-full" />
        </div>
      ) : streaks.length === 0 ? (
        <div className="space-y-2 py-1">
          <p className="text-sm text-text-2">Crea una racha para llevar la cuenta de un hábito.</p>
          <Button type="button" size="sm" onClick={() => setCreating(true)}>
            <Plus className="h-3.5 w-3.5" />
            Nueva racha
          </Button>
        </div>
      ) : (
        <>
          <p className="mb-2 text-xs text-text-2" aria-live="polite">
            {due > 0 ? `${due} por marcar hoy` : "Nada urgente por marcar hoy"}
          </p>
          <ul className="space-y-1.5 [container-type:inline-size]">
            {streaks.map((s) => (
              <li
                key={s.id}
                className="flex flex-wrap items-center gap-x-2.5 gap-y-1 rounded-lg py-1.5 pl-2.5 pr-2"
                style={{ backgroundColor: `color-mix(in srgb, ${s.color} 13%, transparent)` }}
              >
                <Flame
                  className={cn("h-4 w-4 shrink-0", s.current === 0 && "opacity-40")}
                  style={{ color: s.color }}
                  aria-hidden
                />
                {/* En cards angostas el nombre ocupa su propia línea y los controles bajan. */}
                <div className="min-w-0 flex-1 [@container(max-width:17rem)]:basis-[calc(100%-2rem)]">
                  <p className="line-clamp-2 break-words text-sm text-text">{s.name}</p>
                  <p className="text-xs text-text-3">
                    {STATUS_LABEL[s.status]} · mejor {s.best}
                  </p>
                </div>

                <span className="shrink-0 text-right font-mono text-lg tabular-nums text-text [@container(max-width:17rem)]:ml-auto" title="Racha actual">
                  <span className="sr-only">Racha actual: </span>
                  {s.current}
                </span>

                <DropdownMenu modal={false}>
                  <DropdownMenuTrigger asChild>
                    <button
                      type="button"
                      aria-label={`Más opciones de ${s.name}`}
                      className="tap-target flex h-7 w-6 shrink-0 items-center justify-center rounded-sm text-text-3 hover:text-text focus:outline-none focus-visible:ring-2 focus-visible:ring-accent"
                    >
                      <MoreVertical className="h-4 w-4" aria-hidden />
                    </button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end">
                    <DropdownMenuItem className="text-danger" onSelect={() => void remove(s)}>
                      <Trash2 />
                      Eliminar racha
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>

                <button
                  type="button"
                  role="checkbox"
                  aria-checked={s.doneToday}
                  aria-label={`${s.doneToday ? "Deshacer" : "Marcar"} ${s.name} hoy`}
                  disabled={busyId === s.id}
                  onClick={() => toggle(s)}
                  className={cn(
                    "tap-target flex h-9 w-9 shrink-0 items-center justify-center rounded-full border-2 transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-accent disabled:opacity-50",
                    s.doneToday ? "border-transparent text-white" : "border-text-3/60 text-text-3/50 hover:border-text hover:text-text"
                  )}
                  style={s.doneToday ? { backgroundColor: s.color } : undefined}
                >
                  <Check className="h-4 w-4" strokeWidth={3} aria-hidden />
                </button>
              </li>
            ))}
          </ul>
          <Button type="button" size="sm" variant="ghost" className="-ml-2 mt-2" onClick={() => setCreating(true)}>
            <Plus className="h-3.5 w-3.5" />
            Nueva racha
          </Button>
        </>
      )}

      <StreakDialog
        open={creating}
        onOpenChange={setCreating}
        onCreated={(s) => setStreaks((list) => [...(list ?? []), s])}
      />
    </WidgetShell>
  );
}
