"use client";

import * as React from "react";
import { Pill } from "lucide-react";
import { api, ApiClientError } from "@/lib/api";
import { EmptyState } from "@/components/ui";
import { COLOR_HEX } from "@/components/modules/medications/schedule";
import { todayKey, type TodayDose, type TodayResponse } from "@/components/modules/medications/types";
import { WidgetError, WidgetShell, WidgetSkeleton } from "./widget-shell";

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

  const pending = state.status === "ready" ? state.doses.filter((d) => d.status === "pending") : [];

  return (
    <WidgetShell href="/medications" title="Medicamentos de hoy" icon={Pill}>
      {state.status === "loading" && <WidgetSkeleton />}
      {state.status === "error" && <WidgetError message={state.message} />}
      {state.status === "ready" &&
        (state.doses.length === 0 ? (
          <EmptyState title="Hoy no te toca nada" className="py-4" />
        ) : pending.length === 0 ? (
          <EmptyState title="Todo tomado por hoy" className="py-4" />
        ) : (
          <ul className="space-y-2">
            {pending.slice(0, MAX_VISIBLE).map((d) => (
              <li key={`${d.medicationId}-${d.time}`} className="flex items-center gap-2">
                <span className="h-2 w-2 shrink-0 rounded-full" style={{ backgroundColor: COLOR_HEX[d.color] }} aria-hidden />
                <span className="w-11 shrink-0 text-xs text-text-3">{d.time}</span>
                <span className="truncate text-sm text-text">{d.name}</span>
              </li>
            ))}
            {pending.length > MAX_VISIBLE ? (
              <li className="pl-4 text-xs text-text-3">+{pending.length - MAX_VISIBLE} más</li>
            ) : null}
          </ul>
        ))}
    </WidgetShell>
  );
}
