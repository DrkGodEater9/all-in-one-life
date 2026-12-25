"use client";

import * as React from "react";
import {
  eachDayOfInterval,
  endOfMonth,
  endOfWeek,
  format,
  isSameMonth,
  isToday,
  startOfMonth,
  startOfWeek,
} from "date-fns";
import { es } from "date-fns/locale";

import { cn, toDateKey } from "@/lib/utils";
import { CATEGORY_META } from "./constants";
import { labelColorVar, QUADRANT_META, quadrantOf } from "@/components/modules/tasks/constants";
import { dateKeyOf, type CalendarEventDTO, type TaskDayDTO } from "./types";

const WEEK_OPTS = { weekStartsOn: 1 as const, locale: es };
const WEEKDAYS = ["Lun", "Mar", "Mié", "Jue", "Vie", "Sáb", "Dom"];

const MAX_CHIPS = 4;
const MAX_DOTS = 3;

interface DayItem {
  id: string;
  title: string;
  /** Clase de color (eventos). */
  dotClass?: string;
  /** Color CSS (tareas). */
  color?: string;
  /** Tarea completada: se muestra tachada y atenuada. */
  done?: boolean;
}

interface MonthViewProps {
  cursor: Date;
  events: CalendarEventDTO[];
  tasks?: TaskDayDTO[];
  /** Día marcado cuando su agenda se muestra debajo (pantallas angostas). */
  selectedKey?: string;
  onSelectDay: (date: Date) => void;
}

/**
 * Grid del mes, siempre al ancho disponible. Bajo `lg` las celdas solo muestran
 * puntos (la agenda del día va debajo); desde `lg`, los títulos.
 */
/** Color del punto de una tarea: el de su etiqueta; sin etiqueta, el de su cuadrante. */
function taskColor(task: TaskDayDTO): string {
  if (task.labelColor) return labelColorVar(task.labelColor);
  const meta = QUADRANT_META[quadrantOf(task.urgent, task.important)];
  // `eliminate` usa el color de borde, casi invisible como punto.
  return meta.key === "eliminate" ? "var(--color-text-3)" : meta.cssVar;
}

/** Color del punto de una tarea (compartido con la vista de semana). */
export { taskColor };

export function MonthView({ cursor, events, tasks = [], selectedKey, onSelectDay }: MonthViewProps) {
  const days = React.useMemo(
    () =>
      eachDayOfInterval({
        start: startOfWeek(startOfMonth(cursor), WEEK_OPTS),
        end: endOfWeek(endOfMonth(cursor), WEEK_OPTS),
      }),
    [cursor]
  );

  /** dateKey → eventos y luego tareas pendientes de ese día, como chips. */
  const itemsByDay = React.useMemo(() => {
    const map = new Map<string, DayItem[]>();
    const push = (key: string, item: DayItem) => {
      const list = map.get(key) ?? [];
      list.push(item);
      map.set(key, list);
    };
    for (const event of events) {
      push(dateKeyOf(event.date), {
        id: `e-${event.id}`,
        title: event.title,
        dotClass: CATEGORY_META[event.category].dot,
      });
    }
    for (const task of tasks) {
      push(dateKeyOf(task.date), {
        id: `t-${task.id}`,
        title: task.title,
        color: taskColor(task),
        done: task.status === "done",
      });
    }
    return map;
  }, [events, tasks]);

  return (
    <div className="w-full overflow-hidden rounded-lg border border-border bg-surface">
      <div className="grid grid-cols-7 border-b border-border" aria-hidden>
        {WEEKDAYS.map((d) => (
          <div key={d} className="py-2 text-center text-[11px] font-medium text-text-3">
            {d}
          </div>
        ))}
      </div>

      <div className="grid grid-cols-7">
        {days.map((day) => {
          const key = toDateKey(day);
          const items = itemsByDay.get(key) ?? [];
          const outside = !isSameMonth(day, cursor);
          const today = isToday(day);
          const selected = key === selectedKey;
          // Si solo sobraría uno, cabe en el sitio del "+1 más".
          const chips = items.length > MAX_CHIPS ? items.slice(0, MAX_CHIPS - 1) : items;

          return (
            <button
              key={key}
              type="button"
              onClick={() => onSelectDay(day)}
              aria-pressed={selectedKey ? selected : undefined}
              aria-current={today ? "date" : undefined}
              aria-label={`${format(day, "EEEE d 'de' LLLL", { locale: es })}${
                items.length ? `, ${items.length} ${items.length === 1 ? "evento o tarea" : "eventos o tareas"}` : ""
              }`}
              className={cn(
                "flex h-12 min-w-0 flex-col items-center gap-1 overflow-hidden border-b border-r border-border p-1 transition-colors [&:nth-child(7n)]:border-r-0 sm:h-16 lg:h-[8.5rem] lg:items-start lg:p-1.5",
                "hover:bg-surface-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-accent/60",
                outside && "text-text-3",
                selected && "bg-surface-2 ring-2 ring-inset ring-accent"
              )}
            >
              <span
                className={cn(
                  "flex h-6 w-6 shrink-0 items-center justify-center rounded-sm text-xs tabular-nums",
                  today ? "bg-accent font-medium text-on-accent" : outside ? "text-text-3" : "text-text"
                )}
              >
                {format(day, "d")}
              </span>

              {/* Angosto: un punto por evento/tarea. */}
              <span className="flex max-w-full items-center justify-center gap-0.5 lg:hidden">
                {items.slice(0, MAX_DOTS).map((item) => (
                  <span
                    key={item.id}
                    className={cn("h-1.5 w-1.5 rounded-full", item.dotClass, item.done && "opacity-40")}
                    style={item.color ? { backgroundColor: item.color } : undefined}
                  />
                ))}
                {items.length > MAX_DOTS ? <span className="text-[10px] leading-none text-text-3">+</span> : null}
              </span>

              <span className="hidden w-full min-w-0 flex-col gap-0.5 lg:flex">
                {chips.map((item) => (
                  <span
                    key={item.id}
                    title={item.title}
                    className="flex h-[18px] w-full items-center gap-1 overflow-hidden rounded-sm bg-surface-2 pr-1 text-left text-[11px] leading-none text-text-2"
                  >
                    <span
                      className={cn("h-full w-[3px] shrink-0", item.dotClass)}
                      style={item.color ? { backgroundColor: item.color } : undefined}
                    />
                    <span className={cn("min-w-0 flex-1 truncate", item.done && "line-through opacity-60")}>
                      {item.title}
                    </span>
                  </span>
                ))}
                {items.length > chips.length ? (
                  <span className="px-1 text-left text-[11px] text-text-3">+{items.length - chips.length} más</span>
                ) : null}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

export default MonthView;
