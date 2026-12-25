"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ChevronDown, Dumbbell, MoreVertical, Pencil, Play, Plus, Trash2 } from "lucide-react";
import {
  Button,
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
  EmptyState,
  Skeleton,
  toast,
} from "@/components/ui";
import { api, ApiClientError } from "@/lib/api";
import { cn } from "@/lib/utils";
import { RoutineDialog } from "@/components/modules/gym/RoutineDialog";
import {
  EXERCISE_TYPE_LABEL,
  formatDate,
  todayKey,
  type Routine,
  type WorkoutDetail,
  type WorkoutSummary,
} from "@/components/modules/gym/types";

export interface RoutinesTabProps {
  routines: Routine[];
  loading: boolean;
  onChanged: () => void;
}

export function RoutinesTab({ routines, loading, onChanged }: RoutinesTabProps) {
  const router = useRouter();
  const [expanded, setExpanded] = React.useState<number | null>(null);
  const [dialogOpen, setDialogOpen] = React.useState(false);
  const [editing, setEditing] = React.useState<Routine | null>(null);
  const [pendingDelete, setPendingDelete] = React.useState<Routine | null>(null);
  const [starting, setStarting] = React.useState<number | null>(null);
  const [deleting, setDeleting] = React.useState(false);
  const [inProgress, setInProgress] = React.useState<WorkoutSummary | null>(null);

  // Un entreno sin terminar es lo más urgente: se ofrece retomarlo arriba.
  // Es un atajo: si falla, el historial sigue mostrándolo (y avisa del error).
  React.useEffect(() => {
    let active = true;
    (async () => {
      try {
        const recent = await api.get<WorkoutSummary[]>("/gym/workouts?limit=10");
        if (active) setInProgress(recent?.find((workout) => !workout.finishedAt) ?? null);
      } catch {
        if (active) setInProgress(null);
      }
    })();
    return () => {
      active = false;
    };
  }, [routines]);

  function openNew() {
    setEditing(null);
    setDialogOpen(true);
  }

  function openEdit(routine: Routine) {
    setEditing(routine);
    setDialogOpen(true);
  }

  async function startWorkout(routine: Routine) {
    setStarting(routine.id);
    try {
      const workout = await api.post<WorkoutDetail>("/gym/workouts", {
        routineId: routine.id,
        date: todayKey(),
      });
      router.push(`/gym/workout/${workout.id}`);
    } catch (error) {
      setStarting(null);
      toast({
        variant: "destructive",
        title: "No se pudo iniciar el entreno",
        description:
          error instanceof ApiClientError ? error.message : "Intenta de nuevo",
      });
    }
  }

  async function confirmDelete() {
    if (!pendingDelete) return;
    setDeleting(true);
    try {
      await api.delete(`/gym/routines/${pendingDelete.id}`);
      toast({ title: "Rutina eliminada", description: pendingDelete.name });
      setPendingDelete(null);
      onChanged();
    } catch (error) {
      toast({
        variant: "destructive",
        title: "No se pudo eliminar la rutina",
        description:
          error instanceof ApiClientError ? error.message : "Intenta de nuevo",
      });
    } finally {
      setDeleting(false);
    }
  }

  return (
    <div className="space-y-3">
      {inProgress ? (
        <div className="flex flex-col gap-3 rounded-lg border border-warning/40 bg-surface p-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="min-w-0">
            <p className="truncate text-sm font-medium text-text">
              Entreno en curso: {inProgress.routineName}
            </p>
            <p className="mt-0.5 text-xs text-text-2">
              {formatDate(inProgress.date)} · {inProgress.setCount}{" "}
              {inProgress.setCount === 1 ? "serie" : "series"}
            </p>
          </div>
          <Button asChild size="lg" className="w-full shrink-0 sm:w-auto">
            <Link href={`/gym/workout/${inProgress.id}`}>
              <Play />
              Continuar entreno
            </Link>
          </Button>
        </div>
      ) : null}

      {loading ? (
        <div className="grid gap-3 sm:grid-cols-2">
          {[0, 1, 2, 3].map((key) => (
            <Skeleton key={key} className="h-32 w-full" />
          ))}
        </div>
      ) : routines.length === 0 ? (
        <EmptyState
          icon={Dumbbell}
          title="Todavía no tienes rutinas"
          description="Una rutina es tu lista de ejercicios. Créala una vez y úsala en cada entreno."
          action={
            <Button onClick={openNew}>
              <Plus />
              Crear rutina
            </Button>
          }
        />
      ) : (
        <>
          <ul className="grid items-start gap-3 sm:grid-cols-2">
            {routines.map((routine) => {
              const open = expanded === routine.id;
              const empty = routine.exercises.length === 0;
              return (
                <li
                  key={routine.id}
                  className="flex min-w-0 flex-col gap-3 rounded-lg border border-border bg-surface p-4"
                >
                  <div className="flex items-start gap-2">
                    <div className="min-w-0 flex-1">
                      <h3 className="line-clamp-2 break-words text-base font-medium text-text">
                        {routine.name}
                      </h3>
                      <p className="mt-0.5 text-xs text-text-3">
                        {routine.exerciseCount}{" "}
                        {routine.exerciseCount === 1 ? "ejercicio" : "ejercicios"}
                        {routine.workoutCount > 0
                          ? ` · ${routine.workoutCount} ${
                              routine.workoutCount === 1 ? "entreno" : "entrenos"
                            }`
                          : null}
                      </p>
                    </div>

                    <DropdownMenu modal={false}>
                      <DropdownMenuTrigger asChild>
                        <Button
                          variant="ghost"
                          size="icon-sm"
                          className="shrink-0"
                          aria-label={`Opciones de ${routine.name}`}
                        >
                          <MoreVertical />
                        </Button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end">
                        <DropdownMenuItem className="min-h-10" onSelect={() => openEdit(routine)}>
                          <Pencil />
                          Editar rutina
                        </DropdownMenuItem>
                        <DropdownMenuItem
                          className="min-h-10 text-danger"
                          onSelect={() => setPendingDelete(routine)}
                        >
                          <Trash2 />
                          Eliminar rutina
                        </DropdownMenuItem>
                      </DropdownMenuContent>
                    </DropdownMenu>
                  </div>

                  {empty ? null : open ? (
                    <ol className="space-y-1.5">
                      {routine.exercises.map((exercise, index) => (
                        <li key={exercise.id} className="flex items-baseline gap-2 text-sm">
                          <span className="w-4 shrink-0 font-mono text-xs text-text-3">
                            {index + 1}
                          </span>
                          <span className="min-w-0 flex-1 break-words text-text">
                            {exercise.name}
                          </span>
                          <span className="shrink-0 text-xs text-text-3">
                            {EXERCISE_TYPE_LABEL[exercise.type]}
                          </span>
                        </li>
                      ))}
                    </ol>
                  ) : (
                    <p className="line-clamp-2 text-sm text-text-2">
                      {routine.exercises.map((exercise) => exercise.name).join(", ")}
                    </p>
                  )}

                  {empty ? (
                    <Button variant="secondary" size="lg" onClick={() => openEdit(routine)}>
                      <Plus />
                      Agregar ejercicios
                    </Button>
                  ) : (
                    <div className="flex items-center gap-2">
                      <Button
                        size="lg"
                        className="flex-1 px-4"
                        disabled={starting === routine.id}
                        onClick={() => startWorkout(routine)}
                      >
                        <Play />
                        {starting === routine.id ? "Iniciando..." : "Iniciar entreno"}
                      </Button>
                      <Button
                        variant="ghost"
                        size="lg"
                        className="shrink-0 px-3 text-xs"
                        aria-expanded={open}
                        aria-label={`${open ? "Ocultar" : "Ver"} ejercicios de ${routine.name}`}
                        onClick={() => setExpanded(open ? null : routine.id)}
                      >
                        {open ? "Ocultar" : "Ver"}
                        <ChevronDown
                          className={cn("transition-transform duration-150", open && "rotate-180")}
                        />
                      </Button>
                    </div>
                  )}
                </li>
              );
            })}
          </ul>

          <Button variant="outline" className="w-full sm:w-auto" onClick={openNew}>
            <Plus />
            Nueva rutina
          </Button>
        </>
      )}

      <RoutineDialog
        open={dialogOpen}
        onOpenChange={setDialogOpen}
        routine={editing}
        onSaved={() => onChanged()}
      />

      <Dialog
        open={pendingDelete !== null}
        onOpenChange={(open) => {
          if (!open) setPendingDelete(null);
        }}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="break-words">
              ¿Eliminar la rutina «{pendingDelete?.name}»?
            </DialogTitle>
            <DialogDescription>Esta acción no se puede deshacer.</DialogDescription>
          </DialogHeader>
          <DialogBody>
            <p className="text-sm text-text-2">
              {pendingDelete && pendingDelete.workoutCount > 0
                ? pendingDelete.workoutCount === 1
                  ? "También se borrará el entreno registrado con ella."
                  : `También se borrarán los ${pendingDelete.workoutCount} entrenos registrados con ella.`
                : "No tiene entrenos registrados."}
            </p>
          </DialogBody>
          <DialogFooter>
            <Button
              variant="ghost"
              onClick={() => setPendingDelete(null)}
              disabled={deleting}
            >
              Cancelar
            </Button>
            <Button variant="danger" onClick={confirmDelete} disabled={deleting}>
              {deleting ? "Eliminando..." : "Eliminar rutina"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
