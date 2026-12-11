"use client";

import * as React from "react";
import { useDraggable } from "@dnd-kit/core";
import { Check, GripVertical } from "lucide-react";
import { Badge, Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui";
import { cn } from "@/lib/utils";
import {
  ELECTIVE_GROUPS,
  ELECTIVE_SLOT_KEYS,
  PENSUM_ELECTIVES,
  electiveFits,
  type ElectiveKind,
  type PensumElective,
} from "./catalog";
import type { PensumProgress } from "./utils";

const KIND_LABEL: Record<ElectiveKind, string> = {
  electivo: "Electivo RF",
  flexible: "Electivo flexible",
  extrinseca: "Extrínseca",
};

export const electiveId = (e: PensumElective) => `${e.group}::${e.name}`;

/** ¿En qué casilla de la malla está ya esta electiva (por nombre)? */
function placedIn(progress: PensumProgress, e: PensumElective) {
  return ELECTIVE_SLOT_KEYS[e.kind].find((k) => progress.courses[k]?.name === e.name);
}

function ElectiveChip({ elective, placed }: { elective: PensumElective; placed: boolean }) {
  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({
    id: electiveId(elective),
    data: { elective, fits: (slotKey: string) => electiveFits(elective, slotKey) },
    disabled: placed,
  });
  return (
    <li
      ref={setNodeRef}
      {...attributes}
      {...listeners}
      className={cn(
        "flex touch-none items-center gap-2 rounded-md border border-border bg-surface px-2.5 py-2",
        placed ? "opacity-50" : "cursor-grab hover:border-accent/60 active:cursor-grabbing",
        isDragging && "opacity-40"
      )}
    >
      {placed ? (
        <Check className="h-4 w-4 shrink-0 text-success" />
      ) : (
        <GripVertical className="h-4 w-4 shrink-0 text-text-3" />
      )}
      <div className="min-w-0 flex-1">
        <p className="text-sm leading-snug text-text">{elective.name}</p>
        <p className="text-xs text-text-3">
          {KIND_LABEL[elective.kind]} · {elective.credits} cr
          {elective.code ? ` · ${elective.code}` : ""}
          {placed ? " · ya en tu malla" : ""}
        </p>
      </div>
    </li>
  );
}

/** Banco de electivas: se arrastran a las casillas vacías de la malla. */
export function PensumElectives({ progress }: { progress: PensumProgress }) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>Electivas</CardTitle>
        <CardDescription>
          Arrastra una a una casilla vacía de electiva o extrínseca de la malla; luego eliges si
          ya la viste (con nota), la estás viendo o quieres verla.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-5">
        {!PENSUM_ELECTIVES.some((e) => e.kind !== "extrinseca") && (
          <p className="rounded-md border border-dashed border-border px-3 py-4 text-sm text-text-2">
            Falta la lista oficial de electivas de las rutas (Resolución 077 de 2023). Mientras
            tanto puedes tocar una casilla vacía de electivo y escribir cuál viste.
          </p>
        )}
        {ELECTIVE_GROUPS.map((group) => {
          const items = PENSUM_ELECTIVES.filter((e) => e.group === group.id);
          if (items.length === 0) return null;
          return (
            <section key={group.id} className="space-y-2">
              <h3 className="text-sm font-medium text-text">
                {group.name}
                {progress.route === group.id && (
                  <Badge className="ml-2" variant="neutral">
                    Tu ruta
                  </Badge>
                )}
              </h3>
              <ul className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
                {items.map((e) => (
                  <ElectiveChip key={electiveId(e)} elective={e} placed={Boolean(placedIn(progress, e))} />
                ))}
              </ul>
            </section>
          );
        })}
      </CardContent>
    </Card>
  );
}
