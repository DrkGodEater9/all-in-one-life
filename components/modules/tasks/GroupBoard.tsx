"use client";

import * as React from "react";
import {
  DndContext,
  DragOverlay,
  KeyboardSensor,
  MouseSensor,
  TouchSensor,
  closestCorners,
  useDroppable,
  useSensor,
  useSensors,
  type DragEndEvent,
  type DragStartEvent,
} from "@dnd-kit/core";
import { Plus } from "lucide-react";
import { cn } from "@/lib/utils";
import { Skeleton } from "@/components/ui/skeleton";
import {
  LABEL_COLORS,
  labelColorVar,
  type LabelColor,
  type TaskDTO,
  type TaskLabelDTO,
  type TaskStatus,
} from "./constants";
import { byDue } from "./format";
import { Button } from "@/components/ui/button";
import { DraggableTaskCard, TaskCard } from "./TaskCard";

/** Id de la columna "Sin etiqueta" (las demás usan `label-<id>`). */
const NO_GROUP = "none";

type GroupBoardProps = {
  tasks: TaskDTO[];
  labels: TaskLabelDTO[];
  loading?: boolean;
  /** Mueve la tarea a una columna (`null` = sin etiqueta). */
  onMoveToGroup: (task: TaskDTO, labelId: number | null) => void;
  onCreateGroup: (name: string, color: LabelColor) => Promise<unknown>;
  /** Alta rápida de una tarea dentro de un grupo. */
  onQuickAdd: (title: string, labelId: number | null) => Promise<boolean>;
  onOpen: (task: TaskDTO) => void;
  onAdvanceStatus: (task: TaskDTO) => void;
  onSetStatus: (task: TaskDTO, status: TaskStatus) => void;
  onDelete: (task: TaskDTO) => void;
};

type Group = {
  id: string;
  labelId: number | null;
  name: string;
  color: string;
  tasks: TaskDTO[];
};

function columnIdOf(task: TaskDTO) {
  return task.labels.length ? `label-${task.labels[0].id}` : NO_GROUP;
}

export function GroupBoard({
  tasks,
  labels,
  loading = false,
  onMoveToGroup,
  onCreateGroup,
  onQuickAdd,
  onOpen,
  onAdvanceStatus,
  onSetStatus,
  onDelete,
}: GroupBoardProps) {
  const [activeId, setActiveId] = React.useState<number | null>(null);
  // En celular se ve una columna a la vez.
  const [selected, setSelected] = React.useState<string | null>(null);

  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 6 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 200, tolerance: 8 } }),
    useSensor(KeyboardSensor)
  );

  // Cada tarea vive en la columna de su primera etiqueta; las demás
  // etiquetas siguen visibles como chips en la card.
  const groups = React.useMemo<Group[]>(() => {
    const byColumn = new Map<string, TaskDTO[]>();
    for (const task of [...tasks].sort(byDue)) {
      const key = columnIdOf(task);
      const list = byColumn.get(key);
      if (list) list.push(task);
      else byColumn.set(key, [task]);
    }
    return [
      {
        id: NO_GROUP,
        labelId: null,
        name: "Sin etiqueta",
        color: "var(--color-text-3)",
        tasks: byColumn.get(NO_GROUP) ?? [],
      },
      ...labels.map((label) => ({
        id: `label-${label.id}`,
        labelId: label.id,
        name: label.name,
        color: labelColorVar(label.color),
        tasks: byColumn.get(`label-${label.id}`) ?? [],
      })),
    ];
  }, [tasks, labels]);

  const activeTask = React.useMemo(
    () => (activeId === null ? null : tasks.find((t) => t.id === activeId) ?? null),
    [activeId, tasks]
  );

  const current =
    groups.find((g) => g.id === selected) ??
    groups.find((g) => g.tasks.length > 0) ??
    groups[0];

  function handleDragStart(event: DragStartEvent) {
    setActiveId(Number(event.active.id));
  }

  function handleDragEnd(event: DragEndEvent) {
    setActiveId(null);
    const overId = event.over?.id;
    if (typeof overId !== "string") return;
    const target = groups.find((g) => g.id === overId);
    const task = tasks.find((t) => t.id === Number(event.active.id));
    if (!target || !task || columnIdOf(task) === target.id) return;
    onMoveToGroup(task, target.labelId);
  }

  if (loading) {
    return (
      <div className="flex gap-4 overflow-x-auto pb-2">
        {[0, 1, 2].map((i) => (
          <div
            key={i}
            className="w-72 shrink-0 space-y-3 rounded-lg border border-border bg-surface p-4"
          >
            <Skeleton className="h-4 w-28" />
            <Skeleton className="h-16 w-full" />
            <Skeleton className="h-16 w-full" />
          </div>
        ))}
      </div>
    );
  }

  return (
    <DndContext
      sensors={sensors}
      collisionDetection={closestCorners}
      onDragStart={handleDragStart}
      onDragEnd={handleDragEnd}
      onDragCancel={() => setActiveId(null)}
    >
      <div className="mb-3 flex flex-wrap gap-1.5 md:hidden" role="group" aria-label="Columna visible">
        {groups.map((group) => (
          <button
            key={group.id}
            type="button"
            aria-pressed={group.id === current.id}
            onClick={() => setSelected(group.id)}
            className={cn(
              "inline-flex min-h-10 max-w-full items-center gap-1.5 rounded-md border px-3 text-xs",
              "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/60",
              group.id === current.id
                ? "border-accent bg-accent-soft text-text"
                : "border-border bg-surface text-text-2"
            )}
          >
            <span
              aria-hidden
              className="h-1.5 w-1.5 shrink-0 rounded-full"
              style={{ backgroundColor: group.color }}
            />
            <span className="truncate">{group.name}</span>
            <span className="num text-text-3">{group.tasks.length}</span>
          </button>
        ))}
      </div>

      <div className="flex flex-col gap-3 md:flex-row md:items-start md:gap-4 md:overflow-x-auto md:pb-3">
        {groups.map((group) => (
          <Column
            key={group.id}
            group={group}
            groups={groups}
            visibleOnPhone={group.id === current.id}
            dragging={activeTask !== null}
            onMoveToGroup={onMoveToGroup}
            onSetStatus={onSetStatus}
            onQuickAdd={onQuickAdd}
            onOpen={onOpen}
            onAdvanceStatus={onAdvanceStatus}
            onDelete={onDelete}
          />
        ))}
        <NewGroup
          onCreate={(name) =>
            onCreateGroup(name, LABEL_COLORS[labels.length % LABEL_COLORS.length])
          }
        />
      </div>

      <DragOverlay dropAnimation={null}>
        {activeTask ? <TaskCard task={activeTask} overlay className="w-64" /> : null}
      </DragOverlay>
    </DndContext>
  );
}

type ColumnProps = {
  group: Group;
  groups: Group[];
  visibleOnPhone: boolean;
  dragging: boolean;
  onMoveToGroup: GroupBoardProps["onMoveToGroup"];
  onSetStatus: GroupBoardProps["onSetStatus"];
  onQuickAdd: (title: string, labelId: number | null) => Promise<boolean>;
  onOpen: (task: TaskDTO) => void;
  onAdvanceStatus: (task: TaskDTO) => void;
  onDelete: (task: TaskDTO) => void;
};

function Column({
  group,
  groups,
  visibleOnPhone,
  dragging,
  onMoveToGroup,
  onSetStatus,
  onQuickAdd,
  onOpen,
  onAdvanceStatus,
  onDelete,
}: ColumnProps) {
  const { setNodeRef, isOver } = useDroppable({ id: group.id });
  const [adding, setAdding] = React.useState(false);
  const [title, setTitle] = React.useState("");
  const [busy, setBusy] = React.useState(false);

  async function submit() {
    const value = title.trim();
    if (!value || busy) return;
    setBusy(true);
    const ok = await onQuickAdd(value, group.labelId);
    setBusy(false);
    if (ok) setTitle("");
  }

  function cancel() {
    setAdding(false);
    setTitle("");
  }

  return (
    <section
      ref={setNodeRef}
      aria-label={group.name}
      className={cn(
        "flex-col rounded-lg border border-border bg-surface p-3 transition-colors md:flex md:w-72 md:shrink-0 md:p-4",
        visibleOnPhone ? "flex" : "hidden"
      )}
      style={
        isOver
          ? { backgroundColor: `color-mix(in srgb, ${group.color} 7%, transparent)` }
          : undefined
      }
    >
      <header className="mb-3 flex items-center gap-2">
        <span
          aria-hidden
          className="h-2 w-2 shrink-0 rounded-full"
          style={{ backgroundColor: group.color }}
        />
        <h3 className="flex-1 truncate text-lg leading-none tracking-tight text-text">
          {group.name}
        </h3>
        <span className="num text-xs text-text-3">{group.tasks.length}</span>
      </header>

      <div
        className="flex min-h-[6rem] flex-col gap-2 rounded-md border border-dashed p-2 transition-colors"
        style={{
          borderColor: `color-mix(in srgb, ${group.color} ${isOver ? 85 : dragging ? 45 : 22}%, transparent)`,
        }}
      >
        {group.tasks.length === 0 ? (
          <p className="flex flex-1 items-center justify-center px-3 py-4 text-xs text-text-3">
            {isOver ? "Soltar aquí" : "Sin tareas abiertas"}
          </p>
        ) : (
          group.tasks.map((task) => (
            <DraggableTaskCard
              key={task.id}
              task={task}
              onOpen={onOpen}
              onAdvanceStatus={onAdvanceStatus}
              onSetStatus={onSetStatus}
              onDelete={onDelete}
              hideLabelId={group.labelId}
              moveTargets={groups
                .filter((g) => g.id !== group.id)
                .map((g) => ({
                  key: g.id,
                  label:
                    g.labelId === null && task.labels.length > 1
                      ? "Sin etiqueta (quita todas)"
                      : g.name,
                  onSelect: () => onMoveToGroup(task, g.labelId),
                }))}
            />
          ))
        )}
      </div>

      {adding ? (
        <form
          className="mt-3 space-y-2"
          onSubmit={(e) => {
            e.preventDefault();
            void submit();
          }}
        >
          <input
            autoFocus
            aria-label={`Título de la tarea nueva en ${group.name}`}
            value={title}
            readOnly={busy}
            onChange={(e) => setTitle(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Escape") cancel();
            }}
            placeholder="Qué hay que hacer"
            className="w-full rounded-md border border-border bg-bg px-2.5 py-2 text-base text-text outline-none placeholder:text-text-3 focus:border-accent md:text-sm"
          />
          <p className="text-[11px] text-text-3">Se guarda en el cuadrante Agendar.</p>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="ghost" size="sm" onClick={cancel}>
              Cancelar
            </Button>
            <Button type="submit" size="sm" variant="secondary" disabled={busy || !title.trim()}>
              {busy ? "Añadiendo…" : "Añadir"}
            </Button>
          </div>
        </form>
      ) : (
        <button
          type="button"
          onClick={() => setAdding(true)}
          className="mt-3 flex min-h-10 items-center gap-2 rounded-md px-2 py-1.5 text-sm text-text-3 transition-colors hover:bg-surface-2 hover:text-text focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/60"
        >
          <Plus className="h-4 w-4" />
          Añadir tarea
        </button>
      )}
    </section>
  );
}

function NewGroup({ onCreate }: { onCreate: (name: string) => Promise<unknown> }) {
  const [open, setOpen] = React.useState(false);
  const [name, setName] = React.useState("");
  const [busy, setBusy] = React.useState(false);

  function cancel() {
    setOpen(false);
    setName("");
  }

  async function submit() {
    const value = name.trim();
    if (!value || busy) return;
    setBusy(true);
    const created = await onCreate(value);
    setBusy(false);
    // Si falla, lo escrito se conserva para corregirlo.
    if (created !== null) cancel();
  }

  return (
    <div className="md:w-72 md:shrink-0">
      {open ? (
        <form
          className="space-y-2 rounded-lg border border-border bg-surface p-3"
          onSubmit={(e) => {
            e.preventDefault();
            void submit();
          }}
        >
          <label htmlFor="task-new-column" className="text-xs font-medium text-text-2">
            Nombre de la etiqueta
          </label>
          <input
            id="task-new-column"
            autoFocus
            value={name}
            maxLength={40}
            readOnly={busy}
            onChange={(e) => setName(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Escape") cancel();
            }}
            className="w-full rounded-md border border-border bg-bg px-2.5 py-2 text-base text-text outline-none focus:border-accent md:text-sm"
          />
          <div className="flex justify-end gap-2">
            <Button type="button" variant="ghost" size="sm" onClick={cancel}>
              Cancelar
            </Button>
            <Button type="submit" size="sm" variant="secondary" disabled={busy || !name.trim()}>
              {busy ? "Creando…" : "Crear etiqueta"}
            </Button>
          </div>
        </form>
      ) : (
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="flex w-full items-center gap-2 rounded-lg border border-dashed border-border px-4 py-3 text-sm text-text-3 transition-colors hover:border-accent hover:text-text focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/60"
        >
          <Plus className="h-4 w-4" />
          Nueva etiqueta
        </button>
      )}
    </div>
  );
}

export default GroupBoard;
