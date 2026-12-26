"use client";

import * as React from "react";
import { eachDayOfInterval, endOfWeek, format, isToday, startOfWeek } from "date-fns";
import { es } from "date-fns/locale";

import { cn, formatTime, toDateKey } from "@/lib/utils";
import { categoryMeta } from "./constants";
import { taskColor } from "./MonthView";
import { dateKeyOf, type CalendarEventDTO, type TaskDayDTO } from "./types";

const WEEK_OPTS = { weekStartsOn: 1 as const, locale: es };

const ENTRY_CLASS =
  "flex min-h-10 items-start gap-2 rounded-sm border border-border px-2 py-1.5 text-left transition-colors hover:border-accent/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/60";

type Entry =
  | { time: string; event: CalendarEventDTO; task?: undefined }
  | { time: string | null; task: TaskDayDTO; event?: undefined };

interface WeekViewProps {
  cursor: Date;
  events: CalendarEventDTO[];
  tasks?: TaskDayDTO[];
  /** Falló la carga de eventos: un día sin nada no se puede dar por libre. */
  failed?: boolean;
  onSelectDay: (date: Date) => void;
  onSelectEvent: (event: CalendarEventDTO) => void;
}

/**
 * 7 columnas desde `xl` (antes quedan tan angostas que cortan las palabras). Debajo, una fila por día (fecha a la izquierda): los
 * días libres ocupan una línea en vez de un bloque vacío.
 */
export function WeekView({ cursor, events, tasks = [], failed = false, onSelectDay, onSelectEvent }: WeekViewProps) {
  const days = React.useMemo(
    () =>
      eachDayOfInterval({
        start: startOfWeek(cursor, WEEK_OPTS),
        end: endOfWeek(cursor, WEEK_OPTS),
      }),
    [cursor]
  );

  /** dateKey → eventos y tareas juntos, por hora (sin hora, al final). */
  const byDay = React.useMemo(() => {
    const map = new Map<string, Entry[]>();
    const push = (key: string, entry: Entry) => {
      const list = map.get(key);
      if (list) list.push(entry);
      else map.set(key, [entry]);
    };
    for (const event of events) push(dateKeyOf(event.date), { time: formatTime(event.time), event });
    for (const task of tasks) push(dateKeyOf(task.date), { time: task.time, task });
    for (const list of map.values()) {
      list.sort((a, b) => (a.time ?? "99:99").localeCompare(b.time ?? "99:99"));
    }
    return map;
  }, [events, tasks]);

  return (
    <div className="grid grid-cols-1 gap-px overflow-hidden rounded-lg border border-border bg-border xl:grid-cols-7">
      {days.map((day) => {
        const key = toDateKey(day);
        const entries = byDay.get(key) ?? [];
        const today = isToday(day);

        return (
          <div key={key} className="flex min-w-0 bg-surface xl:min-h-[14rem] xl:flex-col">
            <button
              type="button"
              onClick={() => onSelectDay(day)}
              aria-label={`Ver ${format(day, "EEEE d 'de' LLLL", { locale: es })}`}
              aria-current={today ? "date" : undefined}
              className="flex w-16 shrink-0 flex-col items-center justify-start gap-0.5 border-r border-border py-2 transition-colors hover:bg-surface-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-accent/60 xl:w-full xl:justify-center xl:border-b xl:border-r-0"
            >
              <span className="text-[11px] uppercase tracking-wide text-text-3">
                {format(day, "EEE", { locale: es })}
              </span>
              <span
                className={cn(
                  "flex h-7 w-7 items-center justify-center rounded-sm text-sm tabular-nums",
                  today ? "bg-accent font-medium text-on-accent" : "text-text"
                )}
              >
                {format(day, "d")}
              </span>
            </button>

            <div className="flex min-w-0 flex-1 flex-col justify-center gap-1 p-2 xl:justify-start">
              {entries.length === 0 ? <p className="px-1 text-xs text-text-3">{failed ? "Sin datos" : "Libre"}</p> : null}
              {entries.map(({ time, event, task }) =>
                event ? (
                  <button
                    key={event.id}
                    type="button"
                    onClick={() => onSelectEvent(event)}
                    title={`Editar ${event.title}`}
                    className={ENTRY_CLASS + " bg-surface-2"}
                  >
                    <span className={cn("mt-1 h-1.5 w-1.5 shrink-0 rounded-full", categoryMeta(event.category).dot)} aria-hidden />
                    <span className="min-w-0">
                      <span className="block font-mono text-[11px] text-text-2">{time}</span>
                      <span className="line-clamp-2 break-words text-xs text-text">{event.title}</span>
                    </span>
                  </button>
                ) : (
                  <button
                    key={`task-${task.id}`}
                    type="button"
                    onClick={() => onSelectDay(day)}
                    className={ENTRY_CLASS + " border-dashed bg-surface"}
                  >
                    <span
                      className="mt-1 h-1.5 w-1.5 shrink-0 rounded-full"
                      style={{ backgroundColor: taskColor(task) }}
                      aria-hidden
                    />
                    <span className="min-w-0">
                      <span className="block font-mono text-[11px] text-text-2">
                        {time ? `${time} · Tarea` : "Tarea"}
                      </span>
                      <span
                        className={cn(
                          "line-clamp-2 break-words text-xs text-text",
                          task.status === "done" && "text-text-3 line-through"
                        )}
                      >
                        {task.title}
                      </span>
                    </span>
                  </button>
                )
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
}

export default WeekView;
