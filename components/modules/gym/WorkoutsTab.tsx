"use client";

import * as React from "react";
import Link from "next/link";
import { CalendarDays, ChevronRight } from "lucide-react";
import { Badge, Button, EmptyState, Skeleton, toast } from "@/components/ui";
import { api, ApiClientError } from "@/lib/api";
import {
  formatAmount,
  formatDate,
  formatDuration,
  formatMonth,
  type WorkoutSummary,
} from "@/components/modules/gym/types";
import { ErrorState } from "@/components/ui/error-state";

export function WorkoutsTab({ onGoToRoutines }: { onGoToRoutines?: () => void }) {
  const [workouts, setWorkouts] = React.useState<WorkoutSummary[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [failed, setFailed] = React.useState(false);
  const [attempt, setAttempt] = React.useState(0);

  React.useEffect(() => {
    let active = true;
    setLoading(true);
    setFailed(false);
    (async () => {
      try {
        const data = await api.get<WorkoutSummary[]>("/gym/workouts");
        if (active) setWorkouts(data);
      } catch (error) {
        if (active) {
          setFailed(true);
          toast({
            variant: "destructive",
            title: "No se pudo cargar el historial",
            description:
              error instanceof ApiClientError ? error.message : "Intenta de nuevo",
          });
        }
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [attempt]);

  // Llegan del más reciente al más antiguo: basta agrupar por mes en orden.
  const months: { key: string; items: WorkoutSummary[] }[] = [];
  for (const workout of workouts) {
    const key = workout.date.slice(0, 7);
    const last = months[months.length - 1];
    if (last?.key === key) last.items.push(workout);
    else months.push({ key, items: [workout] });
  }

  if (loading) {
    return (
      <div className="space-y-2">
        {[0, 1, 2, 3].map((key) => (
          <Skeleton key={key} className="h-16 w-full" />
        ))}
      </div>
    );
  }

  if (failed) {
    return (
      <ErrorState title="No se pudo cargar el historial" onRetry={() => setAttempt((n) => n + 1)} />
    );
  }

  if (workouts.length === 0) {
    return (
      <EmptyState
        icon={CalendarDays}
        title="Sin entrenos todavía"
        description="Inicia un entreno desde una rutina y aparecerá aquí."
        action={
          onGoToRoutines ? (
            <Button size="sm" onClick={onGoToRoutines}>
              Ir a rutinas
            </Button>
          ) : undefined
        }
      />
    );
  }

  return (
    <div className="space-y-5">
      {months.map((month) => (
        <section key={month.key} className="space-y-2">
          <div className="flex items-baseline justify-between gap-3">
            <h3 className="text-sm font-medium text-text">{formatMonth(month.key)}</h3>
            <p className="text-xs text-text-3">
              {month.items.length} {month.items.length === 1 ? "entreno" : "entrenos"}
            </p>
          </div>
          <ul className="divide-y divide-border overflow-hidden rounded-lg border border-border bg-surface">
            {month.items.map((workout) => (
              <li key={workout.id}>
                <Link
                  href={`/gym/workout/${workout.id}`}
                  className="flex items-center gap-3 px-4 py-3 transition-colors hover:bg-surface-2"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <span className="truncate text-sm font-medium text-text">
                        {workout.routineName}
                      </span>
                      {!workout.finishedAt ? <Badge variant="warning">En curso</Badge> : null}
                    </div>
                    <p className="mt-0.5 text-xs text-text-2">
                      {formatDate(workout.date)}
                      {workout.finishedAt ? ` · ${formatDuration(workout.durationSecs)}` : null}
                      {` · ${workout.setCount} ${workout.setCount === 1 ? "serie" : "series"}`}
                    </p>
                  </div>

                  {workout.totalVolume > 0 ? (
                    <div className="shrink-0 text-right">
                      <p className="font-mono text-sm tabular-nums text-text">
                        {formatAmount(workout.totalVolume)} kg
                      </p>
                      <p className="text-[11px] text-text-3">volumen</p>
                    </div>
                  ) : null}

                  <ChevronRight className="h-4 w-4 shrink-0 text-text-3" aria-hidden />
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ))}

      {workouts.length >= 50 ? (
        <p className="text-center text-xs text-text-3">Se muestran los 50 entrenos más recientes.</p>
      ) : null}
    </div>
  );
}
