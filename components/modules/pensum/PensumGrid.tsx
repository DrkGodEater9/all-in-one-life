"use client";

import * as React from "react";
import { useDroppable } from "@dnd-kit/core";
import { Bookmark, Check, ChevronDown, Clock } from "lucide-react";
import { cn } from "@/lib/utils";
import {
  COURSE_TYPES,
  COURSE_TYPE_LABEL,
  PASSING_GRADE,
  PENSUM_LEVELS,
  resolveSlot,
  type CourseType,
  type PensumSlot,
} from "./catalog";
import type { PensumProgress } from "./utils";

/** Color del borde lateral por componente (como la malla oficial). */
export const TYPE_COLOR: Record<CourseType, string> = {
  CB: "var(--color-warning)",
  BI: "var(--color-accent)",
  AI: "var(--color-success)",
  CO: "var(--color-text-3)",
  EX: "var(--color-danger)",
};

function CourseTile({
  slot,
  progress,
  onOpen,
}: {
  slot: PensumSlot;
  progress: PensumProgress;
  onOpen: (slot: PensumSlot) => void;
}) {
  const taken = progress.courses[slot.key];
  const { name, code } = resolveSlot(slot, progress.route);
  const label = slot.kind === "free" && taken?.name ? taken.name : name;
  const failed = taken?.status === "vista" && taken.grade != null && taken.grade < PASSING_GRADE;
  const planned = taken?.status === "planeada";
  // Las electivas/extrínsecas vacías son casillas donde soltar una del banco.
  const { setNodeRef, isOver, active } = useDroppable({
    id: slot.key,
    disabled: slot.kind !== "free" || Boolean(taken),
  });
  const emptyFree = slot.kind === "free" && !taken;
  const accepts = emptyFree && active?.data.current?.fits?.(slot.key);

  return (
    <button
      ref={setNodeRef}
      type="button"
      onClick={() => onOpen(slot)}
      aria-pressed={Boolean(taken)}
      className={cn(
        "group flex min-h-[84px] w-full flex-col rounded-md border border-l-4 bg-surface p-2.5 text-left transition-colors hover:border-accent/60",
        emptyFree && "border-dashed bg-transparent",
        accepts && "border-accent bg-accent-soft/50",
        accepts && isOver && "ring-2 ring-accent",
        taken && !failed && !planned && "bg-accent-soft",
        planned && "border-dashed border-accent/50",
        failed && "bg-danger/10",
        !taken && "border-border"
      )}
      style={{ borderLeftColor: TYPE_COLOR[slot.type] }}
    >
      <span className="text-[13px] font-medium leading-snug text-text">{label}</span>
      <span className="mt-0.5 flex-1 text-[11px] text-text-3">
        {slot.kind === "free" && taken?.name ? `${name} · ` : ""}
        {code ? <span className="font-mono">{code} · </span> : null}
        {slot.credits} cr
      </span>
      {(taken || emptyFree) && (
        <span className="mt-1.5 flex items-center justify-between gap-2 text-xs">
          {taken ? (
            <>
              <span className="text-text-3">Sem. {taken.period}</span>
              {planned ? (
                <span className="inline-flex items-center gap-1 text-accent">
                  <Bookmark className="h-3 w-3" /> Quiero verla
                </span>
              ) : taken.status === "cursando" || taken.grade === null ? (
                <span className="inline-flex items-center gap-1 text-warning">
                  <Clock className="h-3 w-3" /> En curso
                </span>
              ) : (
                <span
                  className={cn(
                    "inline-flex items-center gap-1 font-mono tabular-nums",
                    failed ? "text-danger" : "text-success"
                  )}
                >
                  {failed ? <span className="font-sans">Perdida</span> : <Check className="h-3 w-3" />}
                  {taken.grade.toFixed(1)}
                </span>
              )}
            </>
          ) : (
            <span className="text-text-3">Casilla libre</span>
          )}
        </span>
      )}
    </button>
  );
}

/** En pantallas angostas: se abren los niveles que estás cursando o el primero con materias sin marcar. */
function initialOpen(progress: PensumProgress) {
  const current = PENSUM_LEVELS.filter((l) =>
    l.slots.some((s) => progress.courses[s.key]?.status === "cursando")
  );
  const next = current.length ? current : PENSUM_LEVELS.filter((l) => l.slots.some((s) => !progress.courses[s.key])).slice(0, 1);
  return new Set(next.map((l) => l.level));
}

export function PensumGrid({
  progress,
  onOpen,
}: {
  progress: PensumProgress;
  onOpen: (slot: PensumSlot) => void;
}) {
  const [open, setOpen] = React.useState(() => initialOpen(progress));
  const toggle = (level: number) =>
    setOpen((current) => {
      const next = new Set(current);
      if (!next.delete(level)) next.add(level);
      return next;
    });

  return (
    <div className="space-y-4">
      <p className="text-sm text-text-2">
        Toca una materia para anotar su estado y su nota.
        <span className="hidden lg:inline"> La malla se desplaza hacia los lados hasta el nivel {PENSUM_LEVELS.length}.</span>
      </p>
      <div className="flex flex-wrap gap-x-4 gap-y-1.5 text-xs text-text-2">
        {COURSE_TYPES.map((t) => (
          <span key={t} className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-sm" style={{ background: TYPE_COLOR[t] }} />
            {COURSE_TYPE_LABEL[t]}
          </span>
        ))}
      </div>

      {/* Ancho: un nivel por columna, como la malla oficial. Angosto: un nivel plegable por fila. */}
      <div className="flex flex-col gap-2 lg:flex-row lg:gap-3 lg:overflow-x-auto lg:pb-2">
        {PENSUM_LEVELS.map((level) => {
          const credits = level.slots.reduce((s, x) => s + x.credits, 0);
          const done = level.slots.filter(
            (s) => progress.courses[s.key] && progress.courses[s.key].status !== "planeada"
          ).length;
          const expanded = open.has(level.level);
          const meta = `${done} de ${level.slots.length} · ${credits} cr`;
          return (
            <section key={level.level} aria-label={`Nivel ${level.level}`} className="space-y-2 lg:w-[172px] lg:shrink-0">
              <h3 className="text-sm font-medium text-text">
                <button
                  type="button"
                  aria-expanded={expanded}
                  onClick={() => toggle(level.level)}
                  className="flex min-h-11 w-full items-center gap-2 rounded-md border border-border bg-surface px-3 text-left lg:hidden"
                >
                  <span className="flex-1">Nivel {level.level}</span>
                  <span className="font-mono text-[11px] font-normal text-text-3">{meta}</span>
                  <ChevronDown aria-hidden className={cn("h-4 w-4 text-text-3 transition-transform", expanded && "rotate-180")} />
                </button>
                <span className="hidden px-0.5 lg:block">
                  Nivel {level.level}
                  <span className="block font-mono text-[11px] font-normal text-text-3">{meta}</span>
                </span>
              </h3>
              <div className={cn("gap-2 sm:grid-cols-2 lg:grid lg:grid-cols-1", expanded ? "grid" : "hidden")}>
                {level.slots.map((slot) => (
                  <CourseTile key={slot.key} slot={slot} progress={progress} onOpen={onOpen} />
                ))}
              </div>
            </section>
          );
        })}
      </div>
    </div>
  );
}
