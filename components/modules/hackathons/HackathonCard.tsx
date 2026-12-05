"use client";

import * as React from "react";
import {
  Check,
  ChevronDown,
  ExternalLink,
  Gift,
  Globe,
  Pencil,
  ShieldCheck,
  Tag,
  Trash2,
  Users,
} from "lucide-react";
import { Badge, Button } from "@/components/ui";
import { cn } from "@/lib/utils";
import {
  DATES_CONFIDENCE_LABEL,
  HACKATHON_STATUS_LABEL,
  HACKATHON_STATUS_TONE,
  MODALITY_LABEL,
  type HackathonStatus,
} from "./constants";
import type { Hackathon } from "./types";
import {
  ARCHIVED,
  MILESTONES,
  daysUntil,
  eventProgress,
  formatInstant,
  nextMilestone,
  relativeDays,
  spanTo,
  urgency,
} from "./utils";

/** Color del acento lateral de la tarjeta según el estado. */
const STATUS_ACCENT: Record<HackathonStatus, string> = {
  aun_no_abre: "var(--color-text-3)",
  inscrito: "var(--color-accent)",
  en_curso: "var(--color-warning)",
  entregado: "var(--color-success)",
  finalizado: "var(--color-text-3)",
  descartado: "var(--color-danger)",
};

const URGENCY_CLASS = {
  today: "border-danger/40 bg-danger/10 text-danger",
  soon: "border-warning/40 bg-warning/10 text-warning",
  later: "border-border bg-surface-2 text-text",
} as const;

function Countdown({ iso, label }: { iso: string; label: string }) {
  const days = daysUntil(iso);
  const { months, days: restDays } = spanTo(iso);
  // ≥1 mes: "2 meses" y debajo "y 5 días"; si no, los días solos.
  const big = days <= 0 ? "Hoy" : months > 0 ? String(months) : String(restDays);
  const small =
    days <= 0
      ? label
      : months > 0
        ? `${months === 1 ? "mes" : "meses"}${restDays > 0 ? ` y ${restDays} d` : ""}`
        : restDays === 1
          ? "día"
          : "días";
  return (
    <div
      className={cn(
        "flex shrink-0 flex-col items-center rounded-lg border px-3 py-1.5 text-center",
        URGENCY_CLASS[urgency(days)]
      )}
      title={`${label} · ${formatInstant(iso)}`}
    >
      <span className="font-mono text-xl leading-6 tabular-nums">{big}</span>
      <span className="text-[10px] uppercase tracking-wide opacity-80">{small}</span>
    </div>
  );
}

function Fact({ icon: Icon, children }: { icon: React.ElementType; children: React.ReactNode }) {
  return (
    <li className="flex items-start gap-2 text-xs text-text-2">
      <Icon className="mt-0.5 h-3.5 w-3.5 shrink-0 text-text-3" strokeWidth={1.75} />
      <span className="min-w-0">{children}</span>
    </li>
  );
}

export function HackathonCard({
  h,
  onEdit,
  onDelete,
  onDonePending,
}: {
  h: Hackathon;
  onEdit: () => void;
  onDelete: () => void;
  onDonePending: (item: string) => void;
}) {
  const [open, setOpen] = React.useState(false);
  const archived = ARCHIVED.has(h.status);
  const next = archived ? null : nextMilestone(h);
  const progress = eventProgress(h);
  const dated = MILESTONES.filter(([key]) => h[key]);
  const hasMore = Boolean(h.eligibility || h.answersSent || h.notes || h.signupUrl);

  return (
    <article
      className={cn(
        "group relative flex flex-col gap-3 overflow-hidden rounded-xl border border-border bg-surface p-4 pl-5 transition-colors hover:border-accent/50",
        archived && "opacity-70"
      )}
    >
      <span
        aria-hidden
        className="absolute inset-y-0 left-0 w-1"
        style={{ background: STATUS_ACCENT[h.status] }}
      />

      <header className="flex items-start gap-3">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-1.5">
            <Badge variant={HACKATHON_STATUS_TONE[h.status]}>{HACKATHON_STATUS_LABEL[h.status]}</Badge>
            {h.platform ? <Badge variant="outline">{h.platform}</Badge> : null}
          </div>
          <h3 className="mt-1.5 text-base leading-snug text-text">{h.name}</h3>
          {h.organizer ? <p className="text-xs text-text-2">{h.organizer}</p> : null}
        </div>
        {next ? <Countdown iso={next.iso} label={next.label} /> : null}
      </header>

      {next ? (
        <p className="text-xs text-text-2">
          <span className="text-text">{next.label}</span> {relativeDays(next.iso)} ·{" "}
          {formatInstant(next.iso)}
        </p>
      ) : null}

      {progress ? (
        <div className="space-y-1">
          <div className="h-1.5 overflow-hidden rounded-full bg-surface-2">
            <div
              className="h-full rounded-full bg-warning transition-all"
              style={{ width: `${progress.percent}%` }}
            />
          </div>
          <p className="text-[11px] text-text-3">
            Día {progress.day} de {progress.totalDays} · {progress.percent}%
          </p>
        </div>
      ) : null}

      <ul className="space-y-1.5">
        <Fact icon={Globe}>
          {MODALITY_LABEL[h.modality]}
          {h.location ? ` · ${h.location}` : ""}
        </Fact>
        {h.theme ? <Fact icon={Tag}>{h.theme}</Fact> : null}
        {h.prizes ? <Fact icon={Gift}>{h.prizes}</Fact> : null}
        {h.teamSize ? <Fact icon={Users}>{h.teamSize}</Fact> : null}
      </ul>

      {dated.length > 0 ? (
        <ol className="space-y-1 border-l border-border pl-3">
          {dated.map(([key, label]) => {
            const iso = h[key]!;
            const past = daysUntil(iso) < 0;
            const isNext = next?.iso === iso && next.label === label;
            return (
              <li key={key} className="relative flex items-baseline justify-between gap-3 text-xs">
                <span
                  aria-hidden
                  className={cn(
                    "absolute -left-[17px] top-1.5 h-2 w-2 rounded-full border border-surface",
                    isNext ? "bg-accent" : past ? "bg-success" : "bg-text-3"
                  )}
                />
                <span className={cn(past ? "text-text-3" : isNext ? "text-text" : "text-text-2")}>
                  {label}
                </span>
                <span className={cn("text-right", past ? "text-text-3 line-through" : "text-text-2")}>
                  {formatInstant(iso)}
                </span>
              </li>
            );
          })}
        </ol>
      ) : (
        <p className="text-xs text-text-3">Sin fechas todavía.</p>
      )}

      {h.datesConfidence !== "confirmada" ? (
        <Badge variant="warning" className="self-start">
          {DATES_CONFIDENCE_LABEL[h.datesConfidence]}
        </Badge>
      ) : null}

      {h.pending.length > 0 ? (
        <div className="rounded-lg border border-border bg-surface-2 p-2.5">
          <p className="mb-1.5 text-[11px] font-medium uppercase tracking-wide text-text-3">
            Pendiente · {h.pending.length}
          </p>
          <ul className="space-y-1.5">
            {h.pending.map((item) => (
              <li key={item}>
                <button
                  type="button"
                  onClick={() => onDonePending(item)}
                  className="group/item flex w-full items-start gap-2 text-left text-xs text-text-2 hover:text-text"
                  aria-label={`Marcar hecho: ${item}`}
                >
                  <span className="mt-px flex h-4 w-4 shrink-0 items-center justify-center rounded-[4px] border border-border bg-surface group-hover/item:border-accent">
                    <Check className="h-3 w-3 text-accent opacity-0 group-hover/item:opacity-100" />
                  </span>
                  <span>{item}</span>
                </button>
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      {open ? (
        <ul className="space-y-1.5 border-t border-border pt-3">
          {h.eligibility ? <Fact icon={ShieldCheck}>{h.eligibility}</Fact> : null}
          {h.answersSent ? (
            <li className="text-xs text-text-2">
              <span className="text-text-3">Respuestas enviadas: </span>
              {h.answersSent}
            </li>
          ) : null}
          {h.notes ? <li className="text-xs text-text-3">{h.notes}</li> : null}
          {h.signupUrl && h.signupUrl !== h.url ? (
            <li>
              <a
                className="inline-flex items-center gap-1 text-xs text-accent hover:underline"
                href={h.signupUrl}
                target="_blank"
                rel="noreferrer"
              >
                <ExternalLink className="h-3 w-3" /> Enlace de inscripción
              </a>
            </li>
          ) : null}
        </ul>
      ) : null}

      <footer className="mt-auto flex items-center justify-between gap-2 pt-1">
        <div className="flex items-center gap-1">
          {h.url ? (
            <Button asChild variant="secondary" size="sm">
              <a href={h.url} target="_blank" rel="noreferrer">
                <ExternalLink /> Abrir
              </a>
            </Button>
          ) : null}
          {hasMore ? (
            <Button variant="ghost" size="sm" onClick={() => setOpen((v) => !v)} aria-expanded={open}>
              {open ? "Menos" : "Más"}
              <ChevronDown className={cn("transition-transform", open && "rotate-180")} />
            </Button>
          ) : null}
        </div>
        <div className="flex items-center gap-0.5">
          {h.applied ? (
            <span className="mr-1 inline-flex items-center gap-1 text-[11px] text-success">
              <Check className="h-3 w-3" /> Postulado
            </span>
          ) : null}
          <Button variant="ghost" size="icon-sm" aria-label={`Editar ${h.name}`} onClick={onEdit}>
            <Pencil />
          </Button>
          <Button variant="ghost" size="icon-sm" aria-label={`Eliminar ${h.name}`} onClick={onDelete}>
            <Trash2 />
          </Button>
        </div>
      </footer>
    </article>
  );
}

