"use client";

import * as React from "react";
import {
  addDays,
  addMonths,
  addWeeks,
  endOfMonth,
  endOfWeek,
  format,
  startOfMonth,
  startOfWeek,
} from "date-fns";
import { es } from "date-fns/locale";
import { ChevronLeft, ChevronRight, Plus, Search } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { PageHeader } from "@/components/layout/PageHeader";
import { api, qs } from "@/lib/api";
import { useUrlTab } from "@/lib/use-url-tab";
import { toDateKey } from "@/lib/utils";

import { DayView } from "./DayView";
import { EventFormDialog } from "./EventFormDialog";
import { EventPickerDialog } from "./EventPickerDialog";
import { MonthView } from "./MonthView";
import { WeekView } from "./WeekView";
import { toEditable, type CalendarEventDTO, type EditableEvent, type TaskDayDTO } from "./types";
import { ErrorState } from "@/components/ui/error-state";

type View = "month" | "week" | "day";

const VIEWS = ["month", "week", "day"] as const;
const WEEK_OPTS = { weekStartsOn: 1 as const, locale: es };

/** Rango [from, to] que hay que pedir a la API para la vista actual. */
function rangeFor(view: View, cursor: Date): { from: Date; to: Date } {
  if (view === "week") {
    return { from: startOfWeek(cursor, WEEK_OPTS), to: endOfWeek(cursor, WEEK_OPTS) };
  }
  if (view === "day") return { from: cursor, to: cursor };
  return {
    from: startOfWeek(startOfMonth(cursor), WEEK_OPTS),
    to: endOfWeek(endOfMonth(cursor), WEEK_OPTS),
  };
}

/** Solo la primera letra: `capitalize` de CSS escribiría "25 De Diciembre". */
function sentence(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1);
}

/** `null` hasta montar; `true` cuando el mes cabe con texto en las celdas. */
function useIsWide() {
  const [wide, setWide] = React.useState<boolean | null>(null);
  React.useEffect(() => {
    const query = window.matchMedia?.("(min-width: 1024px)");
    if (!query) {
      setWide(false);
      return;
    }
    const update = () => setWide(query.matches);
    update();
    query.addEventListener?.("change", update);
    return () => query.removeEventListener?.("change", update);
  }, []);
  return wide;
}

export function CalendarClient() {
  const [view, setView] = useUrlTab<View>(VIEWS, "month", "vista");
  const [cursor, setCursor] = React.useState<Date>(() => new Date());
  const [events, setEvents] = React.useState<CalendarEventDTO[]>([]);
  const [taskDays, setTaskDays] = React.useState<TaskDayDTO[]>([]);
  const [loadedRange, setLoadedRange] = React.useState<string | null>(null);
  const [failed, setFailed] = React.useState(false);
  const [refreshKey, setRefreshKey] = React.useState(0);
  const [dialogOpen, setDialogOpen] = React.useState(false);
  const [pickerOpen, setPickerOpen] = React.useState(false);
  const [editing, setEditing] = React.useState<EditableEvent | null>(null);
  const wide = useIsWide();

  const range = React.useMemo(() => rangeFor(view, cursor), [view, cursor]);
  const fromKey = toDateKey(range.from);
  const toKey = toDateKey(range.to);
  const cursorKey = toDateKey(cursor);
  const rangeKey = `${fromKey}_${toKey}`;

  // La vista Día tiene su propio endpoint (eventos + tareas), no necesita esto.
  const needsEvents = view !== "day";
  // Esqueleto solo al cambiar de periodo: al refrescar, lo que hay sigue a la vista.
  const loading = needsEvents && loadedRange !== rangeKey;

  React.useEffect(() => {
    if (!needsEvents) return;
    let cancelled = false;
    setFailed(false);
    // Los puntos de tareas son decorativos: si fallan, el calendario sigue.
    api
      .get<TaskDayDTO[]>(`/calendar/task-days${qs({ from: fromKey, to: toKey })}`)
      .then((data) => {
        if (!cancelled) setTaskDays(data);
      })
      .catch(() => {
        if (!cancelled) setTaskDays([]);
      });
    api
      .get<CalendarEventDTO[]>(`/calendar/events${qs({ from: fromKey, to: toKey })}`)
      .then((data) => {
        if (!cancelled) setEvents(data);
      })
      .catch(() => {
        if (!cancelled) setFailed(true);
      })
      .finally(() => {
        if (!cancelled) setLoadedRange(`${fromKey}_${toKey}`);
      });
    return () => {
      cancelled = true;
    };
  }, [needsEvents, fromKey, toKey, refreshKey]);

  const refresh = React.useCallback(() => setRefreshKey((k) => k + 1), []);

  const step = (direction: 1 | -1) =>
    setCursor((c) =>
      view === "month" ? addMonths(c, direction) : view === "week" ? addWeeks(c, direction) : addDays(c, direction)
    );

  const openDay = (date: Date) => {
    setCursor(date);
    setView("day");
  };

  // En pantallas angostas el mes solo tiene puntos: tocar un día muestra su agenda debajo.
  const selectMonthDay = (date: Date) => (wide ? openDay(date) : setCursor(date));

  const openCreate = () => {
    setEditing(null);
    setDialogOpen(true);
  };

  const openEdit = (event: EditableEvent) => {
    setEditing(event);
    setDialogOpen(true);
  };

  const dayTitle = sentence(format(cursor, "EEEE d 'de' LLLL", { locale: es }));
  const label =
    view === "month"
      ? sentence(format(cursor, "LLLL yyyy", { locale: es }))
      : view === "week"
        ? `${format(range.from, "d MMM", { locale: es })} – ${format(range.to, "d MMM yyyy", { locale: es })}`
        : `${dayTitle}, ${format(cursor, "yyyy")}`;

  const dayView = (
    <DayView
      dateKey={cursorKey}
      refreshKey={refreshKey}
      onChanged={refresh}
      onEditEvent={openEdit}
      onCreate={openCreate}
    />
  );

  return (
    // El margen inferior en móvil deja sitio al botón flotante.
    <div className="pb-16 md:pb-0">
      <PageHeader
        title="Calendario"
        className="mb-4 flex-row items-center justify-between"
        action={
          <div className="flex items-center gap-2">
            <Button variant="outline" onClick={() => setPickerOpen(true)} aria-label="Buscar evento">
              <Search />
              Buscar
            </Button>
            <Button onClick={openCreate} className="hidden md:inline-flex">
              <Plus />
              Nuevo evento
            </Button>
          </div>
        }
      />

      <div className="mb-4 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <Tabs value={view} onValueChange={setView} className="lg:order-2">
          <TabsList className="flex w-full lg:inline-flex lg:w-auto">
            <TabsTrigger value="month" className="flex-1">Mes</TabsTrigger>
            <TabsTrigger value="week" className="flex-1">Semana</TabsTrigger>
            <TabsTrigger value="day" className="flex-1">Día</TabsTrigger>
          </TabsList>
        </Tabs>

        <div className="flex min-w-0 items-center gap-1">
          <Button variant="ghost" size="icon-sm" onClick={() => step(-1)} aria-label="Anterior">
            <ChevronLeft />
          </Button>
          <h2 className="min-w-0 flex-1 text-balance text-center text-sm font-medium text-text sm:text-base lg:min-w-[13rem] lg:flex-none" aria-live="polite">
            {label}
          </h2>
          <Button variant="ghost" size="icon-sm" onClick={() => step(1)} aria-label="Siguiente">
            <ChevronRight />
          </Button>
          <Button variant="outline" size="sm" onClick={() => setCursor(new Date())}>
            Hoy
          </Button>
        </div>
      </div>

      {needsEvents && failed && !loading ? (
        <ErrorState compact title="No se pudieron cargar los eventos: el calendario puede estar incompleto." onRetry={refresh} />
      ) : null}

      {loading ? (
        <div className="space-y-2">
          <Skeleton className="h-10 w-full" />
          <Skeleton className="h-64 w-full" />
        </div>
      ) : view === "month" ? (
        <div className="space-y-4">
          <MonthView
            cursor={cursor}
            events={events}
            tasks={taskDays}
            selectedKey={wide === false ? cursorKey : undefined}
            onSelectDay={selectMonthDay}
          />
          {wide === false ? (
            <section aria-labelledby="calendar-agenda" className="space-y-2">
              <h3 id="calendar-agenda" className="text-sm font-medium text-text">
                {dayTitle}
              </h3>
              {dayView}
            </section>
          ) : null}
        </div>
      ) : view === "week" ? (
        <WeekView
          cursor={cursor}
          events={events}
          tasks={taskDays}
          failed={failed}
          onSelectDay={openDay}
          onSelectEvent={(event) => openEdit(toEditable(event))}
        />
      ) : (
        dayView
      )}

      <Button
        onClick={openCreate}
        size="lg"
        className="fixed bottom-[calc(5rem+env(safe-area-inset-bottom))] right-4 z-30 rounded-full px-5 md:hidden"
      >
        <Plus />
        Nuevo evento
      </Button>

      <EventPickerDialog
        open={pickerOpen}
        onOpenChange={setPickerOpen}
        onPick={(event) => {
          setPickerOpen(false);
          openEdit(event);
        }}
      />

      <EventFormDialog
        open={dialogOpen}
        onOpenChange={setDialogOpen}
        event={editing}
        defaultDate={cursorKey}
        onSaved={refresh}
      />
    </div>
  );
}

export default CalendarClient;
