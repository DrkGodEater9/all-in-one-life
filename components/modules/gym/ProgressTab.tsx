"use client";

import * as React from "react";
import { Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { LineChart as LineChartIcon, TrendingUp } from "lucide-react";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  EmptyState,
  Label,
  Progress,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Skeleton,
  Stat,
  toast,
} from "@/components/ui";
import { api, ApiClientError } from "@/lib/api";
import { axisProps, lineProps, tooltipProps } from "@/components/modules/gym/chart-theme";
import {
  formatAmount,
  formatDate,
  formatDateShort,
  formatDuration,
  formatKg,
  formatMonth,
  type ExerciseOption,
  type ExerciseRecords,
  type ExerciseSession,
  type ExerciseType,
  type Streak,
} from "@/components/modules/gym/types";
import { ErrorState } from "@/components/ui/error-state";

export function ProgressTab() {
  const [exercises, setExercises] = React.useState<ExerciseOption[]>([]);
  const [selected, setSelected] = React.useState<string>("");
  const [sessions, setSessions] = React.useState<ExerciseSession[]>([]);
  const [records, setRecords] = React.useState<ExerciseRecords | null>(null);
  const [streak, setStreak] = React.useState<Streak | null>(null);
  const [loadingList, setLoadingList] = React.useState(true);
  const [loadingExercise, setLoadingExercise] = React.useState(false);
  const [failed, setFailed] = React.useState(false);
  const [exerciseFailed, setExerciseFailed] = React.useState(false);
  const [attempt, setAttempt] = React.useState(0);
  const [exerciseAttempt, setExerciseAttempt] = React.useState(0);

  React.useEffect(() => {
    let active = true;
    setLoadingList(true);
    setFailed(false);
    (async () => {
      try {
        const [options, streakData] = await Promise.all([
          api.get<ExerciseOption[]>("/gym/exercises"),
          // Mes local del cliente explícito, no el default del servidor
          // (mismo motivo que nutrition/streak: evita el corrimiento de un
          // día cerca de fin de mes en husos negativos como Bogotá).
          api.get<Streak>(
            `/gym/streak?month=${new Date().getFullYear()}-${String(new Date().getMonth() + 1).padStart(2, "0")}`
          ),
        ]);
        if (!active) return;
        setExercises(options);
        setStreak(streakData);
        const first = options.find((option) => option.logged) ?? options[0];
        if (first) setSelected(first.name);
      } catch (error) {
        if (active) {
          setFailed(true);
          toast({
            variant: "destructive",
            title: "No se pudo cargar el progreso",
            description:
              error instanceof ApiClientError ? error.message : "Intenta de nuevo",
          });
        }
      } finally {
        if (active) setLoadingList(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [attempt]);

  React.useEffect(() => {
    if (!selected) return;
    let active = true;
    setLoadingExercise(true);
    setExerciseFailed(false);
    (async () => {
      const encoded = encodeURIComponent(selected);
      try {
        const [history, record] = await Promise.all([
          api.get<ExerciseSession[]>(`/gym/exercise/${encoded}/history`),
          api.get<ExerciseRecords>(`/gym/exercise/${encoded}/record`),
        ]);
        if (!active) return;
        setSessions(history);
        setRecords(record);
      } catch (error) {
        if (active) {
          setExerciseFailed(true);
          toast({
            variant: "destructive",
            title: "No se pudo cargar el ejercicio",
            description:
              error instanceof ApiClientError ? error.message : "Intenta de nuevo",
          });
        }
      } finally {
        if (active) setLoadingExercise(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [selected, exerciseAttempt]);

  const type: ExerciseType =
    exercises.find((exercise) => exercise.name === selected)?.type ?? "weight";

  if (loadingList) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-10 w-full sm:w-72" />
        <Skeleton className="h-24 w-full" />
        <Skeleton className="h-64 w-full" />
      </div>
    );
  }

  if (failed) {
    return (
      <ErrorState title="No se pudo cargar el progreso" onRetry={() => setAttempt((n) => n + 1)} />
    );
  }

  return (
    <div className="space-y-4">
      {exercises.length === 0 ? (
        <EmptyState
          icon={TrendingUp}
          title="Sin datos de progreso"
          description="Crea una rutina y registra un entreno para ver tu evolución."
        />
      ) : (
        <>
          <div className="space-y-1.5 sm:max-w-xs">
            <Label htmlFor="progress-exercise">Ejercicio</Label>
            <Select value={selected} onValueChange={setSelected}>
              <SelectTrigger id="progress-exercise" className="h-11 w-full">
                <SelectValue placeholder="Elige un ejercicio" />
              </SelectTrigger>
              <SelectContent className="max-w-[calc(100vw-2rem)]">
                {exercises.map((exercise) => (
                  <SelectItem key={exercise.name} value={exercise.name}>
                    {exercise.name}
                    {exercise.logged ? "" : " (sin series)"}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          {exerciseFailed ? (
            <ErrorState
              title="No se pudo cargar el ejercicio"
              onRetry={() => setExerciseAttempt((n) => n + 1)}
            />
          ) : loadingExercise || !records ? (
            <>
              <Skeleton className="h-24 w-full" />
              <Skeleton className="h-64 w-full" />
            </>
          ) : sessions.length === 0 ? (
            <EmptyState
              icon={LineChartIcon}
              title={`Aún no registras series de ${selected}`}
              description="Anota una serie en un entreno y verás aquí tus marcas y la gráfica."
            />
          ) : (
            <ExerciseProgress type={type} sessions={sessions} records={records} />
          )}
        </>
      )}

      {streak ? <MonthSummary streak={streak} /> : null}
    </div>
  );
}

/** Marcas y gráfica según el tipo: kg, repeticiones o distancia/tiempo. */
function ExerciseProgress({
  type,
  sessions,
  records,
}: {
  type: ExerciseType;
  sessions: ExerciseSession[];
  records: ExerciseRecords;
}) {
  const hasDistance = sessions.some((session) => session.totalDistanceKm > 0);

  const chart =
    type === "bodyweight"
      ? {
          title: "Repeticiones por sesión",
          name: "Reps",
          unit: "",
          value: (session: ExerciseSession) => session.totalReps,
        }
      : type === "cardio"
        ? hasDistance
          ? {
              title: "Distancia por sesión",
              name: "Distancia",
              unit: " km",
              value: (session: ExerciseSession) => session.totalDistanceKm,
            }
          : {
              title: "Minutos por sesión",
              name: "Tiempo",
              unit: " min",
              value: (session: ExerciseSession) => Math.round(session.totalDurationSecs / 60),
            }
        : {
            title: "Peso máximo por sesión",
            name: "Peso máx.",
            unit: " kg",
            value: (session: ExerciseSession) => session.maxWeightKg,
          };

  const data = sessions
    .map((session) => ({ label: formatDateShort(session.date), valor: chart.value(session) }))
    .filter((point) => point.valor !== null);

  const record = (label: string, value: string | null, date?: string) => (
    <Stat
      key={label}
      label={label}
      valueClassName="break-words font-mono text-xl tabular-nums sm:text-3xl"
      value={value ?? "—"}
      sub={date ? formatDate(date) : value === null ? "Sin registro" : undefined}
    />
  );

  const { bestWeight, bestVolume, bestReps } = records;
  const longest = Math.max(...sessions.map((session) => session.totalDurationSecs));
  const farthest = Math.max(...sessions.map((session) => session.totalDistanceKm));

  return (
    <>
      <Card>
        <CardHeader>
          <CardTitle>Récords personales</CardTitle>
        </CardHeader>
        <CardContent className="grid grid-cols-2 gap-4">
          {type === "cardio" ? (
            <>
              {record("Sesión más larga", longest > 0 ? formatDuration(longest) : null)}
              {record("Mayor distancia", farthest > 0 ? `${formatAmount(farthest, 2)} km` : null)}
            </>
          ) : type === "bodyweight" ? (
            <>
              {record("Mejor serie", bestReps ? `${bestReps.value} reps` : null, bestReps?.date)}
              {record("Sesiones", String(records.sessionCount))}
            </>
          ) : (
            <>
              {record(
                "Mejor peso",
                bestWeight ? `${formatKg(bestWeight.value)} kg` : null,
                bestWeight?.date
              )}
              {record(
                "Mejor volumen",
                bestVolume ? `${formatAmount(bestVolume.value)} kg` : null,
                bestVolume?.date
              )}
            </>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>{chart.title}</CardTitle>
        </CardHeader>
        <CardContent>
          {data.length === 0 ? (
            <EmptyState
              icon={LineChartIcon}
              title="Sin series con peso registradas"
              description="Registra series de este ejercicio para ver la gráfica."
            />
          ) : (
            <div className="h-56 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={data} margin={{ top: 8, right: 8, bottom: 0, left: 0 }}>
                  <XAxis dataKey="label" {...axisProps} />
                  <YAxis width={60} unit={chart.unit} {...axisProps} />
                  <Tooltip {...tooltipProps} />
                  <Line type="monotone" dataKey="valor" name={chart.name} {...lineProps} />
                </LineChart>
              </ResponsiveContainer>
            </div>
          )}
        </CardContent>
      </Card>
    </>
  );
}

function MonthSummary({ streak }: { streak: Streak }) {
  const pct =
    streak.daysInMonth > 0 ? Math.round((streak.daysTrained / streak.daysInMonth) * 100) : 0;

  return (
    <div className="space-y-2 rounded-lg border border-border bg-surface p-4">
      <p className="text-sm text-text">
        {formatMonth(streak.month)}: entrenaste {streak.daysTrained}{" "}
        {streak.daysTrained === 1 ? "día" : "días"}
        <span className="text-text-3"> de {streak.daysInMonth}</span>
      </p>
      <Progress value={pct} aria-label="Días entrenados este mes" />
    </div>
  );
}
