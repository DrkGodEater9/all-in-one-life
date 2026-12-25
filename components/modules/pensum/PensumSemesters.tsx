"use client";

import * as React from "react";
import { DndContext, DragOverlay, useDraggable, useDroppable, type DragEndEvent } from "@dnd-kit/core";
import { Button } from "@/components/ui";
import { EmptyState } from "@/components/ui/empty-state";
import { cn } from "@/lib/utils";
import { MAX_PERIOD, resolveSlot, type PensumSlot } from "./catalog";
import { TYPE_COLOR } from "./PensumGrid";
import { gradeTone, usePensumSensors } from "./ui";
import {
  cutsStatus,
  formatAvg,
  summarize,
  type PensumProgress,
  type TakenCourse,
  type TakenRow,
} from "./utils";

function gradeLabel(course: TakenCourse) {
  if (course.status === "vista" && course.grade !== null) return course.grade.toFixed(1);
  const avg = cutsStatus(course.cuts).partialAverage;
  return avg === null ? "En curso" : `En curso · ${avg.toFixed(1)}`;
}

function CardBody({ row, route }: { row: TakenRow; route: string }) {
  const { slot, course } = row;
  return (
    <>
      <span className="w-1 shrink-0 rounded-full" style={{ background: TYPE_COLOR[slot.type] }} />
      <span className="min-w-0 flex-1">
        <span className="block text-[13px] leading-snug text-text">
          {course.name ?? resolveSlot(slot, route).name}
        </span>
        <span className="mt-1 flex items-center justify-between gap-2 text-xs">
          <span className="text-text-3">{slot.credits} cr</span>
          <span
            className={cn(
              "font-mono tabular-nums",
              course.status === "vista" ? gradeTone(course.grade) : "text-warning"
            )}
          >
            {gradeLabel(course)}
          </span>
        </span>
      </span>
    </>
  );
}

const CARD = "flex w-full items-stretch gap-2 rounded-md border border-border bg-surface p-2 text-left";

function CourseCard({
  row,
  route,
  onOpen,
}: {
  row: TakenRow;
  route: string;
  onOpen: (slot: PensumSlot) => void;
}) {
  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({ id: row.slot.key });
  return (
    <button
      ref={setNodeRef}
      type="button"
      {...attributes}
      {...listeners}
      onClick={() => onOpen(row.slot)}
      className={cn(CARD, "touch-manipulation transition-colors hover:border-accent/60", isDragging && "opacity-40")}
    >
      <CardBody row={row} route={route} />
    </button>
  );
}

function Column({
  period,
  rows,
  average,
  credits,
  route,
  onOpen,
}: {
  period: number;
  rows: TakenRow[];
  average: number | null;
  credits: number;
  route: string;
  onOpen: (slot: PensumSlot) => void;
}) {
  const { setNodeRef, isOver } = useDroppable({ id: `period-${period}`, data: { period } });
  return (
    <section
      ref={setNodeRef}
      aria-label={`Semestre ${period}`}
      className={cn(
        "flex w-full flex-col rounded-lg border bg-surface-2/40 p-2 transition-colors md:w-[260px] md:shrink-0",
        // En el celular no se arrastra entre columnas: las vacías solo estorban.
        rows.length === 0 && "hidden md:flex",
        isOver ? "border-accent bg-accent-soft/40" : "border-border"
      )}
    >
      <header className="mb-2 px-1">
        <div className="flex items-baseline justify-between">
          <h3 className="text-sm font-medium text-text">Semestre {period}</h3>
          <span className="text-xs text-text-3">
            Promedio{" "}
            <span className={cn("font-mono text-sm tabular-nums", gradeTone(average))}>{formatAvg(average)}</span>
          </span>
        </div>
        <p className="text-xs text-text-3">
          {rows.length} {rows.length === 1 ? "materia" : "materias"} · {credits} cr
        </p>
      </header>
      <div className="flex min-h-[80px] flex-1 flex-col gap-2">
        {rows.map((r) => (
          <CourseCard key={r.slot.key} row={r} route={route} onOpen={onOpen} />
        ))}
        {rows.length === 0 && (
          <p className="rounded-md border border-dashed border-border px-2 py-6 text-center text-xs text-text-3">
            Suelta una materia aquí
          </p>
        )}
      </div>
    </section>
  );
}

/**
 * Vista por semestre en columnas (tipo kanban). Arrastrar una materia a otra
 * columna le cambia el semestre; en el celular se apilan y se cambia al editarla.
 */
export function PensumSemesters({
  progress,
  onOpen,
  onMove,
  onGoToMalla,
}: {
  progress: PensumProgress;
  onOpen: (slot: PensumSlot) => void;
  onMove: (key: string, period: number) => void;
  onGoToMalla: () => void;
}) {
  const summary = React.useMemo(() => summarize(progress), [progress]);
  const [dragging, setDragging] = React.useState<TakenRow | null>(null);
  const sensors = usePensumSensors();

  if (summary.periods.length === 0) {
    return (
      <EmptyState
        title="Aún no tienes semestres"
        description="Marca en la malla lo que ya viste o estás viendo y aquí aparecen con su promedio."
        action={<Button onClick={onGoToMalla}>Ir a la malla</Button>}
      />
    );
  }

  // Del 1 al último semestre (sin huecos) y una columna vacía extra para el siguiente.
  const last = summary.periods.at(-1)!.period;
  const byPeriod = new Map(summary.periods.map((p) => [p.period, p]));
  const columns = Array.from({ length: Math.min(last + 1, MAX_PERIOD) }, (_, i) => i + 1);
  const allRows = summary.periods.flatMap((p) => p.rows);

  const onDragEnd = ({ active, over }: DragEndEvent) => {
    setDragging(null);
    const period = over?.data.current?.period as number | undefined;
    const key = String(active.id);
    if (!period || progress.courses[key]?.period === period) return;
    onMove(key, period);
  };

  return (
    <DndContext
      sensors={sensors}
      onDragStart={({ active }) => setDragging(allRows.find((r) => r.slot.key === active.id) ?? null)}
      onDragEnd={onDragEnd}
      onDragCancel={() => setDragging(null)}
    >
      <p className="mb-3 text-sm text-text-2">
        Toca una materia para editarla o cambiarle el semestre.
        <span className="hidden md:inline"> También puedes arrastrarla a otra columna.</span>
      </p>
      <div className="-mx-1 flex flex-col gap-3 px-1 pb-3 md:flex-row md:overflow-x-auto">
        {columns.map((period) => {
          const p = byPeriod.get(period);
          return (
            <Column
              key={period}
              period={period}
              rows={p?.rows ?? []}
              average={p?.average ?? null}
              credits={p?.credits ?? 0}
              route={progress.route}
              onOpen={onOpen}
            />
          );
        })}
      </div>
      <DragOverlay>
        {dragging && (
          <div className={cn(CARD, "w-[244px] cursor-grabbing shadow-lg")}>
            <CardBody row={dragging} route={progress.route} />
          </div>
        )}
      </DragOverlay>
    </DndContext>
  );
}
