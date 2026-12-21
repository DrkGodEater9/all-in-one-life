"use client";

import * as React from "react";
import { Check, ChevronLeft, ChevronRight, Pill, RotateCcw, SkipForward } from "lucide-react";
import { api } from "@/lib/api";
import { cn } from "@/lib/utils";
import { Badge, Button, EmptyState, Progress, Skeleton, toast } from "@/components/ui";
import { COLOR_HEX, FORM_LABEL, addDays } from "./schedule";
import { errorText, todayKey, type DoseStatus, type TodayDose, type TodayResponse, type UpcomingMed } from "./types";

function minutesNow() {
  const n = new Date();
  return n.getHours() * 60 + n.getMinutes();
}

function toMinutes(time: string) {
  const [h, m] = time.split(":").map(Number);
  return h * 60 + m;
}

function longDate(key: string) {
  const [y, m, d] = key.split("-").map(Number);
  return new Date(y, m - 1, d).toLocaleDateString("es", {
    weekday: "long",
    day: "numeric",
    month: "long",
  });
}

export function TodayTab({ reloadKey }: { reloadKey: number }) {
  const today = todayKey();
  const [date, setDate] = React.useState(today);
  const [doses, setDoses] = React.useState<TodayDose[]>([]);
  const [upcoming, setUpcoming] = React.useState<UpcomingMed[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [failed, setFailed] = React.useState(false);
  // Reloj para marcar como "atrasada" una toma de hoy cuya hora ya pasó.
  const [nowMin, setNowMin] = React.useState(() => minutesNow());

  React.useEffect(() => {
    const id = window.setInterval(() => setNowMin(minutesNow()), 60_000);
    return () => window.clearInterval(id);
  }, []);

  // `cancelled` evita que una respuesta lenta de otro día pise la actual.
  React.useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setFailed(false);
    api
      .get<TodayResponse>(`/medications/today?date=${date}`)
      .then((r) => {
        if (cancelled) return;
        setDoses(r.doses);
        setUpcoming(r.upcoming);
      })
      .catch((e: unknown) => {
        if (cancelled) return;
        setFailed(true);
        toast({ variant: "destructive", title: "No se pudo cargar", description: errorText(e) });
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [date, reloadKey]);

  async function mark(d: TodayDose, status: DoseStatus) {
    if (isFuture) return;
    const snapshot = doses;
    setDoses((prev) =>
      prev.map((x) =>
        x.medicationId === d.medicationId && x.time === d.time ? { ...x, status } : x
      )
    );
    try {
      if (status === "pending") {
        await api.delete(`/medications/${d.medicationId}/logs?date=${date}&time=${d.time}`);
      } else {
        await api.post(`/medications/${d.medicationId}/logs`, { date, time: d.time, status });
      }
    } catch (e) {
      setDoses(snapshot);
      toast({ variant: "destructive", title: "No se pudo guardar", description: errorText(e) });
    }
  }

  const done = doses.filter((d) => d.status !== "pending").length;
  const overdue = (d: TodayDose) =>
    d.status === "pending" && (date < today || (isToday && toMinutes(d.time) + 30 < nowMin));
  const isToday = date === today;
  const isFuture = date > today;

  // Agrupar por hora
  const groups = React.useMemo(() => {
    const map = new Map<string, TodayDose[]>();
    for (const d of doses) map.set(d.time, [...(map.get(d.time) ?? []), d]);
    return [...map.entries()];
  }, [doses]);

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1">
          <Button variant="ghost" size="icon-sm" aria-label="Día anterior" onClick={() => setDate(addDays(date, -1))}>
            <ChevronLeft className="h-4 w-4" />
          </Button>
          <Button variant="ghost" size="icon-sm" aria-label="Día siguiente" onClick={() => setDate(addDays(date, 1))}>
            <ChevronRight className="h-4 w-4" />
          </Button>
          {!isToday && (
            <Button variant="outline" size="sm" onClick={() => setDate(today)}>
              Hoy
            </Button>
          )}
        </div>
        <p className="text-sm capitalize text-text-2">{longDate(date)}</p>
      </div>

      {loading ? (
        <div className="space-y-2">
          <Skeleton className="h-16 w-full" />
          <Skeleton className="h-16 w-full" />
        </div>
      ) : failed ? (
        <EmptyState icon={Pill} title="No se pudo cargar" description="Revisa tu conexión y cambia de día para reintentar." />
      ) : doses.length === 0 ? (
        <EmptyState
          icon={Pill}
          title={isToday ? "Hoy no te toca nada" : "Ese día no hay tomas"}
          description="Si esperabas ver algo, revisa la fecha de inicio y las fases en la pestaña Configurar."
        />
      ) : (
        <>
          {isFuture && (
            <p className="rounded-md bg-surface-2/60 px-3 py-2 text-xs text-text-2">
              Vista previa: solo puedes marcar tomas de hoy o de días pasados.
            </p>
          )}
          <div className="space-y-1.5 rounded-lg border border-border bg-surface p-4">
            <div className="flex items-baseline justify-between text-sm">
              <span className="text-text-2">Progreso del día</span>
              <span className="text-text">
                {done} / {doses.length}
              </span>
            </div>
            <Progress value={(done / doses.length) * 100} />
          </div>

          {groups.map(([time, items]) => (
            <section key={time} className="space-y-2">
              <h3 className="text-sm text-text-3">{time}</h3>
              <ul className="space-y-2">
                {items.map((d) => (
                  <li
                    key={`${d.medicationId}-${d.time}`}
                    className={cn(
                      "flex items-center gap-3 rounded-lg border border-border bg-surface p-3",
                      d.status !== "pending" && "opacity-70"
                    )}
                  >
                    <span
                      className="h-10 w-1.5 shrink-0 rounded-full"
                      style={{ backgroundColor: COLOR_HEX[d.color] }}
                      aria-hidden
                    />
                    <div className="min-w-0 flex-1">
                      <p className={cn("truncate text-text", d.status === "taken" && "line-through")}>
                        {d.name}
                        {d.dose ? <span className="text-text-3"> · {d.dose}</span> : null}
                      </p>
                      <p className="truncate text-xs text-text-3">
                        {FORM_LABEL[d.form]}
                        {d.phaseLabel ? ` · ${d.phaseLabel}` : ""}
                        {!d.extra && d.phaseCount > 1 ? ` · fase ${d.phaseIndex + 1}/${d.phaseCount}` : ""}
                        {d.extra
                          ? ""
                          : d.phaseDays
                            ? ` · día ${d.dayInPhase}/${d.phaseDays}`
                            : ` · día ${d.dayInPhase}`}
                        {d.instructions ? ` · ${d.instructions}` : ""}
                      </p>
                      {d.extra && (
                        <p className="text-xs text-warning">Ya no está en la pauta actual, pero la habías marcado.</p>
                      )}
                    </div>
                    {d.status === "pending" ? (
                      <div className="flex shrink-0 items-center gap-1">
                        {overdue(d) && <Badge variant="warning">{date < today ? "Sin registrar" : "Atrasada"}</Badge>}
                        <Button
                          variant="ghost"
                          size="icon-sm"
                          aria-label={`Omitir ${d.name}`}
                          title="Omitir"
                          disabled={isFuture}
                          onClick={() => void mark(d, "skipped")}
                        >
                          <SkipForward className="h-4 w-4" />
                        </Button>
                        <Button size="sm" disabled={isFuture} onClick={() => void mark(d, "taken")}>
                          <Check className="h-4 w-4" />
                          Tomada
                        </Button>
                      </div>
                    ) : (
                      <div className="flex shrink-0 items-center gap-1">
                        <Badge variant={d.status === "taken" ? "success" : "neutral"}>
                          {d.status === "taken" ? "Tomada" : "Omitida"}
                        </Badge>
                        <Button
                          variant="ghost"
                          size="icon-sm"
                          aria-label="Deshacer"
                          title="Deshacer"
                          disabled={isFuture}
                          onClick={() => void mark(d, "pending")}
                        >
                          <RotateCcw className="h-3.5 w-3.5" />
                        </Button>
                      </div>
                    )}
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </>
      )}

      {!loading && !failed && upcoming.length > 0 && (
        <section className="space-y-2">
          <h3 className="text-sm text-text-3">Próximas tomas de los demás</h3>
          <ul className="space-y-1.5">
            {upcoming.map((u) => (
              <li key={u.medicationId} className="flex items-center gap-2 text-sm text-text-2">
                <span className="h-2 w-2 shrink-0 rounded-full" style={{ backgroundColor: COLOR_HEX[u.color] }} aria-hidden />
                <span className="min-w-0 flex-1 truncate">{u.name}</span>
                <button type="button" className="shrink-0 text-xs text-accent hover:underline" onClick={() => setDate(u.nextDate)}>
                  {u.nextDate === addDays(date, 1) ? "mañana" : u.nextDate}
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
