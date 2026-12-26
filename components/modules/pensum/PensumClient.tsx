"use client";

import * as React from "react";
import { DndContext, DragOverlay, type DragEndEvent, type DragStartEvent } from "@dnd-kit/core";
import {
  Card,
  CardContent,
  Label,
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
  ToastAction,
  toast,
} from "@/components/ui";
import { api, ApiClientError } from "@/lib/api";
import { cn } from "@/lib/utils";
import {
  ELECTIVE_SLOT_KEYS,
  MAX_GRADE,
  MAX_PERIOD,
  PASSING_GRADE,
  PENSUM_ROUTES,
  PENSUM_SLOTS,
  TOTAL_CREDITS,
  electiveFits,
  resolveSlot,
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
  cutsStatus,
  formatAvg,
  parseProgress,
  summarize,
  takenRows,
  type CourseStatus,
  type PensumProgress,
  type Summary,
  type TakenCourse,
} from "./utils";
import { useUrlTab } from "@/lib/use-url-tab";
import { ErrorState } from "@/components/ui/error-state";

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

/** Lo primero que se mira: cómo va el promedio y cuánto falta de carrera. */
function SummaryCard({
  summary,
  route,
  onRoute,
}: {
  summary: Summary;
  route: string;
  onRoute: (route: string) => void;
}) {
  // El semestre en curso aún no tiene promedio: se muestra el último que sí.
  const last = summary.periods.filter((p) => p.average !== null).at(-1);
  const pct = Math.round((summary.approvedCredits / TOTAL_CREDITS) * 100);
  return (
    <Card>
      <CardContent className="space-y-4 pt-4">
        <div className="flex flex-col gap-4 md:flex-row md:items-end md:gap-8">
          <div className="shrink-0">
            <p className="text-xs text-text-2">Promedio acumulado</p>
            <p className={cn("font-mono text-4xl tabular-nums", gradeTone(summary.average))}>
              {formatAvg(summary.average)}
            </p>
          </div>
          <div className="min-w-0 flex-1 space-y-1.5">
            <p className="flex flex-wrap items-baseline justify-between gap-x-3 text-sm text-text">
              <span>
                <span className="font-mono tabular-nums">
                  {summary.approvedCredits}/{TOTAL_CREDITS}
                </span>{" "}
                créditos aprobados
              </span>
              <span className="text-text-2">{pct}% de la carrera</span>
            </p>
            <Progress value={pct} aria-label="Avance de la carrera" />
            <dl className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-text-2">
              {last && (
                <div className="flex gap-1">
                  <dt>Semestre {last.period}:</dt>
                  <dd className={cn("font-mono tabular-nums", gradeTone(last.average))}>
                    {formatAvg(last.average)}
                  </dd>
                </div>
              )}
              <div className="flex gap-1">
                <dt>En curso:</dt>
                <dd className="font-mono tabular-nums text-text">{summary.inProgressCredits} cr</dd>
              </div>
              {summary.failedCredits > 0 && (
                <div className="flex gap-1">
                  <dt>Perdidos:</dt>
                  <dd className="font-mono tabular-nums text-danger">{summary.failedCredits} cr</dd>
                </div>
              )}
            </dl>
          </div>
        </div>
        <div className="flex flex-col gap-1.5 border-t border-border pt-3 sm:flex-row sm:items-center sm:gap-3">
          <Label htmlFor="pensum-route" className="shrink-0 text-xs text-text-2">
            Ruta de formación (RF)
          </Label>
          <Select value={route} onValueChange={onRoute}>
            <SelectTrigger id="pensum-route" className="sm:w-[340px]">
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
        </div>
      </CardContent>
    </Card>
  );
}

/** Lo que se está cursando: el atajo más usado, para anotar la nota de cada corte. */
function CurrentCourses({ progress, onOpen }: { progress: PensumProgress; onOpen: (slot: PensumSlot) => void }) {
  const rows = takenRows(progress).filter((r) => r.course.status === "cursando");
  if (rows.length === 0) return null;
  return (
    <section aria-labelledby="pensum-current" className="mb-6 space-y-2">
      <h2 id="pensum-current" className="text-base font-medium text-text">
        Estás viendo
      </h2>
      <ul className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
        {rows.map(({ slot, course }) => {
          const cs = cutsStatus(course.cuts);
          const graded = course.cuts.some((c) => c.grade !== null);
          return (
            <li key={slot.key}>
              <button
                type="button"
                onClick={() => onOpen(slot)}
                className="flex h-full w-full flex-col rounded-md border border-border bg-surface p-3 text-left transition-colors hover:border-accent/60"
              >
                <span className="text-sm font-medium text-text">
                  {course.name ?? resolveSlot(slot, progress.route).name}
                </span>
                <span className="mt-1 text-xs text-text-2">
                  {!graded ? (
                    "Sin notas todavía · anota tu primer corte"
                  ) : (
                    <>
                      Llevas <span className="font-mono text-text">{cs.earned.toFixed(2)}</span>
                      {cs.neededToPass === null
                        ? cs.earned >= PASSING_GRADE
                          ? " · ya pasaste"
                          : " · no alcanzó 3.0"
                        : (cs.neededToPass <= 0
                          ? " · ya pasaste"
                          : cs.neededToPass > MAX_GRADE
                            ? " · ya no alcanza para 3.0"
                            : ` · necesitas ${cs.neededToPass.toFixed(2)} en lo que falta`)}
                    </>
                  )}
                </span>
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

interface Editing {
  slot: PensumSlot;
  /** Electiva elegida del banco. */
  name?: string;
  /** Se abre desde "Mi plan": por defecto, "Quiero verla". */
  status?: CourseStatus;
}

export function PensumClient() {
  const [tab, setTab] = useUrlTab(TABS, "malla");
  const { progress, loaded, failed, retry, saveCourse, removeCourse, setRoute } = useProgress();
  const [editing, setEditing] = React.useState<Editing | null>(null);
  const [dragging, setDragging] = React.useState<PensumElective | null>(null);
  const sensors = usePensumSensors();
  const summary = React.useMemo(() => summarize(progress), [progress]);

  const open = (slot: PensumSlot) => setEditing({ slot });
  const close = () => setEditing(null);
  const save = (key: string, course: TakenCourse) => {
    saveCourse(key, course);
    close();
  };
  const remove = (key: string) => {
    const previous = progress.courses[key];
    const slot = editing?.slot;
    removeCourse(key);
    close();
    if (!previous || !slot) return;
    toast({
      title: "Marca quitada",
      description: previous.name ?? resolveSlot(slot, progress.route).name,
      action: (
        <ToastAction altText="Deshacer" onClick={() => saveCourse(key, previous)}>
          Deshacer
        </ToastAction>
      ),
    });
  };

  const moveCourse = (key: string, period: number) => {
    const course = progress.courses[key];
    if (course) saveCourse(key, { ...course, period });
  };

  /** Sin arrastrar: la electiva va a la primera casilla libre donde cabe. */
  const freeSlotFor = (elective: PensumElective) => {
    const key = ELECTIVE_SLOT_KEYS[elective.kind].find((k) => !progress.courses[k]);
    return PENSUM_SLOTS.find((s) => s.key === key);
  };
  const addElective = (elective: PensumElective) => {
    const slot = freeSlotFor(elective);
    if (slot) setEditing({ slot, name: elective.name });
  };

  const onDragStart = ({ active }: DragStartEvent) =>
    setDragging((active.data.current?.elective as PensumElective | undefined) ?? null);

  /** Electiva soltada en una casilla vacía → diálogo para decir si ya la viste o la verás. */
  const onDragEnd = ({ active, over }: DragEndEvent) => {
    setDragging(null);
    const elective = active.data.current?.elective as PensumElective | undefined;
    const slot = over && PENSUM_SLOTS.find((s) => s.key === over.id);
    if (!elective || !slot || progress.courses[slot.key] || !electiveFits(elective, slot.key)) return;
    setEditing({ slot, name: elective.name });
  };

  // Lo nuevo se sugiere en el semestre que estás cursando (o el siguiente al último).
  const cursando = Object.values(progress.courses).filter((c) => c.status === "cursando");
  const lastPeriod = summary.periods.at(-1);
  const nextPeriod = Math.min((lastPeriod?.period ?? 0) + 1, MAX_PERIOD);
  const suggestedPeriod = cursando.length
    ? Math.max(...cursando.map((c) => c.period))
    : lastPeriod
      ? nextPeriod
      : null;

  if (failed) return <ErrorState title="No se pudo cargar tu pensum" onRetry={retry} />;

  if (!loaded) {
    return (
      <div className="space-y-5" aria-busy="true" aria-label="Cargando tu pensum">
        <Skeleton className="h-40 w-full" />
        <Skeleton className="h-96 w-full" />
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <SummaryCard summary={summary} route={progress.route} onRoute={setRoute} />

      <Tabs value={tab} onValueChange={setTab}>
        <TabsList className="flex w-full sm:inline-flex sm:w-auto">
          <TabsTrigger value="malla" className="flex-1 px-2 sm:px-3">Malla</TabsTrigger>
          <TabsTrigger value="semestres" className="flex-1 px-2 sm:px-3">Por semestre</TabsTrigger>
          <TabsTrigger value="plan" className="flex-1 px-2 sm:px-3">Mi plan</TabsTrigger>
          <TabsTrigger value="calculadora" className="flex-1 px-2 sm:px-3">Calculadora</TabsTrigger>
        </TabsList>

        <TabsContent value="malla" className="mt-4">
          <CurrentCourses progress={progress} onOpen={open} />
          <DndContext
            sensors={sensors}
            onDragStart={onDragStart}
            onDragEnd={onDragEnd}
            onDragCancel={() => setDragging(null)}
          >
            <div className="space-y-6">
              <PensumGrid progress={progress} onOpen={open} />
              <PensumElectives
                progress={progress}
                freeSlotFor={freeSlotFor}
                onAdd={addElective}
                onOpen={open}
              />
            </div>
            <DragOverlay>
              {dragging && (
                <div className="rounded-md border border-accent bg-surface px-3 py-2 text-sm text-text shadow-lg">
                  {dragging.name}
                </div>
              )}
            </DragOverlay>
          </DndContext>
        </TabsContent>

        <TabsContent value="semestres" className="mt-4">
          <PensumSemesters progress={progress} onOpen={open} onMove={moveCourse} onGoToMalla={() => setTab("malla")} />
        </TabsContent>

        <TabsContent value="plan" className="mt-4">
          <PensumPlanner
            progress={progress}
            onOpen={open}
            onPlan={(slot) => setEditing({ slot, status: "planeada" })}
            onGoToMalla={() => setTab("malla")}
          />
        </TabsContent>

        <TabsContent value="calculadora" className="mt-4">
          <PensumCalculators progress={progress} onGoToMalla={() => setTab("malla")} />
        </TabsContent>
      </Tabs>

      <CourseDialog
        slot={editing?.slot ?? null}
        route={progress.route}
        current={editing ? progress.courses[editing.slot.key] : undefined}
        // Lo que aún no has visto (desde "Mi plan" o el banco) va para el semestre que sigue.
        suggestedPeriod={editing?.status === "planeada" || editing?.name ? nextPeriod : suggestedPeriod}
        presetName={editing?.name ?? null}
        presetStatus={editing?.status}
        onClose={close}
        onSave={save}
        onRemove={remove}
      />
    </div>
  );
}
