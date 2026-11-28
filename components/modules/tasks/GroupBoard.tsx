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
} from "./constants";
import { DraggableTaskCard, TaskCard } from "./TaskCard";

/** Id de la columna "Sin grupo" (las demás usan `label-<id>`). */
const NO_GROUP = "none";

type GroupBoardProps = {
  tasks: TaskDTO[];
  labels: TaskLabelDTO[];
  loading?: boolean;
  /** Mueve la tarea a un grupo (`null` = sin grupo). */
  onMoveToGroup: (task: TaskDTO, labelId: number | null) => void;
  onCreateGroup: (name: string, color: LabelColor) => Promise<unknown>;
  /** Alta rápida de una tarea dentro de un grupo. */
  onQuickAdd: (title: string, labelId: number | null) => Promise<boolean>;
  onOpen: (task: TaskDTO) => void;
  onAdvanceStatus: (task: TaskDTO) => void;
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
  onDelete,
}: GroupBoardProps) {
  const [activeId, setActiveId] = React.useState<number | null>(null);

  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 6 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 200, tolerance: 8 } }),
    useSensor(KeyboardSensor)
  );

  // Cada tarea vive en la columna de su primera etiqueta; las demás
  // etiquetas siguen visibles como chips en la card.
  const groups = React.useMemo<Group[]>(() => {
    const byColumn = new Map<string, TaskDTO[]>();
    for (const task of tasks) {
      const key = columnIdOf(task);
      const list = byColumn.get(key);
      if (list) list.push(task);
      else byColumn.set(key, [task]);
    }
    return [
      {
        id: NO_GROUP,
        labelId: null,
        name: "Sin grupo",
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
      <div className="flex items-start gap-4 overflow-x-auto pb-3">
        {groups.map((group) => (
          <Column
            key={group.id}
            group={group}
            dragging={activeTask !== null}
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
  dragging: boolean;
  onQuickAdd: (title: string, labelId: number | null) => Promise<boolean>;
  onOpen: (task: TaskDTO) => void;
  onAdvanceStatus: (task: TaskDTO) => void;
  onDelete: (task: TaskDTO) => void;
};

function Column({
  group,
  dragging,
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

  return (
    <section
      ref={setNodeRef}
      aria-label={group.name}
      className="flex w-72 shrink-0 flex-col rounded-lg border border-border bg-surface p-4 transition-colors"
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
            {isOver ? "Soltar aquí" : "Sin tareas"}
          </p>
        ) : (
          group.tasks.map((task) => (
            <DraggableTaskCard
              key={task.id}
              task={task}
              onOpen={onOpen}
              onAdvanceStatus={onAdvanceStatus}
              onDelete={onDelete}
            />
          ))
        )}
      </div>

      {adding ? (
        <input
          autoFocus
          value={title}
          disabled={busy}
          onChange={(e) => setTitle(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") void submit();
            if (e.key === "Escape") {
              setAdding(false);
              setTitle("");
            }
          }}
          onBlur={() => {
            if (!title.trim()) setAdding(false);
          }}
          placeholder="Título y Enter…"
          className="mt-3 w-full rounded-md border border-border bg-bg px-2.5 py-2 text-sm text-text outline-none placeholder:text-text-3 focus:border-accent"
        />
      ) : (
        <button
          type="button"
          onClick={() => setAdding(true)}
          className="mt-3 flex items-center gap-2 rounded-md px-2 py-1.5 text-sm text-text-3 transition-colors hover:bg-surface-2 hover:text-text"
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

  async function submit() {
    const value = name.trim();
    if (!value || busy) return;
    setBusy(true);
    await onCreate(value);
    setBusy(false);
    setName("");
    setOpen(false);
  }

  return (
    <div className="w-72 shrink-0">
      {open ? (
        <input
          autoFocus
          value={name}
          disabled={busy}
          onChange={(e) => setName(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") void submit();
            if (e.key === "Escape") {
              setOpen(false);
              setName("");
            }
          }}
          onBlur={() => {
            if (!name.trim()) setOpen(false);
          }}
          placeholder="Nombre del grupo y Enter…"
          className="w-full rounded-lg border border-border bg-surface px-3 py-3 text-sm text-text outline-none placeholder:text-text-3 focus:border-accent"
        />
      ) : (
        <button
          type="button"
          onClick={() => setOpen(true)}
          className={cn(
            "flex w-full items-center gap-2 rounded-lg border border-dashed border-border px-4 py-3 text-sm text-text-3 transition-colors hover:border-accent hover:text-text"
          )}
        >
          <Plus className="h-4 w-4" />
          Nuevo grupo
        </button>
      )}
    </div>
  );
}

export default GroupBoard;
