"use client";

import { useCallback, useEffect, useState } from "react";
import { GraduationCap, KeyRound, Plus } from "lucide-react";
import { api, ApiClientError } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { Progress } from "@/components/ui/progress";
import { Skeleton } from "@/components/ui/skeleton";
import { toast } from "@/components/ui/use-toast";
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { CourseDetailClient } from "./CourseDetailClient";
import { CourseFormDialog } from "./CourseFormDialog";
import { errorDescription, type CourseFormValues, type CourseSummary } from "./types";
import { ErrorState } from "@/components/ui/error-state";
import { cn } from "@/lib/utils";

function CourseCard({
  course: c,
  tall,
  onOpen,
}: {
  course: CourseSummary;
  /** Alguna tarjeta de la sección tiene portada: todas reservan el mismo alto. */
  tall: boolean;
  onOpen: () => void;
}) {
  const { done, total, percent } = c.progress;
  return (
    <button
      type="button"
      onClick={onOpen}
      className="flex h-full w-full overflow-hidden rounded-lg border border-border bg-surface text-left transition-colors hover:border-accent/50 sm:flex-col"
    >
      {/* Celular: miniatura al costado. Pantallas anchas: portada arriba. */}
      <div
        className={cn(
          "relative w-20 shrink-0 bg-surface-2 sm:w-full",
          tall ? "sm:aspect-[16/9]" : "sm:h-20"
        )}
      >
        {c.imageUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={c.imageUrl} alt="" className="absolute inset-0 h-full w-full object-cover" />
        ) : (
          <div className="flex h-full items-center justify-center text-text-3">
            <GraduationCap className="h-7 w-7" strokeWidth={1.5} />
          </div>
        )}
      </div>
      <div className="flex min-w-0 flex-1 flex-col gap-2 p-3 sm:p-4">
        <div className="min-w-0">
          <h3 className="line-clamp-2 break-words text-base leading-tight text-text sm:text-lg">{c.name}</h3>
          {c.description ? (
            <p className="mt-1 line-clamp-1 text-sm text-text-2 sm:line-clamp-2">{c.description}</p>
          ) : null}
        </div>
        <div className="mt-auto space-y-1.5">
          {total > 0 && done < total ? <Progress value={percent} aria-label="Avance" /> : null}
          <p className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-xs text-text-2">
            <span>
              {total === 0
                ? "Sin contenido todavía"
                : done === total
                  ? `Completado · ${done} de ${total}`
                  : `${done} de ${total} · ${percent}%`}
            </span>
            {c.hasCredentials ? (
              <span className="inline-flex items-center gap-1 text-text-3">
                <KeyRound className="h-3 w-3" aria-hidden /> Con datos de acceso
              </span>
            ) : null}
          </p>
        </div>
      </div>
    </button>
  );
}

export function CoursesClient({ initialOpenId = null }: { initialOpenId?: number | null }) {
  const [courses, setCourses] = useState<CourseSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [creating, setCreating] = useState(false);
  const [openId, setOpenId] = useState<number | null>(initialOpenId);
  const openCourse = courses.find((c) => c.id === openId) ?? null;

  /** Refresca la grilla (avance, credenciales) tras cambios dentro del modal. */
  const refresh = useCallback(async () => {
    try {
      setCourses(await api.get<CourseSummary[]>("/courses"));
    } catch {
      // La grilla anterior se mantiene.
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setLoadError(null);
    api
      .get<CourseSummary[]>("/courses")
      .then((data) => {
        if (!cancelled) setCourses(data);
      })
      .catch((e: unknown) => {
        if (!cancelled)
          setLoadError(e instanceof ApiClientError ? e.message : "No se pudieron cargar los cursos");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [attempt]);

  async function handleCreate(values: CourseFormValues) {
    try {
      await api.post("/courses", values);
      setCourses(await api.get<CourseSummary[]>("/courses"));
      toast({ title: "Curso creado", description: values.name });
    } catch (e) {
      toast({
        variant: "destructive",
        title: "No se pudo crear el curso",
        description: errorDescription(e),
      });
      throw e;
    }
  }

  // Lo que se está estudiando primero (empezados antes que sin empezar); lo terminado, aparte.
  const isComplete = (c: CourseSummary) => c.progress.total > 0 && c.progress.done === c.progress.total;
  const active = courses
    .filter((c) => !isComplete(c))
    .sort((a, b) => Number(b.progress.done > 0) - Number(a.progress.done > 0));
  const completed = courses.filter(isComplete);
  const sections = [
    { title: "En curso", items: active },
    { title: "Completados", items: completed },
  ].filter((s) => s.items.length > 0);
  const firstUse = !loading && !loadError && courses.length === 0;

  const newButton = (
    <Button className="w-full sm:w-auto" onClick={() => setCreating(true)}>
      <Plus className="h-4 w-4" /> Nuevo curso
    </Button>
  );

  return (
    <div className="space-y-5">
      {firstUse ? null : <div className="flex justify-end">{newButton}</div>}

      {loading ? (
        <div className="grid gap-3 sm:grid-cols-2 sm:gap-4 lg:grid-cols-3">
          {Array.from({ length: 3 }).map((_, i) => (
            <Skeleton key={i} className="h-28 rounded-lg sm:h-56" />
          ))}
        </div>
      ) : loadError ? (
        <ErrorState title="No se pudieron cargar los cursos" description={loadError} onRetry={() => setAttempt((n) => n + 1)} />
      ) : firstUse ? (
        <EmptyState
          icon={GraduationCap}
          title="Sin cursos todavía"
          description="Guarda aquí cada curso o beca: su contenido, tu avance y los datos para entrar."
          action={newButton}
        />
      ) : (
        sections.map((section) => (
          <section key={section.title} className="space-y-3">
            <h2 className={sections.length > 1 ? "text-sm font-medium text-text-2" : "sr-only"}>
              {section.title} ({section.items.length})
            </h2>
            <ul className="grid gap-3 sm:grid-cols-2 sm:gap-4 lg:grid-cols-3">
              {section.items.map((c) => (
                <li key={c.id} className="min-w-0">
                  <CourseCard
                    course={c}
                    tall={section.items.some((i) => Boolean(i.imageUrl))}
                    onOpen={() => setOpenId(c.id)}
                  />
                </li>
              ))}
            </ul>
          </section>
        ))
      )}

      <Dialog open={openId !== null} onOpenChange={(o) => !o && setOpenId(null)}>
        {/* Celular: pantalla completa. */}
        <DialogContent
          className="h-[100dvh] max-h-[100dvh] w-full max-w-4xl rounded-none border-0 pt-[env(safe-area-inset-top)] sm:h-[92dvh] sm:max-h-[92dvh] sm:w-[calc(100%-2rem)] sm:rounded-lg sm:border sm:pt-0 [&>button:last-child]:top-[max(0.75rem,env(safe-area-inset-top))] sm:[&>button:last-child]:top-3"
          onEscapeKeyDown={(e) => {
            // Escape dentro de un campo en edición cancela el campo, no cierra el curso.
            if (document.activeElement?.hasAttribute("data-inline-edit")) e.preventDefault();
          }}
        >
          <DialogHeader>
            <DialogTitle className="break-words pr-4 text-base sm:text-lg">{openCourse?.name ?? "Curso"}</DialogTitle>
            <DialogDescription className="sr-only">Contenido y avance del curso</DialogDescription>
          </DialogHeader>
          <DialogBody className="px-3 sm:px-5">
            {openId !== null ? (
              <CourseDetailClient
                key={openId}
                courseId={openId}
                embedded
                onChanged={() => void refresh()}
                onClose={() => setOpenId(null)}
              />
            ) : null}
          </DialogBody>
        </DialogContent>
      </Dialog>

      <CourseFormDialog open={creating} onOpenChange={setCreating} onSubmit={handleCreate} />
    </div>
  );
}
