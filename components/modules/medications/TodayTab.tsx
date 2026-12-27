"use client";

import * as React from "react";
import {
  AlertTriangle,
  BellRing,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  MoreVertical,
  Pill,
  Play,
  RotateCcw,
  SkipForward,
} from "lucide-react";
import { api } from "@/lib/api";
import { cn } from "@/lib/utils";
import { minutesInZone, timeInZone } from "@/lib/tz";
import {
  Badge,
  Button,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
  EmptyState,
  Progress,
  Skeleton,
  toast,
} from "@/components/ui";
import { COLOR_HEX, FORM_LABEL, addDays, toMinutes, fromMinutes } from "./schedule";
import { AdherenceSection } from "./AdherenceSection";
import { relativeDay, shortDate } from "./format";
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

const isOpen = (d: TodayDose) => d.status === "pending" || d.status === "snoozed";
const doseKey = (d: TodayDose) => `${d.medicationId}-${d.time}`;
const amount = (d: TodayDose) => [d.dose, d.doseUnit].filter(Boolean).join(" ");

function ColorBar({ color }: { color: TodayDose["color"] }) {
  return <span className="w-1.5 shrink-0 self-stretch rounded-full" style={{ backgroundColor: COLOR_HEX[color] }} aria-hidden />;
}

export function TodayTab({
  reloadKey,
  onOpenConfig,
}: {
  reloadKey: number;
  /** Ir a "Mis medicamentos"; con `true`, abriendo los ajustes. */
  onOpenConfig?: (settings?: boolean) => void;
}) {
  const today = todayKey();
  const [date, setDate] = React.useState(today);
  const [data, setData] = React.useState<TodayResponse | null>(null);
  const [doses, setDoses] = React.useState<TodayDose[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [failed, setFailed] = React.useState(false);
  const [version, setVersion] = React.useState(0);
  const [allAlerts, setAllAlerts] = React.useState(false);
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
      .catch(() => {
        if (!cancelled) setFailed(true);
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

  async function startNow(id: number, name: string) {
    try {
      await api.patch(`/medications/${id}`, { startDate: todayKey(), startTime: timeInZone(), startAfter: null });
      toast({ title: `${name}: iniciado hoy` });
      setVersion((v) => v + 1);
    } catch (e) {
      toast({ variant: "destructive", title: "No se pudo iniciar", description: errorText(e) });
    }
  }

  const effectiveMin = (d: TodayDose) => toMinutes(d.status === "snoozed" && d.snoozedUntil ? d.snoozedUntil : d.time);
  const done = doses.filter((d) => !isOpen(d)).length;
  const overdue = (d: TodayDose) =>
    isOpen(d) &&
    (date < today ||
      (isToday &&
        (d.status === "snoozed" && d.snoozedUntil ? toMinutes(d.snoozedUntil) : toMinutes(d.time) + 30) < nowMin));
  // La toma que toca ahora: la única con botón grande.
  const focus = isFuture ? undefined : doses.filter(isOpen).sort((a, b) => effectiveMin(a) - effectiveMin(b))[0];
  const overdueCount = doses.filter(overdue).length;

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
  const shownAlerts = allAlerts ? alerts : alerts.slice(0, 2);
  const notStarted = data?.notStarted ?? [];
  const alternates = data?.alternates ?? [];
  const upcoming = data?.upcoming ?? [];
  const nothingSetUp = !doses.length && !notStarted.length && !upcoming.length && !alternates.length;
  const dayName = relativeDay(date, today);

  function renderDose(d: TodayDose) {
    const focused = d === focus;
    const late = overdue(d);
    const details = [
      FORM_LABEL[d.form],
      d.phaseLabel,
      !d.extra && d.phaseCount > 1 ? `fase ${d.phaseIndex + 1} de ${d.phaseCount}` : null,
      d.extra ? null : d.phaseDays ? `día ${d.dayInPhase} de ${d.phaseDays}` : `día ${d.dayInPhase}`,
    ]
      .filter(Boolean)
      .join(" · ");
    const extraNote = d.extra && <p className="text-xs text-warning">Ya no está en la pauta actual, pero la habías marcado.</p>;

    if (!isOpen(d)) {
      return (
        <li key={doseKey(d)} className="flex items-center gap-3 px-3 py-1.5">
          <span className="w-11 shrink-0 text-xs tabular-nums text-text-3">{d.time}</span>
          <ColorBar color={d.color} />
          <div className="min-w-0 flex-1">
            <p className={cn("break-words text-sm text-text-2", d.status === "taken" && "line-through")}>
              {d.name}
              {amount(d) ? <span className="text-text-3"> · {amount(d)}</span> : null}
            </p>
            <p className={cn("text-xs", d.status === "taken" ? "text-success" : "text-text-3")}>
              {d.status === "taken" ? (d.actualTime ? `Tomada ${d.actualTime}` : "Tomada") : "Omitida"}
            </p>
            {extraNote}
          </div>
          <Button variant="ghost" size="icon-sm" aria-label={`Deshacer ${d.name} de las ${d.time}`} title="Deshacer" disabled={isFuture} onClick={() => void mark(d, "pending")}>
            <RotateCcw className="h-4 w-4" />
          </Button>
        </li>
      );
    }

    return (
      <li
        key={doseKey(d)}
        className={cn(
          "rounded-lg border bg-surface",
          focused ? "border-accent p-4" : "border-border p-3"
        )}
      >
        {/* En celular la hora y los botones van arriba y el texto usa todo el ancho. */}
        <div className="grid grid-cols-[auto_minmax(0,1fr)_auto] gap-x-3 gap-y-1 sm:grid-cols-[2.75rem_auto_minmax(0,1fr)_auto]">
          <span className={cn("col-start-2 row-start-1 self-center tabular-nums sm:col-start-1 sm:self-start", focused ? "text-base font-medium text-text" : "text-sm text-text-2")}>
            {d.time}
          </span>
          <span
            className="col-start-1 row-span-2 row-start-1 w-1.5 rounded-full sm:col-start-2"
            style={{ backgroundColor: COLOR_HEX[d.color] }}
            aria-hidden
          />
          <div className="col-span-2 col-start-2 row-start-2 min-w-0 space-y-1 sm:col-span-1 sm:col-start-3 sm:row-start-1">
            {(late || d.status === "snoozed") && (
              <div className="flex flex-wrap gap-1.5">
                {late && <Badge variant="warning">{date < today ? "Sin registrar" : "Atrasada"}</Badge>}
                {d.status === "snoozed" && (
                  <Badge variant="default">
                    <Clock className="h-3 w-3" />
                    Pospuesta hasta {d.snoozedUntil}
                  </Badge>
                )}
              </div>
            )}
            <p className={cn("break-words text-text", focused && "text-lg font-medium leading-6")}>{d.name}</p>
            {amount(d) || d.bodyZone ? (
              <p className="break-words text-sm text-text-2">{[amount(d), d.bodyZone].filter(Boolean).join(" · ")}</p>
            ) : null}
            {d.howToTake && <p className="break-words text-sm text-text-2">Cómo se toma: {d.howToTake}</p>}
            {d.instructions && <p className="break-words text-sm text-text-2">{d.instructions}</p>}
            {d.warnings.length > 0 && (
              <ul className="space-y-0.5">
                {d.warnings.map((w) => (
                  <li key={w} className="flex items-start gap-1.5 text-xs text-warning">
                    <AlertTriangle className="mt-0.5 h-3 w-3 shrink-0" aria-hidden />
                    <span className="min-w-0 break-words">{w}</span>
                  </li>
                ))}
              </ul>
            )}
            <p className="text-xs text-text-3">{details}</p>
            {extraNote}
          </div>
          {!focused && !isFuture && (
            <div className="col-start-3 row-start-1 flex items-start gap-1 sm:col-start-4">
              <Button variant="outline" size="sm" aria-label={`Marcar tomada ${d.name} de las ${d.time}`} onClick={() => void mark(d, "taken")}>
                <Check className="h-4 w-4" />
                <span className="sr-only sm:not-sr-only">Tomada</span>
              </Button>
              <DropdownMenu modal={false}>
                <DropdownMenuTrigger asChild>
                  <Button variant="ghost" size="icon-sm" aria-label={`Más opciones de ${d.name} de las ${d.time}`}>
                    <MoreVertical className="h-4 w-4" />
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end">
                  {isToday && (
                    <DropdownMenuItem onSelect={() => void mark(d, "snoozed")}>
                      <Clock />
                      Posponer {snoozeMinutes} min
                    </DropdownMenuItem>
                  )}
                  <DropdownMenuItem onSelect={() => void mark(d, "skipped")}>
                    <SkipForward />
                    Omitir toma
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            </div>
          )}
        </div>
        {focused && (
          <div className="mt-3 flex flex-wrap gap-2 sm:justify-end">
            {isToday && (
              <Button variant="ghost" className="h-11 flex-1 sm:flex-none" onClick={() => void mark(d, "snoozed")}>
                <Clock className="h-4 w-4" />
                Posponer {snoozeMinutes} min
              </Button>
            )}
            <Button variant="ghost" className="h-11 flex-1 sm:flex-none" onClick={() => void mark(d, "skipped")}>
              <SkipForward className="h-4 w-4" />
              Omitir
            </Button>
            <Button className="h-11 w-full sm:order-last sm:w-auto sm:px-8" onClick={() => void mark(d, "taken")}>
              <Check className="h-4 w-4" />
              Marcar tomada
            </Button>
          </div>
        )}
      </li>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-2">
        <Button variant="ghost" size="icon" aria-label="Día anterior" onClick={() => setDate(addDays(date, -1))}>
          <ChevronLeft className="h-4 w-4" />
        </Button>
        <div className="min-w-0 flex-1 text-center">
          <h2 className="text-base font-medium text-text first-letter:uppercase">
            {["hoy", "ayer", "mañana"].includes(dayName) ? `${dayName} · ${longDate(date)}` : longDate(date)}
          </h2>
          {!isToday && (
            <button type="button" className="min-h-8 px-2 text-xs text-accent hover:underline" onClick={() => setDate(today)}>
              Volver a hoy
            </button>
          )}
        </div>
        <Button variant="ghost" size="icon" aria-label="Día siguiente" onClick={() => setDate(addDays(date, 1))}>
          <ChevronRight className="h-4 w-4" />
        </Button>
      </div>

      {!loading && alerts.length > 0 && (
        <div className="space-y-1">
          <ul className="space-y-1.5">
            {shownAlerts.map((a, i) => (
              <li
                key={i}
                className={cn(
                  "flex items-start gap-2 rounded-md px-3 py-2 text-sm",
                  a.severity === "danger" ? "bg-danger/10 text-danger" : "bg-warning/10 text-warning"
                )}
              >
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
                <span className="min-w-0 break-words">{a.text}</span>
              </li>
            ))}
          </ul>
          {alerts.length > 2 && (
            <Button variant="link" size="sm" onClick={() => setAllAlerts((v) => !v)}>
              {allAlerts ? "Ver menos avisos" : `Ver ${alerts.length - 2} ${alerts.length === 3 ? "aviso" : "avisos"} más`}
            </Button>
          )}
        </div>
      )}

      {loading ? (
        <div className="space-y-2" aria-busy="true">
          <Skeleton className="h-10 w-full" />
          <Skeleton className="h-32 w-full" />
          <Skeleton className="h-16 w-full" />
        </div>
      ) : failed ? (
        <ErrorState title="No se pudieron cargar tus tomas" description="Revisa tu conexión." onRetry={() => setVersion((v) => v + 1)} />
      ) : (
        <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_20rem]">
          <div className="min-w-0 space-y-4">
            {doses.length === 0 ? (
              <EmptyState
                icon={Pill}
                title={isToday ? "Hoy no te toca nada" : "Ese día no hay tomas"}
                description={
                  nothingSetUp
                    ? "Agrega tu primer medicamento y sus tomas aparecerán aquí."
                    : "Si esperabas ver algo, inicia el medicamento o revisa su pauta en Mis medicamentos."
                }
                action={
                  onOpenConfig ? (
                    <Button variant={nothingSetUp ? "default" : "outline"} size="sm" onClick={() => onOpenConfig()}>
                      Ir a Mis medicamentos
                    </Button>
                  ) : undefined
                }
              />
            ) : (
              <>
                <div className="space-y-1.5">
                  <div className="flex flex-wrap items-baseline justify-between gap-x-3 text-sm">
                    <p className="flex items-center gap-1.5 text-text">
                      {done === doses.length && <CheckCircle2 className="h-4 w-4 text-success" aria-hidden />}
                      {isFuture
                        ? `${doses.length} ${doses.length === 1 ? "toma programada" : "tomas programadas"}`
                        : done === doses.length
                          ? "Todo registrado"
                          : `${doses.length - done} ${doses.length - done === 1 ? "toma pendiente" : "tomas pendientes"}`}
                      {isToday && overdueCount > 0 && (
                        <span className="text-warning">
                          · {overdueCount} {overdueCount === 1 ? "atrasada" : "atrasadas"}
                        </span>
                      )}
                    </p>
                    {!isFuture && (
                      <p className="text-xs text-text-3">
                        {done} de {doses.length} registradas
                      </p>
                    )}
                  </div>
                  {!isFuture && <Progress value={(done / doses.length) * 100} />}
                  {isFuture && <p className="text-xs text-text-3">Vista previa: solo puedes marcar tomas de hoy o de días pasados.</p>}
                </div>

                {groups.map((g) => (
                  <section key={g.id} className="space-y-2">
                    <h3 className="text-xs font-medium text-text-3">{g.label}</h3>
                    <ul className="space-y-2">{g.items.map(renderDose)}</ul>
                  </section>
                ))}
              </>
            )}
          </div>

          <div className="min-w-0 space-y-4">
            {alternates.length > 0 && (
              <section className="space-y-2">
                <h3 className="text-sm text-text">{isToday ? "Hoy, en su lugar" : "Ese día, en su lugar"}</h3>
                <ul className="space-y-1.5">
                  {alternates.map((a) => (
                    <li key={a.medicationId} className="flex items-start gap-2 text-sm text-text-2">
                      <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full" style={{ backgroundColor: COLOR_HEX[a.color] }} aria-hidden />
                      <span className="min-w-0 flex-1 break-words">
                        Usa <span className="text-text">{a.use}</span>
                        {a.bodyZone ? ` en ${a.bodyZone}` : ""} <span className="text-text-3">(no toca {a.name})</span>
                      </span>
                    </li>
                  ))}
                </ul>
              </section>
            )}

            {notStarted.length > 0 && (
              <section className="space-y-2">
                <h3 className="text-sm text-text">Sin iniciar ({notStarted.length})</h3>
                <ul className="divide-y divide-border rounded-lg border border-dashed border-border bg-surface">
                  {notStarted.map((n) => (
                    <li key={n.medicationId} className="flex items-center gap-3 p-3">
                      <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ backgroundColor: COLOR_HEX[n.color] }} aria-hidden />
                      <div className="min-w-0 flex-1">
                        <p className="break-words text-sm text-text">{n.name}</p>
                        {n.waiting && <p className="text-xs text-text-3">{n.waiting}</p>}
                      </div>
                      <Button size="sm" variant={n.waiting ? "ghost" : "outline"} onClick={() => void startNow(n.medicationId, n.name)}>
                        <Play className="h-3.5 w-3.5" />
                        Iniciar ahora
                      </Button>
                    </li>
                  ))}
                </ul>
              </section>
            )}

            {upcoming.length > 0 && (
              <section className="space-y-1">
                <h3 className="text-sm text-text">Próximas tomas de otros</h3>
                <ul>
                  {upcoming.map((u) => (
                    <li key={u.medicationId}>
                      <button
                        type="button"
                        className="flex min-h-10 w-full items-center gap-2 rounded-md px-1 text-left text-sm text-text-2 hover:bg-surface-2"
                        onClick={() => setDate(u.nextDate)}
                      >
                        <span className="h-2 w-2 shrink-0 rounded-full" style={{ backgroundColor: COLOR_HEX[u.color] }} aria-hidden />
                        <span className="min-w-0 flex-1 break-words">{u.name}</span>
                        <span className="shrink-0 text-xs text-accent">
                          {u.nextDate === addDays(today, 1) ? "mañana" : shortDate(u.nextDate, today)}
                        </span>
                        <ChevronRight className="h-3.5 w-3.5 shrink-0 text-text-3" aria-hidden />
                      </button>
                    </li>
                  ))}
                </ul>
              </section>
            )}

            <AdherenceSection reloadKey={reloadKey + version} />

            {data && !data.settings.remindersOn && (
              <div className="flex flex-wrap items-center gap-2 text-xs text-text-3">
                <BellRing className="h-3.5 w-3.5" aria-hidden />
                <span>Los recordatorios están apagados.</span>
                {onOpenConfig && (
                  <Button variant="link" size="sm" className="px-0" onClick={() => onOpenConfig(true)}>
                    Activar recordatorios
                  </Button>
                )}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
