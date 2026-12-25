"use client";

import { useMemo, useState, type SyntheticEvent } from "react";
import Link from "next/link";
import {
  DndContext,
  DragOverlay,
  KeyboardSensor,
  MouseSensor,
  TouchSensor,
  closestCorners,
  useDraggable,
  useDroppable,
  useSensor,
  useSensors,
  type DragEndEvent,
  type DragStartEvent,
} from "@dnd-kit/core";
import { ArrowRightLeft, GripVertical } from "lucide-react";
import { cn } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { STATUS_BY_RELEVANCE, STATUS_COLUMNS, STATUS_LABEL, isProjectStatus } from "./constants";
import { ProjectMeta } from "./ProjectCard";
import { ViabilityDot } from "./ViabilityDot";
import type { Project, ProjectStatus } from "./types";

const DRAG_PREFIX = "project-";

type MoveHandler = (id: number, status: ProjectStatus) => void;

function cardId(id: number) {
  return `${DRAG_PREFIX}${id}`;
}

/** Evita que un toque o tecla sobre un control de la card inicie el arrastre. */
const stop = (e: SyntheticEvent) => e.stopPropagation();
const noDrag = { onMouseDown: stop, onTouchStart: stop, onKeyDown: stop };

function KanbanCard({
  project,
  onMove,
  dragging,
}: {
  project: Project;
  onMove?: MoveHandler;
  dragging?: boolean;
}) {
  return (
    <div
      className={cn(
        "space-y-2 rounded-lg border border-border bg-surface p-3",
        dragging && "border-accent/60"
      )}
    >
      <div className="flex items-start gap-1.5">
        <GripVertical className="mt-0.5 hidden h-3.5 w-3.5 shrink-0 text-text-3 sm:block" aria-hidden />
        <h4 className="min-w-0 flex-1 break-words text-sm leading-snug">
          <Link
            href={`/projects/${project.id}`}
            className="line-clamp-2 text-text underline-offset-4 hover:underline focus-visible:underline focus-visible:outline-none"
            onKeyDown={stop}
            draggable={false}
          >
            {project.title}
          </Link>
        </h4>
        <ViabilityDot viability={project.viability} className="mt-1.5" />
        {onMove ? (
          <div {...noDrag}>
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button
                  variant="ghost"
                  size="icon-sm"
                  className="-mr-1.5 -mt-1.5 shrink-0"
                  aria-label={`Mover «${project.title}» a otro estado`}
                >
                  <ArrowRightLeft aria-hidden />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                <DropdownMenuLabel>Mover a</DropdownMenuLabel>
                {STATUS_COLUMNS.filter((s) => s !== project.status).map((s) => (
                  <DropdownMenuItem key={s} onSelect={() => onMove(project.id, s)}>
                    {STATUS_LABEL[s]}
                  </DropdownMenuItem>
                ))}
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        ) : null}
      </div>
      <ProjectMeta project={project} />
    </div>
  );
}

function DraggableCard({ project, onMove }: { project: Project; onMove: MoveHandler }) {
  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({
    id: cardId(project.id),
    data: { projectId: project.id, status: project.status },
  });

  return (
    <div
      ref={setNodeRef}
      {...listeners}
      {...attributes}
      className={cn(
        "touch-manipulation rounded-lg outline-none focus-visible:ring-1 focus-visible:ring-accent sm:cursor-grab",
        isDragging && "opacity-40"
      )}
    >
      <KanbanCard project={project} onMove={onMove} />
    </div>
  );
}

function KanbanColumn({
  status,
  projects,
  selected,
  onMove,
}: {
  status: ProjectStatus;
  projects: Project[];
  /** En celular solo se ve la columna elegida. */
  selected: boolean;
  onMove: MoveHandler;
}) {
  const { setNodeRef, isOver } = useDroppable({ id: status });

  return (
    <div
      className={cn(
        "flex-col gap-2 sm:flex sm:w-[264px] sm:shrink-0 xl:w-auto xl:min-w-0 xl:flex-1",
        selected ? "flex w-full" : "hidden"
      )}
    >
      <div className="hidden items-center justify-between px-1 sm:flex">
        <h3 className="text-sm font-medium text-text-2">{STATUS_LABEL[status]}</h3>
        <Badge variant="neutral">{projects.length}</Badge>
      </div>

      <div
        ref={setNodeRef}
        className={cn(
          "flex min-h-[140px] flex-col gap-2 rounded-lg border border-dashed border-border p-2 transition-colors",
          isOver && "border-accent bg-accent-soft"
        )}
      >
        {projects.map((project) => (
          <DraggableCard key={project.id} project={project} onMove={onMove} />
        ))}
        {projects.length === 0 ? (
          <p className="px-1 py-6 text-center text-xs text-text-3">
            Nada en «{STATUS_LABEL[status]}»
          </p>
        ) : null}
      </div>
    </div>
  );
}

/**
 * Tablero de 5 columnas. Al soltar una card en otra columna (o elegirla en el
 * menú "Mover a") se dispara `onStatusChange`, que aplica el cambio de forma
 * optimista y revierte si el PATCH falla. En celular se ve una columna a la vez.
 *
 * Sensores: MouseSensor con distancia mínima y TouchSensor con delay, para que
 * el scroll siga funcionando y el drag requiera mantener pulsado.
 */
export function ProjectsKanban({
  projects,
  onStatusChange,
}: {
  projects: Project[];
  onStatusChange: MoveHandler;
}) {
  const [activeId, setActiveId] = useState<number | null>(null);
  const [chosen, setChosen] = useState<ProjectStatus | null>(null);

  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 8 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 220, tolerance: 8 } }),
    useSensor(KeyboardSensor)
  );

  const byStatus = useMemo(() => {
    const map = new Map<ProjectStatus, Project[]>();
    for (const status of STATUS_COLUMNS) map.set(status, []);
    for (const project of projects) {
      const bucket = map.get(project.status);
      if (bucket) bucket.push(project);
    }
    return map;
  }, [projects]);

  const selected =
    chosen ?? STATUS_BY_RELEVANCE.find((s) => byStatus.get(s)?.length) ?? "idea";

  const activeProject = activeId ? projects.find((p) => p.id === activeId) ?? null : null;

  function handleDragStart(event: DragStartEvent) {
    const id = Number(String(event.active.id).replace(DRAG_PREFIX, ""));
    setActiveId(Number.isInteger(id) ? id : null);
  }

  function handleDragEnd(event: DragEndEvent) {
    setActiveId(null);
    const { active, over } = event;
    if (!over) return;

    const target = String(over.id);
    if (!isProjectStatus(target)) return;

    const from = active.data.current?.status as ProjectStatus | undefined;
    if (from === target) return;

    const id = Number(String(active.id).replace(DRAG_PREFIX, ""));
    if (!Number.isInteger(id)) return;

    onStatusChange(id, target);
  }

  return (
    <DndContext
      sensors={sensors}
      collisionDetection={closestCorners}
      onDragStart={handleDragStart}
      onDragEnd={handleDragEnd}
      onDragCancel={() => setActiveId(null)}
    >
      <div className="mb-3 flex flex-wrap gap-2 sm:hidden" role="group" aria-label="Columna visible">
        {STATUS_COLUMNS.map((status) => (
          <Button
            key={status}
            variant={status === selected ? "default" : "outline"}
            size="sm"
            aria-pressed={status === selected}
            onClick={() => setChosen(status)}
          >
            {STATUS_LABEL[status]} {byStatus.get(status)?.length ?? 0}
          </Button>
        ))}
      </div>

      <div className="flex gap-3 sm:overflow-x-auto sm:pb-2">
        {STATUS_COLUMNS.map((status) => (
          <KanbanColumn
            key={status}
            status={status}
            projects={byStatus.get(status) ?? []}
            selected={status === selected}
            onMove={onStatusChange}
          />
        ))}
      </div>

      <DragOverlay dropAnimation={null}>
        {activeProject ? (
          <div className="w-[248px] rotate-1">
            <KanbanCard project={activeProject} dragging />
          </div>
        ) : null}
      </DragOverlay>
    </DndContext>
  );
}
