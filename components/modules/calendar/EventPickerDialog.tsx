"use client";

import * as React from "react";
import { format } from "date-fns";
import { es } from "date-fns/locale";

import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { ErrorState } from "@/components/ui/error-state";
import { Skeleton } from "@/components/ui/skeleton";
import { api } from "@/lib/api";
import { cn, toDateKey } from "@/lib/utils";

import { categoryMeta, FREQUENCY_LABEL } from "./constants";
import { dateKeyOf, timeOf, toEditable, type CalendarEventDTO, type EditableEvent } from "./types";

/** "YYYY-MM-DD" → Date local (sin desplazar el día por la zona horaria). */
function localDate(key: string): Date {
  const [y, m, d] = key.split("-").map(Number);
  return new Date(y, m - 1, d);
}

interface EventPickerDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onPick: (event: EditableEvent) => void;
}

/**
 * Una fila por evento; las series recurrentes se agrupan en una sola fila
 * (la próxima ocurrencia, o la última si ya pasaron todas).
 */
function groupEvents(events: CalendarEventDTO[], todayKey: string): CalendarEventDTO[] {
  const out: CalendarEventDTO[] = [];
  const series = new Map<number, CalendarEventDTO>();
  for (const event of events) {
    if (event.recurrenceId == null) {
      out.push(event);
      continue;
    }
    const current = series.get(event.recurrenceId);
    const key = dateKeyOf(event.date);
    if (!current) {
      series.set(event.recurrenceId, event);
      continue;
    }
    const currentKey = dateKeyOf(current.date);
    const better =
      currentKey < todayKey
        ? key > currentKey // la actual ya pasó: preferir una posterior
        : key >= todayKey && key < currentKey; // preferir la próxima más cercana
    if (better) series.set(event.recurrenceId, event);
  }
  return [...out, ...series.values()].sort((a, b) =>
    dateKeyOf(a.date).localeCompare(dateKeyOf(b.date))
  );
}

/** Sin mayúsculas ni tildes: "medico" encuentra "Médico". */
function normalize(text: string): string {
  return text.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();
}

export function EventPickerDialog({ open, onOpenChange, onPick }: EventPickerDialogProps) {
  const [events, setEvents] = React.useState<CalendarEventDTO[]>([]);
  const [loading, setLoading] = React.useState(false);
  const [failed, setFailed] = React.useState(false);
  const [retryKey, setRetryKey] = React.useState(0);
  const [query, setQuery] = React.useState("");

  React.useEffect(() => {
    if (open) setQuery("");
  }, [open]);

  React.useEffect(() => {
    if (!open) return;
    let cancelled = false;
    setLoading(true);
    setFailed(false);
    api
      .get<CalendarEventDTO[]>("/calendar/events")
      .then((data) => {
        if (!cancelled) setEvents(data);
      })
      .catch(() => {
        if (!cancelled) setFailed(true);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [open, retryKey]);

  const todayKey = toDateKey(new Date());

  /** Próximos primero; los pasados, del más reciente al más antiguo. */
  const { rows, groups } = React.useMemo(() => {
    const q = normalize(query);
    const rows = groupEvents(events, todayKey).filter(
      (e) => !q || normalize(`${e.title} ${e.location ?? ""}`).includes(q)
    );
    const groups = [
      { title: "Próximos", items: rows.filter((e) => dateKeyOf(e.date) >= todayKey) },
      { title: "Pasados", items: rows.filter((e) => dateKeyOf(e.date) < todayKey).reverse() },
    ].filter((g) => g.items.length > 0);
    return { rows, groups };
  }, [events, query, todayKey]);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Buscar evento</DialogTitle>
          <DialogDescription>Elige uno para editarlo.</DialogDescription>
        </DialogHeader>
        <div className="shrink-0 space-y-1 px-5 pt-4">
          <Input
            type="search"
            placeholder="Título o lugar"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            aria-label="Buscar por título o lugar"
          />
          <p className="text-xs text-text-3" aria-live="polite">
            {!loading && !failed && query.trim()
              ? `${rows.length} ${rows.length === 1 ? "resultado" : "resultados"}`
              : ""}
          </p>
        </div>
        <DialogBody className="min-h-[12rem] space-y-3 pt-2">
          {loading ? (
            <div className="space-y-2" aria-label="Cargando eventos">
              <Skeleton className="h-11 w-full" />
              <Skeleton className="h-11 w-full" />
              <Skeleton className="h-11 w-full" />
            </div>
          ) : failed ? (
            <ErrorState title="No se pudieron cargar los eventos" onRetry={() => setRetryKey((k) => k + 1)} />
          ) : rows.length === 0 ? (
            query.trim() ? (
              <div className="space-y-2 py-6 text-center">
                <p className="break-words text-sm text-text-2">Nada coincide con «{query.trim()}».</p>
                <Button variant="outline" size="sm" onClick={() => setQuery("")}>
                  Ver todos
                </Button>
              </div>
            ) : (
              <p className="py-6 text-center text-sm text-text-3">Todavía no tienes eventos.</p>
            )
          ) : (
            groups.map((group) => (
              <section key={group.title}>
                <h3 className="px-2 pb-1 text-xs font-medium text-text-3">{group.title}</h3>
                <ul>
                  {group.items.map((event) => (
                    <li key={event.id}>
                      <button
                        type="button"
                        onClick={() => onPick(toEditable(event))}
                        className="flex min-h-11 w-full items-center gap-3 rounded-md px-2 py-2 text-left transition-colors hover:bg-surface-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/60"
                      >
                        <span
                          className={cn("h-2 w-2 shrink-0 rounded-full", categoryMeta(event.category).dot)}
                          aria-hidden
                        />
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-sm text-text">{event.title}</span>
                          <span className="block truncate text-xs text-text-3">
                            {format(localDate(dateKeyOf(event.date)), "d MMM yyyy", { locale: es })}
                            {` · ${timeOf(event.time)} · ${categoryMeta(event.category).label}`}
                            {event.recurrence
                              ? ` · ${FREQUENCY_LABEL[event.recurrence.frequency]}${
                                  event.recurrence.intervalN > 1 ? ` (cada ${event.recurrence.intervalN})` : ""
                                }`
                              : ""}
                          </span>
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              </section>
            ))
          )}
        </DialogBody>
      </DialogContent>
    </Dialog>
  );
}

export default EventPickerDialog;
