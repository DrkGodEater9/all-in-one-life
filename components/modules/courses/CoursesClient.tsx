"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { GraduationCap, KeyRound, Plus } from "lucide-react";
import { api, ApiClientError } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { Progress } from "@/components/ui/progress";
import { Skeleton } from "@/components/ui/skeleton";
import { toast } from "@/components/ui/use-toast";
import { CourseFormDialog } from "./CourseFormDialog";
import { errorDescription, type CourseFormValues, type CourseSummary } from "./types";

export function CoursesClient() {
  const [courses, setCourses] = useState<CourseSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);

  useEffect(() => {
    let cancelled = false;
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
  }, []);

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

  return (
    <div className="space-y-5">
      <div className="flex justify-end">
        <Button onClick={() => setCreating(true)}>
          <Plus className="h-4 w-4" /> Nuevo curso
        </Button>
      </div>

      {loading ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {Array.from({ length: 3 }).map((_, i) => (
            <Skeleton key={i} className="h-56 rounded-lg" />
          ))}
        </div>
      ) : loadError ? (
        <EmptyState icon={GraduationCap} title="No se pudieron cargar los cursos" description={loadError} />
      ) : courses.length === 0 ? (
        <EmptyState
          icon={GraduationCap}
          title="Sin cursos todavía"
          description="Crea tu primer curso o beca y ve armando sus grupos."
        />
      ) : (
        <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {courses.map((c) => (
            <li key={c.id} className="min-w-0">
              <Link
                href={`/courses/${c.id}`}
                className="flex h-full flex-col overflow-hidden rounded-lg border border-border bg-surface transition-colors hover:border-accent/50"
              >
                <div className="relative aspect-[16/9] w-full bg-surface-2">
                  {c.imageUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={c.imageUrl} alt="" className="h-full w-full object-cover" />
                  ) : (
                    <div className="flex h-full items-center justify-center text-text-3">
                      <GraduationCap className="h-8 w-8" strokeWidth={1.5} />
                    </div>
                  )}
                  {c.hasCredentials ? (
                    <span
                      className="absolute right-2 top-2 rounded-full bg-surface/90 p-1.5 text-text-2"
                      title="Tiene credenciales guardadas"
                    >
                      <KeyRound className="h-3.5 w-3.5" />
                    </span>
                  ) : null}
                </div>
                <div className="flex flex-1 flex-col gap-3 p-4">
                  <div className="min-w-0">
                    <h3 className="break-words text-lg leading-tight text-text">{c.name}</h3>
                    {c.description ? (
                      <p className="mt-1 line-clamp-2 text-sm text-text-2">{c.description}</p>
                    ) : null}
                  </div>
                  <div className="mt-auto space-y-1.5">
                    <Progress value={c.progress.percent} />
                    <p className="text-xs text-text-2">
                      {c.progress.percent}% · {c.progress.done} de {c.progress.total} completados
                    </p>
                  </div>
                </div>
              </Link>
            </li>
          ))}
        </ul>
      )}

      <CourseFormDialog open={creating} onOpenChange={setCreating} onSubmit={handleCreate} />
    </div>
  );
}
