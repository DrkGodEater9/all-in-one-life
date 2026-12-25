"use client";

import * as React from "react";
import { api } from "@/lib/api";
import { cn } from "@/lib/utils";
import { Progress } from "@/components/ui";
import { ErrorState } from "@/components/ui/error-state";
import { addDays } from "./schedule";
import { Disclosure } from "./Disclosure";
import type { HistoryResponse } from "./types";

function shortDay(key: string) {
  const [y, m, d] = key.split("-").map(Number);
  return new Date(y, m - 1, d).toLocaleDateString("es", { day: "numeric", month: "short" });
}

const DAY_STATES = [
  { id: "ok", label: "Todas", tone: "bg-success" },
  { id: "some", label: "Algunas", tone: "bg-warning" },
  { id: "miss", label: "Ninguna", tone: "bg-danger" },
  { id: "none", label: "No tocaba", tone: "bg-surface-2" },
] as const;

/** Adherencia (% de tomas hechas) por semana y los últimos días. */
export function AdherenceSection({ reloadKey }: { reloadKey: number }) {
  const [open, setOpen] = React.useState(false);
  const [data, setData] = React.useState<HistoryResponse | null>(null);
  const [failed, setFailed] = React.useState(false);
  const [attempt, setAttempt] = React.useState(0);

  React.useEffect(() => {
    if (!open) return;
    let cancelled = false;
    setFailed(false);
    api
      .get<HistoryResponse>("/medications/history")
      .then((r) => !cancelled && setData(r))
      .catch(() => !cancelled && setFailed(true));
    return () => {
      cancelled = true;
    };
  }, [open, reloadKey, attempt]);

  const recent = data?.days.slice(-14) ?? [];

  return (
    <Disclosure title="Historial de tomas" summary="Cumplimiento por semana y últimos 14 días" open={open} onToggle={() => setOpen((o) => !o)}>
      {failed ? (
        <ErrorState compact title="No se pudo cargar el historial" onRetry={() => setAttempt((n) => n + 1)} />
      ) : !data ? (
        <p role="status" className="text-xs text-text-3">
          Cargando…
        </p>
      ) : data.weeks.every((w) => w.expected === 0) ? (
        <p className="text-xs text-text-3">Todavía no hay tomas programadas en las últimas semanas.</p>
      ) : (
        <>
          <div>
            <p className="mb-1.5 text-xs text-text-2">Últimos 14 días</p>
            <div className="flex gap-1">
              {recent.map((d) => {
                const state = d.expected === 0 ? "none" : d.taken === d.expected ? "ok" : d.taken > 0 ? "some" : "miss";
                const text = `${shortDay(d.date)}: ${d.taken}/${d.expected}`;
                return (
                  <span
                    key={d.date}
                    role="img"
                    aria-label={text}
                    title={text}
                    className={cn("h-6 flex-1 rounded-sm", DAY_STATES.find((s) => s.id === state)!.tone)}
                  />
                );
              })}
            </div>
            <ul className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-xs text-text-3">
              {DAY_STATES.map((s) => (
                <li key={s.id} className="flex items-center gap-1.5">
                  <span className={cn("h-2 w-2 rounded-sm", s.tone)} aria-hidden />
                  {s.label}
                </li>
              ))}
            </ul>
          </div>
          <ul className="space-y-2">
            {data.weeks.map((w) => (
              <li key={w.start} className="space-y-1">
                <div className="flex items-baseline justify-between gap-2 text-xs text-text-2">
                  <span>
                    {shortDay(w.start)} – {shortDay(addDays(w.start, 6))}
                  </span>
                  <span className="text-text">
                    {w.pct === null ? "—" : `${w.pct}%`}{" "}
                    <span className="text-text-3">
                      ({w.taken} de {w.expected})
                    </span>
                  </span>
                </div>
                <Progress value={w.pct ?? 0} />
              </li>
            ))}
          </ul>
        </>
      )}
    </Disclosure>
  );
}
