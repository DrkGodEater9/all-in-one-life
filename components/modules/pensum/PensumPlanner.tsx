"use client";

import * as React from "react";
import { Card, CardContent } from "@/components/ui";
import { PENSUM_SLOTS, SLOT_LEVEL, TOTAL_CREDITS, resolveSlot, type PensumSlot } from "./catalog";
import { TYPE_COLOR } from "./PensumGrid";
import { plannedRows, summarize, type PensumProgress } from "./utils";

/**
 * Plan de la carrera: lo que quieres ver, semestre por semestre, y lo que
 * aún no has ubicado en ningún semestre.
 */
export function PensumPlanner({
  progress,
  onOpen,
}: {
  progress: PensumProgress;
  onOpen: (slot: PensumSlot) => void;
}) {
  const planned = plannedRows(progress);
  const byPeriod = new Map<number, typeof planned>();
  for (const r of planned) byPeriod.set(r.course.period, [...(byPeriod.get(r.course.period) ?? []), r]);
  const periods = [...byPeriod.entries()].sort(([a], [b]) => a - b);

  const unplaced = PENSUM_SLOTS.filter((s) => !progress.courses[s.key]);
  const summary = summarize(progress);
  const plannedCredits = planned.reduce((s, r) => s + r.slot.credits, 0);
  const coveredCredits = summary.approvedCredits + summary.inProgressCredits + plannedCredits;

  const name = (slot: PensumSlot) => progress.courses[slot.key]?.name ?? resolveSlot(slot, progress.route).name;

  return (
    <div className="space-y-4">
      <p className="text-sm text-text-2">
        Aprobado + en curso + planeado:{" "}
        <span className="font-mono text-text">
          {coveredCredits}/{TOTAL_CREDITS}
        </span>{" "}
        créditos. Marca materias como “Quiero verla” en la malla o en las electivas para armar tu
        ruta.
      </p>

      {periods.length === 0 ? (
        <p className="rounded-md border border-dashed border-border px-3 py-4 text-sm text-text-2">
          Todavía no has planeado materias.
        </p>
      ) : (
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          {periods.map(([period, rows]) => (
            <Card key={period}>
              <CardContent className="pt-4">
                <div className="mb-2 flex items-baseline justify-between">
                  <h3 className="text-base font-medium text-text">Semestre {period}</h3>
                  <span className="font-mono text-xs text-text-3">
                    {rows.reduce((s, r) => s + r.slot.credits, 0)} cr
                  </span>
                </div>
                <ul className="space-y-1">
                  {rows.map(({ slot }) => (
                    <li key={slot.key}>
                      <button
                        type="button"
                        onClick={() => onOpen(slot)}
                        className="flex w-full items-center gap-2 rounded px-1 py-1 text-left text-sm text-text hover:bg-surface-2"
                      >
                        <span className="h-4 w-1 shrink-0 rounded-full" style={{ background: TYPE_COLOR[slot.type] }} />
                        <span className="min-w-0 flex-1 truncate">{name(slot)}</span>
                        <span className="text-xs text-text-3">{slot.credits} cr</span>
                      </button>
                    </li>
                  ))}
                </ul>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      {unplaced.length > 0 && (
        <details className="rounded-md border border-border bg-surface px-3 py-2">
          <summary className="cursor-pointer text-sm text-text">
            Sin ubicar ({unplaced.length} materias, {unplaced.reduce((s, x) => s + x.credits, 0)} cr)
          </summary>
          <ul className="mt-2 grid gap-1 sm:grid-cols-2 lg:grid-cols-3">
            {unplaced.map((slot) => (
              <li key={slot.key}>
                <button
                  type="button"
                  onClick={() => onOpen(slot)}
                  className="flex w-full items-center gap-2 rounded px-1 py-1 text-left text-sm text-text-2 hover:bg-surface-2 hover:text-text"
                >
                  <span className="h-4 w-1 shrink-0 rounded-full" style={{ background: TYPE_COLOR[slot.type] }} />
                  <span className="min-w-0 flex-1 truncate">{name(slot)}</span>
                  <span className="text-xs text-text-3">N{SLOT_LEVEL.get(slot.key)}</span>
                </button>
              </li>
            ))}
          </ul>
        </details>
      )}
    </div>
  );
}
