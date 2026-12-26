"use client";

import * as React from "react";
import {
  DndContext,
  DragOverlay,
  KeyboardSensor,
  MouseSensor,
  TouchSensor,
  closestCorners,
  pointerWithin,
  useDraggable,
  useDroppable,
  useSensor,
  useSensors,
  type CollisionDetection,
  type DragEndEvent,
  type DragStartEvent,
} from "@dnd-kit/core";
import { ExternalLink, GripVertical } from "lucide-react";
import { cn, toDateKey } from "@/lib/utils";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui";
import {
  APPLICATION_STATUSES,
  APPLICATION_STATUS_LABEL,
  COLUMN_DROP_STATUS,
  KANBAN_COLUMNS,
  KANBAN_COLUMN_COLOR,
  KANBAN_COLUMN_EMPTY,
  KANBAN_COLUMN_LABEL,
  statusColumn,
  type ApplicationStatus,
  type KanbanColumn,
} from "./constants";
import type { JobApplication } from "./types";
import { CardMenu } from "./shared";

/** "2026-11-16" → "16 nov 2026" sin pasar por zonas horarias. */
function formatDay(key: string) {
  const [y, m, d] = key.split("-").map(Number);
  return new Date(y, m - 1, d).toLocaleDateString("es-CO", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

/** Cuánto hace que se envió: sirve para saber a cuáles hacer seguimiento. */
function age(key: string) {
  const days = Math.round((Date.parse(toDateKey()) - Date.parse(key)) / 86_400_000);
  if (days < 0) return null;
  if (days === 0) return "hoy";
  return days === 1 ? "ayer" : `hace ${days} días`;
}

interface CardCallbacks {
  onSetStatus: (app: JobApplication, status: ApplicationStatus) => void;
  onEdit: (app: JobApplication) => void;
  onDelete: (app: JobApplication) => void;
}

function Card({
  app,
  handleProps,
  overlay = false,
  ghost = false,
  onSetStatus,
  onEdit,
  onDelete,
}: CardCallbacks & {
  app: JobApplication;
  handleProps?: Record<string, unknown>;
  overlay?: boolean;
  ghost?: boolean;
}) {
  const since = statusColumn(app.status) === "en_curso" ? age(app.appliedAt) : null;
  return (
    <div
      className={cn(
        "min-w-0 rounded-md border border-border bg-surface-2 p-3",
        overlay && "shadow-lg",
        ghost && "opacity-40"
      )}
    >
      <div className="flex items-start gap-2">
        <button
          type="button"
          aria-label={`Arrastrar ${app.company}`}
          className="tap-target mt-0.5 shrink-0 cursor-grab touch-none text-text-3 hover:text-text active:cursor-grabbing"
          {...(handleProps as React.HTMLAttributes<HTMLButtonElement>)}
        >
          <GripVertical className="h-4 w-4" />
        </button>
        {/* Tocar el nombre abre el detalle completo (notas sin recortar). */}
        <button type="button" onClick={() => onEdit(app)} className="min-w-0 flex-1 text-left">
          <span className="block break-words text-sm font-medium leading-tight text-text">
            {app.company}
          </span>
          <span className="mt-0.5 block break-words text-xs text-text-2">{app.position}</span>
        </button>
        <CardMenu
          name={app.company}
          link={app.url ? { href: app.url, label: "Ver oferta" } : undefined}
          onEdit={() => onEdit(app)}
          onDelete={() => onDelete(app)}
        />
      </div>

      <p className="mt-2 break-words text-xs text-text-2">
        {formatDay(app.appliedAt)}
        {since ? ` · ${since}` : ""}
        {app.source ? ` · ${app.source}` : ""}
        {app.salary ? ` · ${app.salary}` : ""}
      </p>

      {app.notes ? (
        <p className="mt-1.5 line-clamp-2 whitespace-pre-wrap break-words text-xs text-text-3">
          {app.notes}
        </p>
      ) : null}

      <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2">
        <Select value={app.status} onValueChange={(v) => onSetStatus(app, v as ApplicationStatus)}>
          <SelectTrigger className="h-8 w-auto gap-1.5 text-xs" aria-label={`Estado de ${app.company}`}>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {APPLICATION_STATUSES.map((s) => (
              <SelectItem key={s} value={s}>
                {APPLICATION_STATUS_LABEL[s]}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        {app.url ? (
          <a
            href={app.url}
            target="_blank"
            rel="noopener noreferrer"
            aria-label={`Ver oferta de ${app.company}`}
            className="inline-flex min-h-8 items-center gap-1.5 text-xs text-accent hover:underline"
          >
            <ExternalLink className="h-3.5 w-3.5" />
            Ver oferta
          </a>
        ) : null}
      </div>
    </div>
  );
}

function DraggableCard(props: CardCallbacks & { app: JobApplication }) {
  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({
    id: String(props.app.id),
  });
  return (
    <div ref={setNodeRef}>
      <Card {...props} ghost={isDragging} handleProps={{ ...attributes, ...listeners }} />
    </div>
  );
}

function Column({
  column,
  apps,
  dragging,
  selected,
  searching,
  ...callbacks
}: CardCallbacks & {
  column: KanbanColumn;
  apps: JobApplication[];
  dragging: boolean;
  /** En celular solo se ve la columna elegida. */
  selected: boolean;
  searching: boolean;
}) {
  const { setNodeRef, isOver } = useDroppable({ id: column });
  const color = KANBAN_COLUMN_COLOR[column];

  return (
    <section
      ref={setNodeRef}
      aria-label={KANBAN_COLUMN_LABEL[column]}
      className={cn(
        "min-w-0 flex-col transition-colors lg:flex lg:min-h-[16rem] lg:rounded-lg lg:border lg:border-border lg:bg-surface lg:p-3",
        selected ? "flex" : "hidden"
      )}
      style={isOver ? { backgroundColor: `color-mix(in srgb, ${color} 7%, transparent)` } : undefined}
    >
      <header className="mb-3 hidden items-center gap-2 lg:flex">
        <span aria-hidden className="h-2 w-2 rounded-full" style={{ backgroundColor: color }} />
        <h3 className="flex-1 text-base leading-none tracking-tight text-text">
          {KANBAN_COLUMN_LABEL[column]}
        </h3>
        <span className="font-mono text-xs tabular-nums text-text-3">{apps.length}</span>
      </header>

      <div
        className="flex flex-1 flex-col gap-2 rounded-md transition-colors lg:border lg:border-dashed lg:p-2"
        style={{
          borderColor: `color-mix(in srgb, ${color} ${isOver ? 85 : dragging ? 45 : 22}%, transparent)`,
        }}
      >
        {apps.length === 0 ? (
          <p className="flex flex-1 items-center justify-center px-3 py-8 text-center text-xs text-text-3">
            {isOver ? "Soltar aquí" : searching ? "Sin coincidencias aquí" : KANBAN_COLUMN_EMPTY[column]}
          </p>
        ) : (
          apps.map((app) => <DraggableCard key={app.id} app={app} {...callbacks} />)
        )}
      </div>
    </section>
  );
}

/** Pestaña de columna en celular; también recibe tarjetas arrastradas. */
function ColumnSwitch({
  column,
  count,
  selected,
  onSelect,
}: {
  column: KanbanColumn;
  count: number;
  selected: boolean;
  onSelect: () => void;
}) {
  const { setNodeRef, isOver } = useDroppable({ id: `${SWITCH_PREFIX}${column}` });
  const color = KANBAN_COLUMN_COLOR[column];

  return (
    <button
      ref={setNodeRef}
      type="button"
      aria-pressed={selected}
      onClick={onSelect}
      className={cn(
        "flex min-h-11 min-w-0 flex-col items-center justify-center rounded-md border px-1 py-1.5 text-xs transition-colors",
        selected ? "bg-surface-2 text-text" : "border-border bg-surface text-text-2"
      )}
      style={selected || isOver ? { borderColor: color } : undefined}
    >
      <span className="flex items-center gap-1.5">
        <span aria-hidden className="h-2 w-2 shrink-0 rounded-full" style={{ backgroundColor: color }} />
        {KANBAN_COLUMN_LABEL[column]}
      </span>
      <span className="font-mono tabular-nums text-text-3">{count}</span>
    </button>
  );
}

const SWITCH_PREFIX = "switch:";

/** Lo oculto (columnas en celular, pestañas en PC) mide 0 y no debe recibir tarjetas. */
const detectCollision: CollisionDetection = (args) => {
  const droppableContainers = args.droppableContainers.filter(
    (c) => (args.droppableRects.get(c.id)?.width ?? 0) > 0
  );
  const detect = args.pointerCoordinates ? pointerWithin : closestCorners;
  return detect({ ...args, droppableContainers });
};

function isColumn(value: unknown): value is KanbanColumn {
  return typeof value === "string" && (KANBAN_COLUMNS as readonly string[]).includes(value);
}

export function ApplicationsKanban({
  apps,
  onSetStatus,
  onEdit,
  onDelete,
  column: selectedColumn,
  onColumnChange,
  searching,
}: CardCallbacks & {
  apps: JobApplication[];
  column: KanbanColumn;
  onColumnChange: (column: KanbanColumn) => void;
  searching: boolean;
}) {
  const [activeId, setActiveId] = React.useState<number | null>(null);

  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 6 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 200, tolerance: 8 } }),
    useSensor(KeyboardSensor)
  );

  const grouped = React.useMemo(() => {
    const out: Record<KanbanColumn, JobApplication[]> = {
      en_curso: [],
      pasaste: [],
      no_pasaste: [],
    };
    for (const app of apps) out[statusColumn(app.status)].push(app);
    return out;
  }, [apps]);

  const active = activeId === null ? null : (apps.find((a) => a.id === activeId) ?? null);

  function handleDragStart(event: DragStartEvent) {
    setActiveId(Number(event.active.id));
  }

  function handleDragEnd(event: DragEndEvent) {
    setActiveId(null);
    const overId = event.over ? String(event.over.id).replace(SWITCH_PREFIX, "") : null;
    if (!isColumn(overId)) return;
    const app = apps.find((a) => a.id === Number(event.active.id));
    // Soltar en su misma columna no cambia nada (conserva el estado detallado).
    if (!app || statusColumn(app.status) === overId) return;
    onSetStatus(app, COLUMN_DROP_STATUS[overId]);
  }

  return (
    <DndContext
      sensors={sensors}
      collisionDetection={detectCollision}
      onDragStart={handleDragStart}
      onDragEnd={handleDragEnd}
      onDragCancel={() => setActiveId(null)}
    >
      <div className="mb-3 grid grid-cols-3 gap-2 lg:hidden">
        {KANBAN_COLUMNS.map((column) => (
          <ColumnSwitch
            key={column}
            column={column}
            count={grouped[column].length}
            selected={column === selectedColumn}
            onSelect={() => onColumnChange(column)}
          />
        ))}
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        {KANBAN_COLUMNS.map((column) => (
          <Column
            key={column}
            column={column}
            apps={grouped[column]}
            dragging={active !== null}
            selected={column === selectedColumn}
            searching={searching}
            onSetStatus={onSetStatus}
            onEdit={onEdit}
            onDelete={onDelete}
          />
        ))}
      </div>

      <DragOverlay dropAnimation={null}>
        {active ? (
          <Card
            app={active}
            overlay
            onSetStatus={onSetStatus}
            onEdit={onEdit}
            onDelete={onDelete}
          />
        ) : null}
      </DragOverlay>
    </DndContext>
  );
}
