"use client";

import * as React from "react";
import { ChevronDown } from "lucide-react";
import { api } from "@/lib/api";
import { cn } from "@/lib/utils";
import { Progress } from "@/components/ui";
import { addDays } from "./schedule";
import type { HistoryResponse } from "./types";

function shortDay(key: string) {
  const [y, m, d] = key.split("-").map(Number);
  return new Date(y, m - 1, d).toLocaleDateString("es", { day: "numeric", month: "short" });
}

/** Adherencia (% de tomas hechas) por semana y los últimos días. */
export function AdherenceSection({ reloadKey }: { reloadKey: number }) {
  const [open, setOpen] = React.useState(false);
  const [data, setData] = React.useState<HistoryResponse | null>(null);

  React.useEffect(() => {
    if (!open) return;
    let cancelled = false;
    api
      .get<HistoryResponse>("/medications/history")
      .then((r) => !cancelled && setData(r))
      .catch(() => !cancelled && setData(null));
    return () => {
      cancelled = true;
    };
  }, [open, reloadKey]);

  const recent = data?.days.slice(-14) ?? [];

  return (
    <section className="rounded-lg border border-border bg-surface">
      <button
        type="button"
        className="flex w-full items-center justify-between gap-2 p-3 text-sm text-text"
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
      >
        Historial y adherencia
        <ChevronDown className={cn("h-4 w-4 text-text-3 transition-transform", open && "rotate-180")} />
      </button>
      {open && (
        <div className="space-y-4 border-t border-border p-3">
          {!data ? (
            <p className="text-xs text-text-3">Cargando…</p>
          ) : data.weeks.every((w) => w.expected === 0) ? (
            <p className="text-xs text-text-3">Todavía no hay tomas programadas en las últimas semanas.</p>
          ) : (
            <>
              <ul className="space-y-2">
                {data.weeks.map((w) => (
                  <li key={w.start} className="space-y-1">
                    <div className="flex items-baseline justify-between text-xs text-text-2">
                      <span>
                        {shortDay(w.start)} – {shortDay(addDays(w.start, 6))}
                      </span>
                      <span className="text-text">
                        {w.pct === null ? "—" : `${w.pct}%`}{" "}
                        <span className="text-text-3">
                          ({w.taken}/{w.expected})
                        </span>
                      </span>
                    </div>
                    <Progress value={w.pct ?? 0} />
                  </li>
                ))}
              </ul>
              <div>
                <p className="mb-1.5 text-xs text-text-3">Últimos 14 días</p>
                <div className="flex gap-1">
                  {recent.map((d) => {
                    const state =
                      d.expected === 0 ? "none" : d.taken === d.expected ? "ok" : d.taken > 0 ? "some" : "miss";
                    return (
                      <span
                        key={d.date}
                        title={`${shortDay(d.date)}: ${d.taken}/${d.expected}`}
                        className={cn(
                          "h-6 flex-1 rounded-sm",
                          state === "ok" && "bg-success",
                          state === "some" && "bg-warning",
                          state === "miss" && "bg-danger",
                          state === "none" && "bg-surface-2"
                        )}
                      />
                    );
                  })}
                </div>
              </div>
            </>
          )}
        </div>
      )}
    </section>
  );
}
