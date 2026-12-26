"use client";

import * as React from "react";
import { useDraggable } from "@dnd-kit/core";
import { Check, GripVertical, Search } from "lucide-react";
import { Badge, Button, Card, CardContent, CardDescription, CardHeader, CardTitle, Input } from "@/components/ui";
import { cn } from "@/lib/utils";
import {
  ELECTIVE_GROUPS,
  ELECTIVE_SLOT_KEYS,
  PENSUM_ELECTIVES,
  electiveFits,
  type ElectiveKind,
  type PensumElective,
  type PensumSlot,
  PENSUM_SLOTS,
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

function ElectiveChip({
  elective,
  placed,
  canAdd,
  onAdd,
  onOpenPlaced,
}: {
  elective: PensumElective;
  placed: boolean;
  canAdd: boolean;
  onAdd: () => void;
  onOpenPlaced: () => void;
}) {
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, isDragging } = useDraggable({
    id: electiveId(elective),
    data: { elective, fits: (slotKey: string) => electiveFits(elective, slotKey) },
    disabled: placed,
  });
  return (
    <li
      ref={setNodeRef}
      className={cn(
        "flex items-center gap-2 rounded-md border border-border bg-surface px-2.5 py-2",
        !placed && "hover:border-accent/60",
        isDragging && "opacity-40"
      )}
    >
      <div
        ref={setActivatorNodeRef}
        {...attributes}
        {...listeners}
        className={cn(
          "flex min-w-0 flex-1 touch-manipulation items-center gap-2",
          !placed && "cursor-grab active:cursor-grabbing"
        )}
      >
        {placed ? (
          <Check aria-hidden className="h-4 w-4 shrink-0 text-success" />
        ) : (
          <GripVertical aria-hidden className="hidden h-4 w-4 shrink-0 text-text-3 lg:block" />
        )}
        <div className="min-w-0 flex-1">
          <p className="text-sm leading-snug text-text">{elective.name}</p>
          <p className="text-xs text-text-3">
            {KIND_LABEL[elective.kind]} · {elective.credits} cr
            {elective.code ? ` · ${elective.code}` : ""}
            {elective.level ? ` · nivel ${elective.level}` : ""}
          </p>
        </div>
      </div>
      {placed ? (
        <Button type="button" variant="ghost" size="sm" onClick={onOpenPlaced} aria-label={`Ver ${elective.name} en tu malla`}>
          En tu malla
        </Button>
      ) : canAdd ? (
        <Button type="button" variant="outline" size="sm" onClick={onAdd} aria-label={`Agregar ${elective.name} a la malla`}>
          Agregar
        </Button>
      ) : (
        <span className="shrink-0 text-xs text-text-3">Sin casilla libre</span>
      )}
    </li>
  );
}

const fold = (text: string) => text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();

/** Banco de electivas: se agregan con un botón o arrastrándolas a una casilla libre. */
export function PensumElectives({
  progress,
  freeSlotFor,
  onAdd,
  onOpen,
}: {
  progress: PensumProgress;
  freeSlotFor: (elective: PensumElective) => PensumSlot | undefined;
  onAdd: (elective: PensumElective) => void;
  onOpen: (slot: PensumSlot) => void;
}) {
  const [query, setQuery] = React.useState("");
  const [open, setOpen] = React.useState<Record<string, boolean>>({});
  const q = fold(query.trim());
  const matches = PENSUM_ELECTIVES.filter((e) => fold(`${e.name} ${e.code ?? ""}`).includes(q));
  const defaultGroup = progress.route === "general" ? ELECTIVE_GROUPS[0].id : progress.route;
  // La de tu ruta va primero.
  const groups = [...ELECTIVE_GROUPS].sort((a, b) => Number(b.id === progress.route) - Number(a.id === progress.route));

  return (
    <Card>
      <CardHeader>
        <CardTitle>Electivas y extrínsecas</CardTitle>
        <CardDescription>
          Agrega una a la primera casilla libre, o arrástrala a la que prefieras.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-3">
        <div className="relative max-w-sm">
          <Search aria-hidden className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-text-3" />
          <Input
            type="search"
            aria-label="Buscar electiva por nombre o código"
            placeholder="Nombre o código"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            className="pl-8"
          />
        </div>
        {q && (
          <p role="status" className="text-xs text-text-2">
            {matches.length === 0
              ? `Ninguna electiva coincide con “${query.trim()}”. Prueba con menos letras o con el código.`
              : `${matches.length} ${matches.length === 1 ? "resultado" : "resultados"}`}
          </p>
        )}
        {groups.map((group) => {
          const items = matches.filter((e) => e.group === group.id);
          if (items.length === 0) return null;
          const expanded = Boolean(q) || (open[group.id] ?? group.id === defaultGroup);
          return (
            <details key={group.id} open={expanded} className="border-t border-border pt-1">
              <summary
                className="flex min-h-11 cursor-pointer items-center gap-2 text-sm font-medium text-text"
                onClick={(event) => {
                  event.preventDefault();
                  setOpen((o) => ({ ...o, [group.id]: !expanded }));
                }}
              >
                <span aria-hidden className="text-text-3">{expanded ? "▾" : "▸"}</span>
                <span className="min-w-0 flex-1">{group.name}</span>
                {progress.route === group.id && <Badge variant="neutral">Tu ruta</Badge>}
                <span className="text-xs font-normal text-text-3">{items.length}</span>
              </summary>
              <ul className="grid grid-cols-[repeat(auto-fill,minmax(min(100%,17rem),1fr))] gap-2 pb-2">
                {items.map((e) => {
                  const placedKey = placedIn(progress, e);
                  const placedSlot = PENSUM_SLOTS.find((s) => s.key === placedKey);
                  return (
                    <ElectiveChip
                      key={electiveId(e)}
                      elective={e}
                      placed={Boolean(placedSlot)}
                      canAdd={Boolean(freeSlotFor(e))}
                      onAdd={() => onAdd(e)}
                      onOpenPlaced={() => placedSlot && onOpen(placedSlot)}
                    />
                  );
                })}
              </ul>
            </details>
          );
        })}
      </CardContent>
    </Card>
  );
}
