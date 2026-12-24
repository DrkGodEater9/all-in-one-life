"use client";

import * as React from "react";
import {
  AlertTriangle,
  BellRing,
  Check,
  ChevronLeft,
  ChevronRight,
  Clock,
  Pill,
  Play,
  RotateCcw,
  SkipForward,
} from "lucide-react";
import { api } from "@/lib/api";
import { cn } from "@/lib/utils";
import { minutesInZone, timeInZone } from "@/lib/tz";
import { Badge, Button, EmptyState, Progress, Skeleton, toast } from "@/components/ui";
import { COLOR_HEX, FORM_LABEL, addDays, toMinutes, fromMinutes } from "./schedule";
import { AdherenceSection } from "./AdherenceSection";
import {
  errorText,
  todayKey,
  type DoseStatus,
  type TodayDose,
  type TodayResponse,
} from "./types";
import { ErrorState } from "@/components/ui/error-state";

function longDate(key: string) {
  const [y, m, d] = key.split("-").map(Number);
  return new Date(y, m - 1, d).toLocaleDateString("es", {
    weekday: "long",
    day: "numeric",
    month: "long",
  });
}

const MOMENTS_OF_DAY = [
  { id: "dawn", label: "Madrugada", from: 0, to: 6 * 60 },
  { id: "morning", label: "Mañana", from: 6 * 60, to: 12 * 60 },
  { id: "afternoon", label: "Tarde", from: 12 * 60, to: 18 * 60 },
  { id: "night", label: "Noche", from: 18 * 60, to: 24 * 60 },
];

function momentOf(time: string) {
  const m = toMinutes(time);
  return MOMENTS_OF_DAY.find((x) => m >= x.from && m < x.to) ?? MOMENTS_OF_DAY[3];
}

export function TodayTab({ reloadKey }: { reloadKey: number }) {
  const today = todayKey();
  const [date, setDate] = React.useState(today);
  const [data, setData] = React.useState<TodayResponse | null>(null);
  const [doses, setDoses] = React.useState<TodayDose[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [failed, setFailed] = React.useState(false);
  const [version, setVersion] = React.useState(0);
  // Reloj para marcar como "atrasada" una toma de hoy cuya hora ya pasó.
  const [nowMin, setNowMin] = React.useState(() => minutesInZone());

  React.useEffect(() => {
    const id = window.setInterval(() => setNowMin(minutesInZone()), 60_000);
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
        setData(r);
        setDoses(r.doses);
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
  }, [date, reloadKey, version]);

  const isToday = date === today;
  const isFuture = date > today;
  const snoozeMinutes = data?.settings.snoozeMinutes ?? 10;

  async function mark(d: TodayDose, status: DoseStatus) {
    if (isFuture) return;
    const snapshot = doses;
    const actualTime = status === "taken" ? (isToday ? timeInZone() : d.time) : null;
    const snoozedUntil = status === "snoozed" ? fromMinutes((minutesInZone() + snoozeMinutes) % (24 * 60)) : null;
    setDoses((prev) =>
      prev.map((x) =>
        x.medicationId === d.medicationId && x.time === d.time ? { ...x, status, actualTime, snoozedUntil } : x
      )
    );
    try {
      if (status === "pending") {
        await api.delete(`/medications/${d.medicationId}/logs?date=${date}&time=${d.time}`);
      } else {
        await api.post(`/medications/${d.medicationId}/logs`, {
          date,
          time: d.time,
          status,
          ...(actualTime ? { actualTime } : {}),
          ...(snoozedUntil ? { snoozedUntil } : {}),
        });
      }
    } catch (e) {
      setDoses(snapshot);
      toast({ variant: "destructive", title: "No se pudo guardar", description: errorText(e) });
    }
  }

  async function startNow(id: number) {
    try {
      await api.patch(`/medications/${id}`, { startDate: todayKey(), startTime: timeInZone(), startAfter: null });
      setVersion((v) => v + 1);
    } catch (e) {
      toast({ variant: "destructive", title: "No se pudo iniciar", description: errorText(e) });
    }
  }

  const done = doses.filter((d) => d.status === "taken" || d.status === "skipped").length;
  const overdue = (d: TodayDose) =>
    (d.status === "pending" || d.status === "snoozed") &&
    (date < today ||
      (isToday &&
        (d.status === "snoozed" && d.snoozedUntil ? toMinutes(d.snoozedUntil) : toMinutes(d.time) + 30) < nowMin));

  // Agrupar por momento del día
  const groups = React.useMemo(() => {
    const out: Array<{ id: string; label: string; items: TodayDose[] }> = [];
    for (const d of doses) {
      const m = momentOf(d.time);
      let g = out.find((x) => x.id === m.id);
      if (!g) out.push((g = { id: m.id, label: m.label, items: [] }));
      g.items.push(d);
    }
    return out.sort((a, b) => a.items[0].time.localeCompare(b.items[0].time));
  }, [doses]);

  const alerts = data?.alerts ?? [];
  const notStarted = data?.notStarted ?? [];
  const alternates = data?.alternates ?? [];
  const upcoming = data?.upcoming ?? [];

  return (
    <div className="space-y-4">
      {!loading && alerts.length > 0 && (
        <ul className="space-y-1.5">
          {alerts.map((a, i) => (
            <li
              key={i}
              className={cn(
                "flex items-start gap-2 rounded-md px-3 py-2 text-sm",
                a.severity === "danger" ? "bg-danger/10 text-danger" : "bg-warning/10 text-warning"
              )}
            >
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{a.text}</span>
            </li>
          ))}
        </ul>
      )}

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

      {!loading && !failed && notStarted.length > 0 && (
        <section className="space-y-2">
          <h3 className="text-sm text-text-3">Sin iniciar</h3>
          <ul className="space-y-2">
            {notStarted.map((n) => (
              <li key={n.medicationId} className="flex items-center gap-3 rounded-lg border border-dashed border-border bg-surface p-3">
                <span className="h-8 w-1.5 shrink-0 rounded-full" style={{ backgroundColor: COLOR_HEX[n.color] }} aria-hidden />
                <div className="min-w-0 flex-1">
                  <p className="break-words text-text">{n.name}</p>
                  {n.waiting && <p className="text-xs text-text-3">{n.waiting}</p>}
                </div>
                <Button size="sm" variant={n.waiting ? "outline" : "default"} onClick={() => void startNow(n.medicationId)}>
                  <Play className="h-3.5 w-3.5" />
                  Iniciar ahora
                </Button>
              </li>
            ))}
          </ul>
        </section>
      )}

      {loading ? (
        <div className="space-y-2">
          <Skeleton className="h-16 w-full" />
          <Skeleton className="h-16 w-full" />
        </div>
      ) : failed ? (
        <ErrorState title="No se pudieron cargar tus tomas" description="Revisa tu conexión." onRetry={() => setVersion((v) => v + 1)} />
      ) : doses.length === 0 ? (
        <EmptyState
          icon={Pill}
          title={isToday ? "Hoy no te toca nada" : "Ese día no hay tomas"}
          description="Si esperabas ver algo, inicia el medicamento o revisa sus fases en la pestaña Configurar."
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

          {groups.map((g) => (
            <section key={g.id} className="space-y-2">
              <h3 className="text-sm text-text-3">{g.label}</h3>
              <ul className="space-y-2">
                {g.items.map((d) => (
                  <li
                    key={`${d.medicationId}-${d.time}`}
                    className={cn(
                      "space-y-2 rounded-lg border border-border bg-surface p-3",
                      (d.status === "taken" || d.status === "skipped") && "opacity-70"
                    )}
                  >
                    <div className="flex items-center gap-3">
                      <span className="h-10 w-1.5 shrink-0 rounded-full" style={{ backgroundColor: COLOR_HEX[d.color] }} aria-hidden />
                      <div className="min-w-0 flex-1">
                        <p className={cn("break-words text-text", d.status === "taken" && "line-through")}>
                          <span className="mr-2 text-sm text-text-3">{d.time}</span>
                          {d.name}
                          {d.dose || d.doseUnit ? (
                            <span className="text-text-3"> · {[d.dose, d.doseUnit].filter(Boolean).join(" ")}</span>
                          ) : null}
                        </p>
                        <p className="text-xs text-text-3">
                          {FORM_LABEL[d.form]}
                          {d.bodyZone ? ` · ${d.bodyZone}` : ""}
                          {d.phaseLabel ? ` · ${d.phaseLabel}` : ""}
                          {!d.extra && d.phaseCount > 1 ? ` · fase ${d.phaseIndex + 1}/${d.phaseCount}` : ""}
                          {d.extra ? "" : d.phaseDays ? ` · día ${d.dayInPhase}/${d.phaseDays}` : ` · día ${d.dayInPhase}`}
                          {d.instructions ? ` · ${d.instructions}` : ""}
                        </p>
                        {d.extra && (
                          <p className="text-xs text-warning">Ya no está en la pauta actual, pero la habías marcado.</p>
                        )}
                      </div>
                      {d.status === "taken" || d.status === "skipped" ? (
                        <div className="flex shrink-0 items-center gap-1">
                          <Badge variant={d.status === "taken" ? "success" : "neutral"}>
                            {d.status === "taken" ? (d.actualTime ? `Tomada ${d.actualTime}` : "Tomada") : "Omitida"}
                          </Badge>
                          <Button variant="ghost" size="icon-sm" aria-label="Deshacer" title="Deshacer" disabled={isFuture} onClick={() => void mark(d, "pending")}>
                            <RotateCcw className="h-3.5 w-3.5" />
                          </Button>
                        </div>
                      ) : (
                        <div className="flex shrink-0 flex-wrap items-center justify-end gap-1">
                          {d.status === "snoozed" ? (
                            <Badge variant="default">
                              <Clock className="mr-1 h-3 w-3" />
                              hasta {d.snoozedUntil}
                            </Badge>
                          ) : null}
                          {overdue(d) && <Badge variant="warning">{date < today ? "Sin registrar" : "Atrasada"}</Badge>}
                          <Button size="sm" disabled={isFuture} onClick={() => void mark(d, "taken")}>
                            <Check className="h-4 w-4" />
                            Tomada
                          </Button>
                        </div>
                      )}
                    </div>
                    {(d.status === "pending" || d.status === "snoozed") && !isFuture && (
                      <div className="flex gap-1 pl-4">
                        {isToday && (
                          <Button variant="ghost" size="sm" onClick={() => void mark(d, "snoozed")}>
                            <Clock className="h-3.5 w-3.5" />
                            Posponer {snoozeMinutes} min
                          </Button>
                        )}
                        <Button variant="ghost" size="sm" onClick={() => void mark(d, "skipped")}>
                          <SkipForward className="h-3.5 w-3.5" />
                          Omitir
                        </Button>
                      </div>
                    )}
                    {d.warnings.length > 0 && (
                      <ul className="flex flex-wrap gap-1.5 pl-4">
                        {d.warnings.map((w) => (
                          <li key={w} className="flex items-center gap-1 rounded-full bg-warning/10 px-2 py-0.5 text-xs text-warning">
                            <AlertTriangle className="h-3 w-3" />
                            {w}
                          </li>
                        ))}
                      </ul>
                    )}
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </>
      )}

      {!loading && !failed && alternates.length > 0 && (
        <section className="space-y-2">
          <h3 className="text-sm text-text-3">Hoy, en su lugar</h3>
          <ul className="space-y-1.5">
            {alternates.map((a) => (
              <li key={a.medicationId} className="flex items-center gap-2 text-sm text-text-2">
                <span className="h-2 w-2 shrink-0 rounded-full" style={{ backgroundColor: COLOR_HEX[a.color] }} aria-hidden />
                <span className="min-w-0 flex-1">
                  Usa <span className="text-text">{a.use}</span> <span className="text-text-3">(hoy no toca {a.name})</span>
                </span>
              </li>
            ))}
          </ul>
        </section>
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

      {!loading && !failed && <AdherenceSection reloadKey={reloadKey + version} />}

      {data && !data.settings.remindersOn && !loading && (
        <p className="flex items-center gap-2 text-xs text-text-3">
          <BellRing className="h-3.5 w-3.5" />
          Activa los recordatorios en Configurar → Ajustes.
        </p>
      )}
    </div>
  );
}
