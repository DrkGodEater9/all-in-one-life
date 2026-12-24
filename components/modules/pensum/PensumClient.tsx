"use client";

import * as React from "react";
import { DndContext, DragOverlay, type DragEndEvent, type DragStartEvent } from "@dnd-kit/core";
import {
  Card,
  CardContent,
  Progress,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Skeleton,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
  toast,
} from "@/components/ui";
import { api, ApiClientError } from "@/lib/api";
import { cn } from "@/lib/utils";
import {
  PENSUM_ROUTES,
  PENSUM_SLOTS,
  TOTAL_CREDITS,
  electiveFits,
  type PensumElective,
  type PensumSlot,
} from "./catalog";
import { CourseDialog } from "./CourseDialog";
import { PensumCalculators } from "./PensumCalculators";
import { PensumElectives } from "./PensumElectives";
import { PensumGrid } from "./PensumGrid";
import { PensumPlanner } from "./PensumPlanner";
import { PensumSemesters } from "./PensumSemesters";
import { gradeTone, usePensumSensors } from "./ui";
import {
  EMPTY_PROGRESS,
  STORAGE_KEY,
  formatAvg,
  parseProgress,
  summarize,
  type PensumProgress,
  type TakenCourse,
} from "./utils";
import { useUrlTab } from "@/lib/use-url-tab";
import { ErrorState } from "@/components/ui/error-state";

function Figure({ label, value, sub, className }: { label: string; value: string; sub?: string; className?: string }) {
  return (
    <div className="rounded-lg border border-border bg-surface p-3">
      <p className={cn("font-mono text-2xl tabular-nums text-text", className)}>{value}</p>
      <p className="mt-0.5 text-xs text-text-2">{label}</p>
      {sub && <p className="text-[11px] text-text-3">{sub}</p>}
    </div>
  );
}

function errorMessage(e: unknown) {
  return e instanceof ApiClientError ? e.message : "Inténtalo de nuevo";
}

/**
 * Progreso en la base (/api/pensum). Los cambios se ven al instante y, si la
 * API falla, se vuelve a lo que hay en el servidor. Lo que la primera versión
 * dejó en localStorage se sube una vez y se borra.
 */
function useProgress() {
  const [progress, setProgress] = React.useState<PensumProgress>(EMPTY_PROGRESS);
  const [loaded, setLoaded] = React.useState(false);
  const [failed, setFailed] = React.useState(false);
  const [attempt, setAttempt] = React.useState(0);
  const retry = React.useCallback(() => setAttempt((n) => n + 1), []);

  const reload = React.useCallback(async () => {
    setProgress(await api.get<PensumProgress>("/pensum"));
  }, []);

  React.useEffect(() => {
    setLoaded(false);
    setFailed(false);
    (async () => {
      try {
        let local: PensumProgress = EMPTY_PROGRESS;
        try {
          local = parseProgress(localStorage.getItem(STORAGE_KEY));
        } catch {
          // Sin acceso a localStorage: nada que migrar.
        }
        const remote = await api.get<PensumProgress>("/pensum");
        if (Object.keys(local.courses).length > 0 && Object.keys(remote.courses).length === 0) {
          setProgress(await api.post<PensumProgress>("/pensum", local));
          toast({
            title: "Pensum migrado",
            description: "Lo que tenías en este navegador quedó guardado en tu cuenta.",
          });
        } else {
          setProgress(remote);
        }
        try {
          localStorage.removeItem(STORAGE_KEY);
        } catch {
          // idem
        }
      } catch (e) {
        toast({ variant: "destructive", title: "No se pudo cargar el pensum", description: errorMessage(e) });
        setFailed(true);
      } finally {
        setLoaded(true);
      }
    })();
  }, [attempt]);

  // Escrituras de una misma materia, en orden: si no, un cambio viejo podría
  // llegar después de uno nuevo y quedar guardado.
  const queues = React.useRef(new Map<string, Promise<unknown>>());
  const enqueue = React.useCallback((key: string, send: () => Promise<unknown>) => {
    const next = (queues.current.get(key) ?? Promise.resolve()).catch(() => undefined).then(send);
    queues.current.set(key, next);
    return next;
  }, []);

  const fail = React.useCallback(
    (e: unknown) => {
      toast({ variant: "destructive", title: "No se pudo guardar", description: errorMessage(e) });
      reload().catch(() => undefined);
    },
    [reload]
  );

  const saveCourse = React.useCallback(
    (key: string, course: TakenCourse) => {
      setProgress((p) => ({ ...p, courses: { ...p.courses, [key]: course } }));
      enqueue(key, () => api.put(`/pensum/courses/${encodeURIComponent(key)}`, course)).catch(fail);
    },
    [enqueue, fail]
  );

  const removeCourse = React.useCallback(
    (key: string) => {
      setProgress((p) => {
        const { [key]: _removed, ...rest } = p.courses;
        return { ...p, courses: rest };
      });
      enqueue(key, () => api.delete(`/pensum/courses/${encodeURIComponent(key)}`)).catch(fail);
    },
    [enqueue, fail]
  );

  const setRoute = React.useCallback(
    (route: string) => {
      setProgress((p) => ({ ...p, route }));
      enqueue("__route", () => api.put("/pensum", { route })).catch(fail);
    },
    [enqueue, fail]
  );

  return { progress, loaded, failed, retry, saveCourse, removeCourse, setRoute };
}

const TABS = ["malla", "semestres", "plan", "calculadora"] as const;

export function PensumClient() {
  const [tab, setTab] = useUrlTab(TABS, "malla");
  const { progress, loaded, failed, retry, saveCourse, removeCourse, setRoute } = useProgress();
  const [editing, setEditing] = React.useState<PensumSlot | null>(null);
  const [presetName, setPresetName] = React.useState<string | null>(null);
  const [dragging, setDragging] = React.useState<PensumElective | null>(null);
  const sensors = usePensumSensors();
  const summary = React.useMemo(() => summarize(progress), [progress]);

  const close = () => {
    setEditing(null);
    setPresetName(null);
  };
  const save = (key: string, course: TakenCourse) => {
    saveCourse(key, course);
    close();
  };
  const remove = (key: string) => {
    removeCourse(key);
    close();
  };

  const moveCourse = (key: string, period: number) => {
    const course = progress.courses[key];
    if (course) saveCourse(key, { ...course, period });
  };

  const onDragStart = ({ active }: DragStartEvent) =>
    setDragging((active.data.current?.elective as PensumElective | undefined) ?? null);

  /** Electiva soltada en una casilla vacía → diálogo para decir si ya la viste o la verás. */
  const onDragEnd = ({ active, over }: DragEndEvent) => {
    setDragging(null);
    const elective = active.data.current?.elective as PensumElective | undefined;
    const slot = over && PENSUM_SLOTS.find((s) => s.key === over.id);
    if (!elective || !slot || progress.courses[slot.key] || !electiveFits(elective, slot.key)) return;
    setPresetName(elective.name);
    setEditing(slot);
  };

  // Lo nuevo se sugiere en el semestre que estás cursando (o el siguiente al último).
  const cursando = Object.values(progress.courses).filter((c) => c.status === "cursando");
  const lastPeriod = summary.periods.at(-1);
  const suggestedPeriod = cursando.length
    ? Math.max(...cursando.map((c) => c.period))
    : lastPeriod
      ? lastPeriod.period + 1
      : null;

  const pct = (summary.approvedCredits / TOTAL_CREDITS) * 100;

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Figure
          label="Promedio acumulado"
          value={formatAvg(summary.average)}
          className={gradeTone(summary.average)}
        />
        <Figure
          label={lastPeriod ? `Promedio semestre ${lastPeriod.period}` : "Promedio del semestre"}
          value={formatAvg(lastPeriod?.average ?? null)}
          className={gradeTone(lastPeriod?.average ?? null)}
          sub={lastPeriod?.inProgress ? `${lastPeriod.inProgress} en curso` : undefined}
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
          <Select value={progress.route} onValueChange={setRoute} disabled={!loaded || failed}>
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

      {failed ? (
        <ErrorState title="No se pudo cargar tu pensum" onRetry={retry} />
      ) : (
        <Tabs value={tab} onValueChange={setTab}>
          <TabsList>
            <TabsTrigger value="malla">Malla</TabsTrigger>
            <TabsTrigger value="semestres">Por semestre</TabsTrigger>
            <TabsTrigger value="plan">Mi plan</TabsTrigger>
            <TabsTrigger value="calculadora">Calculadora</TabsTrigger>
          </TabsList>

          <TabsContent value="malla" className="mt-4">
            <p className="mb-3 text-sm text-text-2">
              Toca una materia para marcar si ya la viste (con su nota), si la estás viendo (con
              notas por corte) o si quieres verla. Las electivas se arrastran desde abajo.
            </p>
            {loaded ? (
              <DndContext
                sensors={sensors}
                onDragStart={onDragStart}
                onDragEnd={onDragEnd}
                onDragCancel={() => setDragging(null)}
              >
                <div className="space-y-6">
                  <PensumGrid progress={progress} onOpen={setEditing} />
                  <PensumElectives progress={progress} />
                </div>
                <DragOverlay>
                  {dragging && (
                    <div className="rounded-md border border-accent bg-surface px-3 py-2 text-sm text-text shadow-lg">
                      {dragging.name}
                    </div>
                  )}
                </DragOverlay>
              </DndContext>
            ) : (
              <Skeleton className="h-96 w-full" />
            )}
          </TabsContent>

          <TabsContent value="semestres" className="mt-4">
            <PensumSemesters progress={progress} onOpen={setEditing} onMove={moveCourse} />
          </TabsContent>

          <TabsContent value="plan" className="mt-4">
            <PensumPlanner progress={progress} onOpen={setEditing} />
          </TabsContent>

          <TabsContent value="calculadora" className="mt-4">
            <PensumCalculators progress={progress} />
          </TabsContent>
        </Tabs>
      )}

      <CourseDialog
        slot={editing}
        route={progress.route}
        current={editing ? progress.courses[editing.key] : undefined}
        suggestedPeriod={suggestedPeriod}
        presetName={presetName}
        onClose={close}
        onSave={save}
        onRemove={remove}
      />
    </div>
  );
}
