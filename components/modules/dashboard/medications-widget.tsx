"use client";

import * as React from "react";
import { Pill } from "lucide-react";
import { api, ApiClientError } from "@/lib/api";
import { cn } from "@/lib/utils";
import { minutesInZone } from "@/lib/tz";
import { COLOR_HEX, toMinutes } from "@/components/modules/medications/schedule";
import { todayKey, type TodayDose, type TodayResponse } from "@/components/modules/medications/types";
import { WidgetEmpty, WidgetError, WidgetShell, WidgetSkeleton } from "./widget-shell";

const MAX_VISIBLE = 4;

type State =
  | { status: "loading" }
  | { status: "error"; message: string }
  | { status: "ready"; doses: TodayDose[] };

/** Widget: las tomas de hoy que faltan por marcar. */
export function MedicationsWidget() {
  const [state, setState] = React.useState<State>({ status: "loading" });

  React.useEffect(() => {
    let cancelled = false;
    api
      .get<TodayResponse>(`/medications/today?date=${todayKey()}`)
      .then((r) => !cancelled && setState({ status: "ready", doses: r.doses }))
      .catch((error: unknown) => {
        if (cancelled) return;
        setState({
          status: "error",
          message: error instanceof ApiClientError ? error.message : "No se pudieron cargar los medicamentos",
        });
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const doses = state.status === "ready" ? state.doses : [];
  const now = minutesInZone();
  // Igual que la pestaña Hoy del módulo: una toma pospuesta sigue pendiente y
  // se atrasa al vencer el aplazamiento (o 30 min después de su hora).
  const pending = doses
    .filter((d) => d.status === "pending" || d.status === "snoozed")
    .map((d) => ({
      ...d,
      late: (d.status === "snoozed" && d.snoozedUntil ? toMinutes(d.snoozedUntil) : toMinutes(d.time) + 30) < now,
    }))
    .sort((a, b) => Number(b.late) - Number(a.late) || a.time.localeCompare(b.time));
  const late = pending.filter((d) => d.late).length;
  const skipped = doses.filter((d) => d.status === "skipped").length;

  return (
    <WidgetShell href="/medications" title="Medicamentos de hoy" icon={Pill}>
      {state.status === "loading" && <WidgetSkeleton />}
      {state.status === "error" && <WidgetError message={state.message} />}
      {state.status === "ready" &&
        (doses.length === 0 ? (
          <WidgetEmpty title="Hoy no te toca nada" />
        ) : pending.length === 0 ? (
          <WidgetEmpty
            title={skipped ? `Nada pendiente. Omitiste ${skipped} ${skipped === 1 ? "toma" : "tomas"}.` : "Todo tomado por hoy"}
          />
        ) : (
          <div className="space-y-2.5">
            <p className="flex items-baseline gap-2">
              <span className="font-mono text-3xl leading-none tabular-nums text-text">{pending.length}</span>
              <span className="text-sm text-text-2">{pending.length === 1 ? "toma pendiente" : "tomas pendientes"}</span>
              {late ? <span className="text-xs font-medium text-danger">{late} atrasada{late === 1 ? "" : "s"}</span> : null}
            </p>
            <ul className="space-y-2">
              {pending.slice(0, MAX_VISIBLE).map((d) => (
                <li key={`${d.medicationId}-${d.time}`} className="flex items-baseline gap-2">
                  <span
                    className="h-2 w-2 shrink-0 self-center rounded-full"
                    style={{ backgroundColor: COLOR_HEX[d.color] }}
                    aria-hidden
                  />
                  <span className={cn("w-11 shrink-0 font-mono text-xs", d.late ? "text-danger" : "text-text-2")}>
                    {d.time}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="line-clamp-2 break-words text-sm text-text">{d.name}</span>
                    {d.dose || d.late || d.status === "snoozed" ? (
                      <span className="line-clamp-2 break-words text-xs text-text-3">
                        {[
                          d.dose ? [d.dose, d.doseUnit].filter(Boolean).join(" ") : null,
                          d.status === "snoozed" && d.snoozedUntil ? `Pospuesta hasta ${d.snoozedUntil}` : null,
                          d.late ? "Atrasada" : null,
                        ]
                          .filter(Boolean)
                          .join(" · ")}
                      </span>
                    ) : null}
                  </span>
                </li>
              ))}
              {pending.length > MAX_VISIBLE ? (
                <li className="pl-4 text-xs text-text-3">+{pending.length - MAX_VISIBLE} más</li>
              ) : null}
            </ul>
          </div>
        ))}
    </WidgetShell>
  );
}
