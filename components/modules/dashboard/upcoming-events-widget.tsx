"use client";

import * as React from "react";
import { Calendar } from "lucide-react";
import { api, ApiClientError, qs } from "@/lib/api";
import { cn, toDateKey } from "@/lib/utils";
import { formatDateKeyRelative } from "@/components/modules/tasks/format";
import { categoryMeta } from "@/components/modules/calendar/constants";
import { dateKeyOf, timeOf, type CalendarEventDTO } from "@/components/modules/calendar/types";
import { WidgetEmpty, WidgetError, WidgetShell, WidgetSkeleton } from "./widget-shell";

const MAX_EVENTS = 3;

type State =
  | { status: "loading" }
  | { status: "error"; message: string }
  | { status: "ready"; data: CalendarEventDTO[] };

/** "HH:mm" de la hora local actual del navegador. */
function nowTimeKey(date: Date) {
  return `${String(date.getHours()).padStart(2, "0")}:${String(date.getMinutes()).padStart(2, "0")}`;
}

/** Los 3 próximos eventos: cuándo (día y hora), qué y de qué categoría. */
export function UpcomingEventsWidget() {
  const [state, setState] = React.useState<State>({ status: "loading" });

  React.useEffect(() => {
    let cancelled = false;
    const now = new Date();
    const todayKey = toDateKey(now);
    const nowTime = nowTimeKey(now);

    api
      .get<CalendarEventDTO[]>(`/calendar/events${qs({ from: todayKey })}`)
      .then((events) => {
        if (cancelled) return;
        // El filtro `from` ya descarta días anteriores; falta descartar los
        // eventos de hoy cuya hora ya pasó (la API los sigue devolviendo).
        const upcoming = events
          .filter((event) => {
            const eventDate = dateKeyOf(event.date);
            if (eventDate > todayKey) return true;
            return eventDate === todayKey && timeOf(event.time) >= nowTime;
          })
          .slice(0, MAX_EVENTS);
        setState({ status: "ready", data: upcoming });
      })
      .catch((error: unknown) => {
        if (cancelled) return;
        setState({
          status: "error",
          message:
            error instanceof ApiClientError ? error.message : "No se pudieron cargar los eventos",
        });
      });

    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <WidgetShell href="/calendar" title="Próximos eventos" icon={Calendar}>
      {state.status === "loading" && <WidgetSkeleton />}
      {state.status === "error" && <WidgetError message={state.message} />}
      {state.status === "ready" &&
        (state.data.length === 0 ? (
          <WidgetEmpty title="Sin eventos próximos" href="/calendar" action="Abrir el calendario" />
        ) : (
          <ul className="space-y-2.5">
            {state.data.map((event) => {
              const meta = categoryMeta(event.category);
              const day = dateKeyOf(event.date);
              return (
                <li key={event.id} className="flex items-start gap-3">
                  <span className="w-16 shrink-0">
                    <span
                      className={cn(
                        "block truncate text-xs font-medium",
                        day === toDateKey() ? "text-accent" : "text-text-2"
                      )}
                    >
                      {formatDateKeyRelative(day)}
                    </span>
                    <span className="block font-mono text-xs text-text-3">{timeOf(event.time)}</span>
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="line-clamp-2 break-words text-sm text-text">{event.title}</span>
                    <span className="flex items-center gap-1.5 text-xs text-text-3">
                      <span className={cn("h-1.5 w-1.5 shrink-0 rounded-full", meta.dot)} aria-hidden />
                      {meta.label}
                    </span>
                  </span>
                </li>
              );
            })}
          </ul>
        ))}
    </WidgetShell>
  );
}
