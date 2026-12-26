"use client";

import * as React from "react";
import { useDraggable } from "@dnd-kit/core";
import {
  Clock,
  GripVertical,
  MoreVertical,
  Pencil,
  Repeat,
  Trash2,
} from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";
import {
  QUADRANT_META,
  TASK_STATUSES,
  TASK_STATUS_LABELS,
  labelColorVar,
  type RecurrenceDTO,
  type TaskDTO,
  type TaskStatus,
} from "./constants";
import { STATUS_ICONS } from "./icons";
import { formatDateKeyRelative, isOverdue } from "./format";

/** Siguiente estado del ciclo del botón de la card. */
export function nextStatus(status: TaskStatus): TaskStatus {
  if (status === "pending") return "in_progress";
  if (status === "in_progress") return "done";
  return "pending";
}

/** "Cada semana", "Cada 2 meses"… */
function recurrenceText({ frequency, intervalN }: RecurrenceDTO) {
  const [one, many] = {
    daily: ["día", "días"],
    weekly: ["semana", "semanas"],
    monthly: ["mes", "meses"],
  }[frequency];
  return intervalN === 1 ? `Cada ${one}` : `Cada ${intervalN} ${many}`;
}

/** Destino de "Mover a": la alternativa al arrastre. */
export type MoveTarget = { key: string; label: string; onSelect: () => void };

export type TaskCardProps = {
  task: TaskDTO;
  onOpen?: (task: TaskDTO) => void;
  onAdvanceStatus?: (task: TaskDTO) => void;
  onDelete?: (task: TaskDTO) => void;
  onSetStatus?: (task: TaskDTO, status: TaskStatus) => void;
  moveTargets?: MoveTarget[];
  /** La descripción solo aporta donde hay ancho (la lista). */
  showDescription?: boolean;
  showQuadrant?: boolean;
  /** Etiqueta que ya nombra la columna o el grupo: no se repite. */
  hideLabelId?: number | null;
  /** Muestra el asa de arrastre. */
  showGrip?: boolean;
  /** Hueco que queda mientras la card viaja en el DragOverlay. */
  ghost?: boolean;
  /** Copia flotante que sigue al cursor. */
  overlay?: boolean;
  className?: string;
};

/**
 * Card de tarea. Presentacional: no sabe de dnd-kit — el wrapper draggable le
 * pasa los listeners por `dragHandleProps`.
 */
export const TaskCard = React.forwardRef<
  HTMLDivElement,
  TaskCardProps & {
    /** `attributes` + `listeners` de `useDraggable`, ya combinados. */
    dragHandleProps?: Record<string, unknown>;
    style?: React.CSSProperties;
  }
>(function TaskCard(
  {
    task,
    onOpen,
    onAdvanceStatus,
    onDelete,
    onSetStatus,
    moveTargets,
    showDescription = false,
    showQuadrant = false,
    hideLabelId,
    showGrip = false,
    ghost = false,
    overlay = false,
    className,
    dragHandleProps,
    style,
  },
  ref
) {
  const StatusIcon = STATUS_ICONS[task.status];
  const overdue = task.status !== "done" && isOverdue(task.date);
  const chips = task.labels.filter((label) => label.id !== hideLabelId);
  const hasMenu = !overlay && Boolean(onDelete || onSetStatus || moveTargets?.length);
  const stop = (event: React.SyntheticEvent) => event.stopPropagation();

  // dnd-kit no devuelve ningún `onClick`, así que basta con esparcir sus
  // listeners y poner el nuestro aparte.
  const handleProps = (dragHandleProps ??
    {}) as unknown as React.HTMLAttributes<HTMLDivElement>;

  return (
    <div
      ref={ref}
      style={style}
      {...handleProps}
      onClick={(event) => {
        if (event.defaultPrevented) return;
        onOpen?.(task);
      }}
      className={cn(
        "group relative rounded-md border border-border bg-surface-2 px-3 py-2.5 text-left",
        "transition-colors hover:border-[color-mix(in_srgb,var(--color-accent)_45%,var(--color-border))]",
        onOpen && "cursor-pointer",
        ghost && "opacity-30",
        overlay && "cursor-grabbing border-accent shadow-none",
        task.status === "done" && "opacity-60",
        className
      )}
    >
      <div className="flex items-start gap-2">
        {onAdvanceStatus ? (
          <button
            type="button"
            aria-label={`Estado: ${TASK_STATUS_LABELS[task.status]}. Cambiar`}
            title={`${TASK_STATUS_LABELS[task.status]} — clic para avanzar`}
            onPointerDown={(event) => event.stopPropagation()}
            onKeyDown={(event) => event.stopPropagation()}
            onClick={(event) => {
              event.stopPropagation();
              event.preventDefault();
              onAdvanceStatus(task);
            }}
            className={cn(
              "tap-target mt-0.5 shrink-0 rounded-sm text-text-3 transition-colors hover:text-accent",
              "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/60",
              task.status === "in_progress" && "text-accent",
              task.status === "done" && "text-success"
            )}
          >
            <StatusIcon className="h-4 w-4" strokeWidth={1.75} />
          </button>
        ) : (
          <StatusIcon
            className={cn(
              "mt-0.5 h-4 w-4 shrink-0 text-text-3",
              task.status === "in_progress" && "text-accent",
              task.status === "done" && "text-success"
            )}
            strokeWidth={1.75}
          />
        )}

        <div className="min-w-0 flex-1">
          <p
            className={cn(
              "text-sm leading-snug text-text [overflow-wrap:anywhere]",
              task.status === "done" && "line-through decoration-text-3"
            )}
          >
            {onOpen ? (
              <button
                type="button"
                onKeyDown={stop}
                onClick={(event) => {
                  event.stopPropagation();
                  onOpen(task);
                }}
                className="rounded-sm text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/60"
              >
                {task.title}
              </button>
            ) : (
              task.title
            )}
          </p>

          {showDescription && task.description ? (
            <p className="mt-1 line-clamp-1 text-xs leading-snug text-text-3">
              {task.description}
            </p>
          ) : null}

          {(task.date ||
            chips.length > 0 ||
            task.recurrence ||
            showQuadrant ||
            task.status === "in_progress") && (
            <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1">
              {task.date ? (
                <span
                  className={cn(
                    "inline-flex items-center gap-1 text-[11px] leading-4",
                    overdue ? "font-medium text-red" : "text-text-2"
                  )}
                >
                  <Clock className="h-3 w-3" strokeWidth={1.75} />
                  {overdue ? "Vencida ·" : null} {formatDateKeyRelative(task.date)}
                  {task.time ? <span className="num">{task.time}</span> : null}
                </span>
              ) : null}

              {task.status === "in_progress" ? (
                <span className="text-[11px] leading-4 text-accent">
                  {TASK_STATUS_LABELS.in_progress}
                </span>
              ) : null}

              {showQuadrant ? (
                <span className="inline-flex items-center gap-1 text-[11px] leading-4 text-text-2">
                  <span
                    aria-hidden
                    className="h-1.5 w-1.5 shrink-0 rounded-full"
                    style={{ backgroundColor: QUADRANT_META[task.quadrant].cssVar }}
                  />
                  {QUADRANT_META[task.quadrant].title}
                </span>
              ) : null}

              {task.recurrence ? (
                <span className="inline-flex items-center gap-1 text-[11px] leading-4 text-text-2">
                  <Repeat className="h-3 w-3" strokeWidth={1.75} />
                  {recurrenceText(task.recurrence)}
                </span>
              ) : null}

              {chips.map((label) => (
                <span
                  key={label.id}
                  className="inline-flex max-w-[10rem] items-center gap-1 rounded-sm border border-border px-1.5 py-px text-[11px] leading-4 text-text-2"
                >
                  <span
                    aria-hidden
                    className="h-1.5 w-1.5 shrink-0 rounded-full"
                    style={{ backgroundColor: labelColorVar(label.color) }}
                  />
                  <span className="truncate">{label.name}</span>
                </span>
              ))}
            </div>
          )}
        </div>

        <div className="flex shrink-0 items-center gap-0.5">
          {showGrip ? (
            <GripVertical
              aria-hidden
              className="hover-reveal hidden h-4 w-4 text-text-3 transition-opacity md:block"
              strokeWidth={1.75}
            />
          ) : null}

          {hasMenu ? (
            <DropdownMenu modal={false}>
              <DropdownMenuTrigger asChild>
                <button
                  type="button"
                  aria-label={`Acciones de «${task.title}»`}
                  onMouseDown={stop}
                  onTouchStart={stop}
                  onKeyDown={stop}
                  onClick={stop}
                  className="tap-target rounded-sm p-1 text-text-3 transition-colors hover:text-text focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/60"
                >
                  <MoreVertical className="h-4 w-4" strokeWidth={1.75} />
                </button>
              </DropdownMenuTrigger>
              {/* El menú vive en un portal, pero sus eventos suben por React hasta la card. */}
              <DropdownMenuContent
                align="end"
                collisionPadding={8}
                className="max-h-[var(--radix-dropdown-menu-content-available-height)] max-w-[16rem] overflow-y-auto"
                onClick={stop}
                onMouseDown={stop}
                onTouchStart={stop}
                onPointerDown={stop}
                onKeyDown={stop}
              >
                {onOpen ? (
                  <DropdownMenuItem onSelect={() => onOpen(task)}>
                    <Pencil />
                    Editar
                  </DropdownMenuItem>
                ) : null}
                {onSetStatus
                  ? TASK_STATUSES.filter((value) => value !== task.status).map((value) => {
                      const Icon = STATUS_ICONS[value];
                      return (
                        <DropdownMenuItem key={value} onSelect={() => onSetStatus(task, value)}>
                          <Icon />
                          {STATUS_ACTIONS[value]}
                        </DropdownMenuItem>
                      );
                    })
                  : null}
                {moveTargets?.length ? (
                  <>
                    <DropdownMenuSeparator />
                    <DropdownMenuLabel>Mover a</DropdownMenuLabel>
                    {moveTargets.map((target) => (
                      <DropdownMenuItem key={target.key} onSelect={target.onSelect}>
                        <span className="truncate">{target.label}</span>
                      </DropdownMenuItem>
                    ))}
                  </>
                ) : null}
                {onDelete ? (
                  <>
                    <DropdownMenuSeparator />
                    <DropdownMenuItem className="text-red" onSelect={() => onDelete(task)}>
                      <Trash2 />
                      Eliminar tarea
                    </DropdownMenuItem>
                  </>
                ) : null}
              </DropdownMenuContent>
            </DropdownMenu>
          ) : null}
        </div>
      </div>
    </div>
  );
});

const STATUS_ACTIONS: Record<TaskStatus, string> = {
  pending: "Marcar como pendiente",
  in_progress: "Marcar en progreso",
  done: "Marcar como hecha",
};

/**
 * Card arrastrable de la matriz. El `id` del draggable es el id de la tarea en
 * texto; su `data` lleva el cuadrante actual para poder ignorar los drops que
 * no cambian nada.
 */
export function DraggableTaskCard(props: TaskCardProps) {
  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({
    id: String(props.task.id),
    data: { quadrant: props.task.quadrant },
  });

  return (
    <TaskCard
      {...props}
      ref={setNodeRef}
      ghost={isDragging}
      showGrip
      dragHandleProps={{ ...attributes, ...listeners }}
    />
  );
}
