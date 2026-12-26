"use client";

import * as React from "react";
import {
  Bell,
  CalendarDays,
  ExternalLink,
  MapPin,
  MoreHorizontal,
  Pencil,
  Repeat,
  Trash2,
} from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { EmptyState } from "@/components/ui/empty-state";
import { Skeleton } from "@/components/ui/skeleton";
import { toast } from "@/components/ui/use-toast";
import { api, qs } from "@/lib/api";
import { cn } from "@/lib/utils";

import { categoryMeta, reminderText } from "./constants";
import { toEditable, type DayItem, type DayResponse, type EditableEvent } from "./types";
import { confirmAction } from "@/components/ui/confirm";
import { ErrorState } from "@/components/ui/error-state";

/** "Pendiente" es lo normal: solo se marca lo que se sale de eso. */
const TASK_STATUS_LABEL: Record<string, string> = {
  in_progress: "En progreso",
  done: "Hecha",
};

interface DayViewProps {
  dateKey: string;
  refreshKey: number;
  onChanged: () => void;
  onEditEvent: (event: EditableEvent) => void;
  onCreate: () => void;
}

export function DayView({ dateKey, refreshKey, onChanged, onEditEvent, onCreate }: DayViewProps) {
  const [items, setItems] = React.useState<DayItem[]>([]);
  const [loadedKey, setLoadedKey] = React.useState<string | null>(null);
  const [failed, setFailed] = React.useState(false);
  const [deletingId, setDeletingId] = React.useState<number | null>(null);
  const [localKey, setLocalKey] = React.useState(0);
  // Esqueleto solo al cambiar de día: al refrescar, la lista sigue a la vista.
  const loading = loadedKey !== dateKey;

  React.useEffect(() => {
    let cancelled = false;
    setFailed(false);
    api
      .get<DayResponse>(`/calendar/day/${dateKey}`)
      .then((data) => {
        if (!cancelled) setItems(data.items);
      })
      .catch(() => {
        if (cancelled) return;
        setItems([]);
        setFailed(true);
      })
      .finally(() => {
        if (!cancelled) setLoadedKey(dateKey);
      });
    return () => {
      cancelled = true;
    };
  }, [dateKey, refreshKey, localKey]);

  async function handleDelete(id: number, mode?: "this" | "future" | "all") {
    if (!(await confirmAction({ title: mode === "all" ? "¿Eliminar toda la serie?" : mode === "future" ? "¿Eliminar este y los siguientes?" : "¿Eliminar este evento?", description: "No se puede deshacer.", confirmLabel: "Eliminar" }))) return;
    setDeletingId(id);
    try {
      await api.delete(`/calendar/events/${id}${qs({ deleteRecurrence: mode })}`);
      toast({ title: "Evento eliminado" });
      setLocalKey((k) => k + 1);
      onChanged();
    } catch (error) {
      toast({
        variant: "destructive",
        title: "No se pudo eliminar",
        description: error instanceof Error ? error.message : undefined,
      });
    } finally {
      setDeletingId(null);
    }
  }

  if (loading) {
    return (
      <div className="space-y-2">
        <Skeleton className="h-16 w-full" />
        <Skeleton className="h-16 w-full" />
      </div>
    );
  }

  if (failed) {
    return <ErrorState title="No se pudo cargar el día" onRetry={() => { setLoadedKey(null); setLocalKey((k) => k + 1); }} />;
  }

  if (items.length === 0) {
    return (
      <div className="rounded-lg border border-border bg-surface">
        <EmptyState
          className="py-8"
          icon={CalendarDays}
          title="Nada agendado este día"
          description="Aquí aparecen tus eventos y las tareas con esta fecha."
          action={
            <Button variant="outline" size="sm" onClick={onCreate}>
              Nuevo evento
            </Button>
          }
        />
      </div>
    );
  }

  return (
    <ul className="space-y-2">
      {items.map((item) => {
        if (item.kind === "task") {
          const status = TASK_STATUS_LABEL[item.status];
          return (
            <li
              key={`task-${item.id}`}
              className="flex items-start gap-3 rounded-lg border border-dashed border-border bg-surface p-3 sm:p-4"
            >
              <span className="w-12 shrink-0 font-mono text-sm tabular-nums text-text-2">
                {item.time ?? "—"}
              </span>
              <div className="min-w-0 flex-1">
                <p
                  className={cn(
                    "break-words text-sm font-medium text-text",
                    item.status === "done" && "text-text-3 line-through"
                  )}
                >
                  {item.title}
                </p>
                <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-text-2">
                  <span>Tarea</span>
                  {status ? <span>· {status}</span> : null}
                  {item.urgent && item.status !== "done" ? <Badge variant="danger">Urgente</Badge> : null}
                </div>
                {item.description ? (
                  <p className="mt-1 line-clamp-2 break-words text-xs text-text-3">{item.description}</p>
                ) : null}
              </div>
            </li>
          );
        }

        const meta = categoryMeta(item.category);
        const recurring = item.recurrenceId !== null;
        const edit = () =>
          onEditEvent(
            toEditable({
              id: item.id,
              title: item.title,
              date: dateKey,
              time: item.time,
              category: item.category,
              location: item.location,
              meetingLink: item.meetingLink,
              notes: item.notes,
              recurrenceId: item.recurrenceId,
              reminders: item.reminders,
            })
          );

        return (
          <li
            key={`event-${item.id}`}
            className="flex items-start gap-3 rounded-lg border border-border bg-surface p-3 sm:p-4"
          >
            <span className="w-12 shrink-0 font-mono text-sm font-medium tabular-nums text-text">{item.time}</span>

            <div className="min-w-0 flex-1">
              <button
                type="button"
                onClick={edit}
                className="block w-full break-words rounded-sm text-left text-sm font-medium text-text hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/60"
              >
                {item.title}
              </button>

              <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-text-2">
                <span className="inline-flex items-center gap-1.5">
                  <span className={cn("h-2 w-2 shrink-0 rounded-full", meta.dot)} aria-hidden />
                  {meta.label}
                </span>
                {item.location ? (
                  <span className="inline-flex min-w-0 max-w-full items-center gap-1">
                    <MapPin className="h-3 w-3 shrink-0" aria-hidden />
                    <span className="min-w-0 [overflow-wrap:anywhere]">{item.location}</span>
                  </span>
                ) : null}
                {recurring ? (
                  <span className="inline-flex items-center gap-1">
                    <Repeat className="h-3 w-3" aria-hidden />
                    Se repite
                  </span>
                ) : null}
              </div>

              {item.reminders.length > 0 ? (
                <p className="mt-1 flex items-start gap-1.5 text-xs text-text-3">
                  <Bell className="mt-0.5 h-3 w-3 shrink-0" aria-label="Recordatorios" />
                  {item.reminders.map(reminderText).join(" · ")}
                </p>
              ) : null}

              {item.notes ? (
                <p className="mt-1 line-clamp-3 whitespace-pre-line break-words text-xs text-text-3">{item.notes}</p>
              ) : null}

              {item.meetingLink ? (
                <Button asChild variant="outline" size="sm" className="mt-2">
                  <a href={item.meetingLink} target="_blank" rel="noreferrer">
                    <ExternalLink />
                    Unirse a la reunión
                  </a>
                </Button>
              ) : null}
            </div>

            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button
                  variant="ghost"
                  size="icon-sm"
                  aria-label={`Acciones de ${item.title}`}
                  disabled={deletingId === item.id}
                >
                  <MoreHorizontal />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                <DropdownMenuItem onSelect={edit}>
                  <Pencil />
                  Editar
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                {recurring ? (
                  <>
                    <DropdownMenuLabel>Eliminar</DropdownMenuLabel>
                    <DropdownMenuItem onSelect={() => handleDelete(item.id, "this")}>
                      <Trash2 />
                      Solo este evento
                    </DropdownMenuItem>
                    <DropdownMenuItem onSelect={() => handleDelete(item.id, "future")}>
                      <Trash2 />
                      Este y los siguientes
                    </DropdownMenuItem>
                    <DropdownMenuItem onSelect={() => handleDelete(item.id, "all")}>
                      <Trash2 />
                      Toda la serie
                    </DropdownMenuItem>
                  </>
                ) : (
                  <DropdownMenuItem onSelect={() => handleDelete(item.id)}>
                    <Trash2 />
                    Eliminar
                  </DropdownMenuItem>
                )}
              </DropdownMenuContent>
            </DropdownMenu>
          </li>
        );
      })}
    </ul>
  );
}

export default DayView;
