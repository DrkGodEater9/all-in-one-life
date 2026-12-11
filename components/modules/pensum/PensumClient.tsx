"use client";

import * as React from "react";
import {
  Card,
  CardContent,
  Progress,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from "@/components/ui";
import { cn } from "@/lib/utils";
import { PENSUM_ROUTES, TOTAL_CREDITS, resolveSlot, type PensumSlot } from "./catalog";
import { CourseDialog } from "./CourseDialog";
import { PensumCalculators, gradeTone } from "./PensumCalculators";
import { PensumGrid, TYPE_COLOR } from "./PensumGrid";
import {
  EMPTY_PROGRESS,
  STORAGE_KEY,
  formatAvg,
  parseProgress,
  summarize,
  type PensumProgress,
  type TakenCourse,
} from "./utils";

function Figure({ label, value, sub, className }: { label: string; value: string; sub?: string; className?: string }) {
  return (
    <div className="rounded-lg border border-border bg-surface p-3">
      <p className={cn("font-mono text-2xl tabular-nums text-text", className)}>{value}</p>
      <p className="mt-0.5 text-xs text-text-2">{label}</p>
      {sub && <p className="text-[11px] text-text-3">{sub}</p>}
    </div>
  );
}

/** Progreso guardado en el navegador (todo es local, sin API). */
function useProgress() {
  const [progress, setProgress] = React.useState<PensumProgress>(EMPTY_PROGRESS);
  const [loaded, setLoaded] = React.useState(false);

  React.useEffect(() => {
    try {
      setProgress(parseProgress(localStorage.getItem(STORAGE_KEY)));
    } catch {
      // Sin acceso a localStorage: se trabaja en memoria.
    }
    setLoaded(true);
  }, []);

  const update = React.useCallback((fn: (p: PensumProgress) => PensumProgress) => {
    setProgress((prev) => {
      const next = fn(prev);
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
      } catch {
        // idem
      }
      return next;
    });
  }, []);

  return { progress, loaded, update };
}

export function PensumClient() {
  const { progress, loaded, update } = useProgress();
  const [editing, setEditing] = React.useState<PensumSlot | null>(null);
  const summary = React.useMemo(() => summarize(progress), [progress]);

  const save = (key: string, course: TakenCourse) => {
    update((p) => ({ ...p, courses: { ...p.courses, [key]: course } }));
    setEditing(null);
  };
  const remove = (key: string) => {
    update((p) => {
      const { [key]: _removed, ...rest } = p.courses;
      return { ...p, courses: rest };
    });
    setEditing(null);
  };

  const pct = (summary.approvedCredits / TOTAL_CREDITS) * 100;
  const last = summary.periods.at(-1);

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Figure
          label="Promedio acumulado"
          value={formatAvg(summary.average)}
          className={gradeTone(summary.average)}
        />
        <Figure
          label={last ? `Promedio semestre ${last.period}` : "Promedio del semestre"}
          value={formatAvg(last?.average ?? null)}
          className={gradeTone(last?.average ?? null)}
          sub={last?.inProgress ? `${last.inProgress} en curso` : undefined}
        />
        <Figure
          label="Créditos aprobados"
          value={`${summary.approvedCredits}/${TOTAL_CREDITS}`}
          sub={`${Math.round(pct)}% de la carrera`}
        />
        <Figure
          label="En curso"
          value={String(summary.inProgressCredits)}
          sub={summary.failedCredits ? `${summary.failedCredits} cr perdidos` : "créditos"}
        />
      </div>
      <Progress value={pct} aria-label="Avance de la carrera" />

      <Card>
        <CardContent className="flex flex-col gap-2 pt-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="text-sm font-medium text-text">Ruta de formación</p>
            <p className="text-xs text-text-2">
              Define las 4 materias obligatorias de RF en los niveles 6 y 7.
            </p>
          </div>
          <Select
            value={progress.route}
            onValueChange={(route) => update((p) => ({ ...p, route }))}
          >
            <SelectTrigger className="sm:w-[320px]" aria-label="Ruta de formación">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {PENSUM_ROUTES.map((r) => (
                <SelectItem key={r.id} value={r.id}>
                  {r.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </CardContent>
      </Card>

      <Tabs defaultValue="malla">
        <TabsList>
          <TabsTrigger value="malla">Malla</TabsTrigger>
          <TabsTrigger value="semestres">Por semestre</TabsTrigger>
          <TabsTrigger value="calculadora">Calculadora</TabsTrigger>
        </TabsList>

        <TabsContent value="malla" className="mt-4">
          <p className="mb-3 text-sm text-text-2">
            Toca una materia para marcarla como vista, ponerle la nota y el semestre en que la
            cursaste.
          </p>
          {loaded && <PensumGrid progress={progress} onOpen={setEditing} />}
        </TabsContent>

        <TabsContent value="semestres" className="mt-4 space-y-3">
          {summary.periods.length === 0 ? (
            <p className="text-sm text-text-2">
              Aún no has marcado materias. Hazlo desde la pestaña Malla.
            </p>
          ) : (
            summary.periods.map((p) => (
              <Card key={p.period}>
                <CardContent className="pt-4">
                  <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
                    <h3 className="text-base font-medium text-text">Semestre {p.period}</h3>
                    <p className="text-xs text-text-2">
                      {p.credits} cr · {p.approvedCredits} aprobados
                      {p.inProgress ? ` · ${p.inProgress} en curso` : ""} · promedio{" "}
                      <span className={cn("font-mono text-sm", gradeTone(p.average))}>
                        {formatAvg(p.average)}
                      </span>
                    </p>
                  </div>
                  <ul className="divide-y divide-border">
                    {p.rows.map(({ slot, course }) => (
                      <li key={slot.key}>
                        <button
                          type="button"
                          onClick={() => setEditing(slot)}
                          className="flex w-full items-center gap-3 py-2 text-left hover:bg-surface-2"
                        >
                          <span
                            className="h-8 w-1 shrink-0 rounded-full"
                            style={{ background: TYPE_COLOR[slot.type] }}
                          />
                          <span className="min-w-0 flex-1">
                            <span className="block truncate text-sm text-text">
                              {course.name ?? resolveSlot(slot, progress.route).name}
                            </span>
                            <span className="text-xs text-text-3">{slot.credits} créditos</span>
                          </span>
                          <span className={cn("font-mono text-sm tabular-nums", gradeTone(course.grade))}>
                            {course.grade === null ? "En curso" : course.grade.toFixed(1)}
                          </span>
                        </button>
                      </li>
                    ))}
                  </ul>
                </CardContent>
              </Card>
            ))
          )}
        </TabsContent>

        <TabsContent value="calculadora" className="mt-4">
          <PensumCalculators progress={progress} />
        </TabsContent>
      </Tabs>

      <CourseDialog
        slot={editing}
        route={progress.route}
        current={editing ? progress.courses[editing.key] : undefined}
        onClose={() => setEditing(null)}
        onSave={save}
        onRemove={remove}
      />
    </div>
  );
}
