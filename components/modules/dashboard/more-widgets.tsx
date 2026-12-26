"use client";

import * as React from "react";
import { BookOpen, Dumbbell, GraduationCap, Briefcase, Library, NotebookPen, Trophy } from "lucide-react";
import { api, ApiClientError } from "@/lib/api";
import { Badge, Progress } from "@/components/ui";
import type { BlogPost } from "@/components/modules/blog/types";
import type { CourseSummary } from "@/components/modules/courses/types";
import type { JobApplication } from "@/components/modules/jobs/types";
import type { Hackathon } from "@/components/modules/hackathons/types";
import { HACKATHON_STATUS_LABEL, HACKATHON_STATUS_TONE, HACKATHON_TZ } from "@/components/modules/hackathons/constants";
import { summarize, type PensumProgress } from "@/components/modules/pensum/utils";
import { WidgetEmpty, WidgetError, WidgetShell, WidgetSkeleton } from "./widget-shell";

type State<T> =
  | { status: "loading" }
  | { status: "error"; message: string }
  | { status: "ready"; data: T };

/** Carga un dato una vez; cada widget es independiente del resto. */
function useRemote<T>(load: () => Promise<T>, errorMessage: string): State<T> {
  const [state, setState] = React.useState<State<T>>({ status: "loading" });
  React.useEffect(() => {
    let cancelled = false;
    load()
      .then((data) => !cancelled && setState({ status: "ready", data }))
      .catch((e: unknown) => {
        if (!cancelled)
          setState({ status: "error", message: e instanceof ApiClientError ? e.message : errorMessage });
      });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return state;
}

function Big({ value, label }: { value: React.ReactNode; label: string }) {
  return (
    <div className="flex items-baseline gap-2">
      <span className="font-mono text-3xl leading-none tabular-nums text-text">{value}</span>
      <span className="text-xs text-text-3">{label}</span>
    </div>
  );
}

function shortDate(iso: string) {
  return new Date(iso).toLocaleDateString("es", { day: "numeric", month: "short", timeZone: HACKATHON_TZ });
}

// ── Gym ──────────────────────────────────────────────────────────────────
interface GymStreak {
  daysTrained: number;
  daysInMonth: number;
  workoutCount: number;
}

export function GymWidget() {
  const state = useRemote(() => {
    const n = new Date();
    const month = `${n.getFullYear()}-${String(n.getMonth() + 1).padStart(2, "0")}`;
    return api.get<GymStreak>(`/gym/streak?month=${month}`);
  }, "No se pudo cargar el gym");
  return (
    <WidgetShell href="/gym" title="Gym" icon={Dumbbell}>
      {state.status === "loading" && <WidgetSkeleton />}
      {state.status === "error" && <WidgetError message={state.message} />}
      {state.status === "ready" && (
        <div className="space-y-3">
          <Big
            value={state.data.daysTrained}
            label={state.data.daysTrained === 1 ? "día entrenado este mes" : "días entrenados este mes"}
          />
          <Progress
            value={(state.data.daysTrained / new Date().getDate()) * 100}
            className="h-1.5"
            aria-label="Días entrenados de los que van del mes"
          />
          <p className="text-xs text-text-3">
            De {new Date().getDate()} que van · {state.data.workoutCount}{" "}
            {state.data.workoutCount === 1 ? "entrenamiento" : "entrenamientos"}
          </p>
        </div>
      )}
    </WidgetShell>
  );
}

// ── Blog ─────────────────────────────────────────────────────────────────
export function BlogWidget() {
  const state = useRemote(() => api.get<BlogPost[]>("/blog"), "No se pudo cargar el blog");
  return (
    <WidgetShell href="/blog" title="Blog" icon={NotebookPen}>
      {state.status === "loading" && <WidgetSkeleton />}
      {state.status === "error" && <WidgetError message={state.message} />}
      {state.status === "ready" &&
        (state.data.length === 0 ? (
          <WidgetEmpty title="Aún no hay notas" href="/blog" action="Abrir el blog" />
        ) : (
          <div className="space-y-2">
            <ul className="space-y-1.5">
              {[...state.data]
                .sort((a, b) => Number(b.pinned) - Number(a.pinned) || b.createdAt.localeCompare(a.createdAt))
                .slice(0, 3)
                .map((p) => (
                  <li key={p.id} className="flex items-center gap-2 text-sm">
                    <span className="truncate text-text">{p.title}</span>
                    {p.pinned ? <Badge variant="neutral">Fijada</Badge> : null}
                  </li>
                ))}
            </ul>
            <p className="text-xs text-text-3">
              {state.data.length} {state.data.length === 1 ? "nota" : "notas"} en total
            </p>
          </div>
        ))}
    </WidgetShell>
  );
}

// ── Conceptos ────────────────────────────────────────────────────────────
interface Concept {
  id: number;
  term: string;
  definition: string;
  topic: string | null;
}

export function ConceptsWidget() {
  const state = useRemote(() => api.get<Concept[]>("/concepts"), "No se pudieron cargar los conceptos");
  // Concepto del día: estable durante el día, distinto cada día.
  const pick = (list: Concept[]) => {
    const d = new Date();
    return list[(d.getFullYear() * 372 + d.getMonth() * 31 + d.getDate()) % list.length];
  };
  return (
    <WidgetShell href="/concepts" title="Conceptos" icon={BookOpen}>
      {state.status === "loading" && <WidgetSkeleton />}
      {state.status === "error" && <WidgetError message={state.message} />}
      {state.status === "ready" &&
        (state.data.length === 0 ? (
          <WidgetEmpty title="Aún no hay conceptos" href="/concepts" action="Abrir conceptos" />
        ) : (
          (() => {
            const c = pick(state.data);
            return (
              <div className="space-y-2">
                <p className="break-words text-base font-medium text-text">{c.term}</p>
                <p className="line-clamp-4 break-words text-sm text-text-2">{c.definition}</p>
                <p className="text-xs text-text-3">Concepto del día · {state.data.length} en total</p>
              </div>
            );
          })()
        ))}
    </WidgetShell>
  );
}

// ── Cursos ───────────────────────────────────────────────────────────────
export function CoursesWidget() {
  const state = useRemote(() => api.get<CourseSummary[]>("/courses"), "No se pudieron cargar los cursos");
  return (
    <WidgetShell href="/courses" title="Cursos" icon={GraduationCap}>
      {state.status === "loading" && <WidgetSkeleton />}
      {state.status === "error" && <WidgetError message={state.message} />}
      {state.status === "ready" &&
        (state.data.length === 0 ? (
          <WidgetEmpty title="Aún no hay cursos" href="/courses" action="Abrir cursos" />
        ) : (
          (() => {
            const open = state.data.filter((c) => c.progress.percent < 100).sort((a, b) => b.progress.percent - a.progress.percent);
            if (open.length === 0) return <WidgetEmpty title="Terminaste todos tus cursos" />;
            return (
              <ul className="space-y-3">
                {open.slice(0, 3).map((c) => (
                  <li key={c.id} className="space-y-1">
                    <div className="flex items-baseline justify-between gap-2 text-sm">
                      <span className="truncate text-text">{c.name}</span>
                      <span className="shrink-0 font-mono text-xs text-text-3">{Math.round(c.progress.percent)}%</span>
                    </div>
                    <Progress value={c.progress.percent} className="h-1.5" aria-label={`Avance de ${c.name}`} />
                  </li>
                ))}
                {open.length > 3 ? <li className="text-xs text-text-3">+{open.length - 3} más en curso</li> : null}
              </ul>
            );
          })()
        ))}
    </WidgetShell>
  );
}

// ── Empleo ───────────────────────────────────────────────────────────────
const IN_PROGRESS = new Set(["postulado", "en_revision", "entrevista", "prueba"]);

export function JobsWidget() {
  const state = useRemote(
    () => api.get<JobApplication[]>("/jobs/applications"),
    "No se pudieron cargar las postulaciones"
  );
  return (
    <WidgetShell href="/jobs" title="Empleo" icon={Briefcase}>
      {state.status === "loading" && <WidgetSkeleton />}
      {state.status === "error" && <WidgetError message={state.message} />}
      {state.status === "ready" &&
        (state.data.length === 0 ? (
          <WidgetEmpty title="Aún no hay postulaciones" href="/jobs" action="Abrir empleo" />
        ) : (
          (() => {
            const active = state.data.filter((a) => IN_PROGRESS.has(a.status)).length;
            const interviews = state.data.filter((a) => a.status === "entrevista" || a.status === "prueba").length;
            const offers = state.data.filter((a) => a.status === "oferta").length;
            return (
              <div className="space-y-3">
                <Big value={active} label={active === 1 ? "postulación en curso" : "postulaciones en curso"} />
                <div className="flex flex-wrap gap-1.5">
                  {interviews > 0 && (
                    <Badge variant="warning">{interviews} en entrevista o prueba</Badge>
                  )}
                  {offers > 0 && (
                    <Badge variant="success">
                      {offers} {offers === 1 ? "oferta" : "ofertas"}
                    </Badge>
                  )}
                  <Badge variant="neutral">{state.data.length} en total</Badge>
                </div>
              </div>
            );
          })()
        ))}
    </WidgetShell>
  );
}

// ── Hackatones ───────────────────────────────────────────────────────────
export function HackathonsWidget() {
  const state = useRemote(() => api.get<Hackathon[]>("/hackathons"), "No se pudieron cargar los hackatones");
  return (
    <WidgetShell href="/hackathons" title="Hackatones" icon={Trophy}>
      {state.status === "loading" && <WidgetSkeleton />}
      {state.status === "error" && <WidgetError message={state.message} />}
      {state.status === "ready" &&
        (() => {
          const now = new Date().toISOString();
          const next = state.data
            .filter((h) => h.status !== "finalizado" && h.status !== "descartado")
            .map((h) => ({
              h,
              when: h.startsAt ?? h.signupClosesAt ?? h.signupOpensAt,
              what: h.startsAt ? "Empieza" : h.signupClosesAt ? "Cierra inscripción" : "Abre inscripción",
            }))
            .filter((x): x is { h: Hackathon; when: string; what: string } => x.when !== null && x.when >= now)
            .sort((a, b) => a.when.localeCompare(b.when))
            .slice(0, 3);
          if (next.length === 0) return <WidgetEmpty title="Sin hackatones próximos" href="/hackathons" action="Abrir hackatones" />;
          return (
            <ul className="space-y-2">
              {next.map(({ h, when, what }) => (
                <li key={h.id} className="flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <p className="line-clamp-2 break-words text-sm text-text">{h.name}</p>
                    <p className="text-xs text-text-3">
                      {what} {shortDate(when)}
                    </p>
                  </div>
                  <Badge variant={HACKATHON_STATUS_TONE[h.status]}>{HACKATHON_STATUS_LABEL[h.status]}</Badge>
                </li>
              ))}
            </ul>
          );
        })()}
    </WidgetShell>
  );
}

// ── Pensum ───────────────────────────────────────────────────────────────
export function PensumWidget() {
  const state = useRemote(() => api.get<PensumProgress>("/pensum"), "No se pudo cargar el pensum");
  return (
    <WidgetShell href="/pensum" title="Pensum" icon={Library}>
      {state.status === "loading" && <WidgetSkeleton />}
      {state.status === "error" && <WidgetError message={state.message} />}
      {state.status === "ready" &&
        (() => {
          const s = summarize(state.data);
          if (!s.periods.length)
            return <WidgetEmpty title="Aún no marcas materias" href="/pensum" action="Abrir el pensum" />;
          return (
            <div className="space-y-3">
              <Big value={s.average === null ? "—" : s.average.toFixed(2)} label="promedio acumulado" />
              <div className="flex flex-wrap gap-1.5">
                <Badge variant="success">{s.approvedCredits} créditos aprobados</Badge>
                {s.inProgressCredits > 0 && <Badge variant="warning">{s.inProgressCredits} cursando</Badge>}
              </div>
            </div>
          );
        })()}
    </WidgetShell>
  );
}
