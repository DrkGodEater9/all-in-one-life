"use client";

import * as React from "react";
import {
  Check,
  ChevronDown,
  ExternalLink,
  MoreVertical,
  Pencil,
  Trash2,
} from "lucide-react";
import {
  Badge,
  Button,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui";
import { cn } from "@/lib/utils";
import {
  DATES_CONFIDENCE_LABEL,
  HACKATHON_RESULT_LABEL,
  HACKATHON_RESULT_TONE,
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

/** Pendientes visibles sin desplegar. */
const PENDING_PREVIEW = 3;

function Detail({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <dt className="text-[11px] text-text-3">{label}</dt>
      <dd className="whitespace-pre-line break-words text-xs text-text-2">{children}</dd>
    </div>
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
  const [allPending, setAllPending] = React.useState(false);
  const detailsId = React.useId();

  const archived = ARCHIVED.has(h.status);
  const next = archived ? null : nextMilestone(h);
  const progress = eventProgress(h);
  const dated = MILESTONES.filter(([key]) => h[key]);
  const signupLink = h.signupUrl && h.signupUrl !== h.url ? h.signupUrl : null;
  const result = h.status === "finalizado" ? h.result : null;
  const projectLinks = [
    { label: "Proyecto", href: h.projectUrl },
    { label: "Repositorio", href: h.repoUrl },
    { label: "Demo", href: h.demoUrl },
  ].filter((l): l is { label: string; href: string } => Boolean(l.href));
  const hasDetails = Boolean(
    dated.length ||
      h.theme ||
      h.prizes ||
      h.teamSize ||
      h.eligibility ||
      h.appliedAt ||
      h.answersSent ||
      h.notes ||
      h.teammates ||
      h.learnings ||
      projectLinks.length ||
      signupLink
  );
  const meta = [h.organizer, h.platform, MODALITY_LABEL[h.modality], h.location]
    .filter(Boolean)
    .join(" · ");
  const pending = allPending ? h.pending : h.pending.slice(0, PENDING_PREVIEW);
  const hidden = h.pending.length - PENDING_PREVIEW;

  return (
    <article
      className={cn(
        "relative flex min-w-0 flex-col gap-3 overflow-hidden rounded-xl border border-border bg-surface p-4 pl-5 transition-colors hover:border-accent/50",
        archived && "opacity-70"
      )}
    >
      <span
        aria-hidden
        className="absolute inset-y-0 left-0 w-1"
        style={{ background: STATUS_ACCENT[h.status] }}
      />

      <header className="flex items-start gap-2">
        <div className="min-w-0 flex-1">
          <h3 className="break-words text-base font-medium leading-snug text-text">{h.name}</h3>
          <p className="mt-0.5 break-words text-xs text-text-2">{meta}</p>
          <div className="mt-2 flex flex-wrap items-center gap-1.5">
            <Badge variant={HACKATHON_STATUS_TONE[h.status]}>{HACKATHON_STATUS_LABEL[h.status]}</Badge>
            {result ? (
              <Badge variant={HACKATHON_RESULT_TONE[result]}>{HACKATHON_RESULT_LABEL[result]}</Badge>
            ) : null}
            {h.applied && h.status !== "inscrito" ? (
              <Badge variant="success">
                <Check /> Ya inscrito
              </Badge>
            ) : null}
            {h.datesConfidence !== "confirmada" ? (
              <Badge variant="warning">{DATES_CONFIDENCE_LABEL[h.datesConfidence]}</Badge>
            ) : null}
          </div>
        </div>
        <DropdownMenu modal={false}>
          <DropdownMenuTrigger asChild>
            <Button
              variant="ghost"
              size="icon-sm"
              className="tap-target -mr-1 shrink-0"
              aria-label={`Acciones de ${h.name}`}
            >
              <MoreVertical />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuItem onSelect={onEdit} className="min-h-10">
              <Pencil /> Editar hackatón
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem onSelect={onDelete} className="min-h-10 text-danger">
              <Trash2 /> Eliminar hackatón
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </header>

      {/* Lo que más importa: qué viene y cuánto falta. */}
      {next ? (
        <div className={cn("rounded-lg border px-3 py-2", URGENCY_CLASS[urgency(daysUntil(next.iso))])}>
          <p className="text-lg font-medium leading-6">
            {next.label} {relativeDays(next.iso)}
          </p>
          <p className="mt-0.5 text-xs text-text-2">{formatInstant(next.iso)}</p>
          {progress ? (
            <div className="mt-2 space-y-1">
              <div className="h-1.5 overflow-hidden rounded-full bg-surface">
                <div
                  className="h-full rounded-full bg-warning transition-all"
                  style={{ width: `${progress.percent}%` }}
                />
              </div>
              <p className="text-[11px] text-text-2">
                Día {progress.day} de {progress.totalDays} · {progress.percent}%
              </p>
            </div>
          ) : null}
        </div>
      ) : dated.length === 0 ? (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-xs text-text-3">Sin fechas todavía.</p>
          {!archived ? (
            <Button variant="outline" size="sm" onClick={onEdit}>
              Agregar fechas
            </Button>
          ) : null}
        </div>
      ) : !archived ? (
        <p className="text-xs text-text-3">No quedan fechas por venir.</p>
      ) : null}

      {h.status === "finalizado" && !h.result ? (
        <Button variant="outline" size="sm" className="self-start" onClick={onEdit}>
          Registrar resultado
        </Button>
      ) : null}

      {h.pending.length > 0 ? (
        <section aria-label="Pendientes">
          <h4 className="mb-1 text-xs font-medium text-text">Pendientes ({h.pending.length})</h4>
          <ul>
            {pending.map((item, i) => (
              <li key={`${i}-${item}`}>
                <button
                  type="button"
                  onClick={() => onDonePending(item)}
                  className="group/item flex w-full items-start gap-2 rounded-md py-1 text-left text-sm text-text-2 hover:text-text [@media(pointer:coarse)]:min-h-11 [@media(pointer:coarse)]:items-center"
                  aria-label={`Marcar hecho: ${item}`}
                >
                  <span className="mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-[4px] border border-border bg-surface-2 [@media(hover:hover)]:group-hover/item:border-accent">
                    <Check className="h-3 w-3 text-accent opacity-0 group-focus-visible/item:opacity-100 [@media(hover:hover)]:group-hover/item:opacity-100" />
                  </span>
                  <span className="min-w-0 break-words">{item}</span>
                </button>
              </li>
            ))}
          </ul>
          {hidden > 0 ? (
            <Button variant="ghost" size="sm" onClick={() => setAllPending((v) => !v)} aria-expanded={allPending}>
              {allPending ? "Ver menos pendientes" : `Ver ${hidden} más`}
            </Button>
          ) : null}
        </section>
      ) : null}

      {open ? (
        <div id={detailsId} className="space-y-3 border-t border-border pt-3">
          {dated.length > 0 ? (
            <ol className="space-y-1">
              {dated.map(([key, label]) => {
                const iso = h[key]!;
                const past = daysUntil(iso) < 0;
                const isNext = next?.iso === iso && next.label === label;
                return (
                  <li
                    key={key}
                    className={cn(
                      "flex items-baseline justify-between gap-3 text-xs",
                      past ? "text-text-3" : isNext ? "font-medium text-text" : "text-text-2"
                    )}
                  >
                    <span>{label}</span>
                    <span className={cn("text-right", past && "line-through")}>
                      {formatInstant(iso)}
                      {past ? <span className="sr-only"> (ya pasó)</span> : null}
                    </span>
                  </li>
                );
              })}
            </ol>
          ) : null}
          <dl className="space-y-2">
            {h.teammates ? <Detail label="Con quién participé">{h.teammates}</Detail> : null}
            {h.learnings ? <Detail label="Qué aprendí">{h.learnings}</Detail> : null}
            {h.theme ? <Detail label="Temática">{h.theme}</Detail> : null}
            {h.prizes ? <Detail label="Premios">{h.prizes}</Detail> : null}
            {h.teamSize ? <Detail label="Tamaño de equipo">{h.teamSize}</Detail> : null}
            {h.eligibility ? <Detail label="Quién puede participar">{h.eligibility}</Detail> : null}
            {h.appliedAt ? <Detail label="Te inscribiste el">{formatInstant(h.appliedAt)}</Detail> : null}
            {h.answersSent ? <Detail label="Respuestas enviadas">{h.answersSent}</Detail> : null}
            {h.notes ? <Detail label="Notas">{h.notes}</Detail> : null}
          </dl>
          {projectLinks.length > 0 ? (
            <ul className="flex flex-wrap gap-x-4 gap-y-1">
              {projectLinks.map((l) => (
                <li key={l.label}>
                  <a
                    className="inline-flex items-center gap-1 py-1 text-xs text-accent hover:underline [@media(pointer:coarse)]:min-h-10"
                    href={l.href}
                    target="_blank"
                    rel="noreferrer"
                  >
                    <ExternalLink className="h-3 w-3" /> {l.label}
                  </a>
                </li>
              ))}
            </ul>
          ) : null}
          {signupLink ? (
            <a
              className="inline-flex items-center gap-1 py-1 text-xs text-accent hover:underline"
              href={signupLink}
              target="_blank"
              rel="noreferrer"
            >
              <ExternalLink className="h-3 w-3" /> Enlace de inscripción
            </a>
          ) : null}
        </div>
      ) : null}

      {h.url || hasDetails ? (
        <footer className="mt-auto flex flex-wrap items-center justify-between gap-2 pt-1">
          {h.url ? (
            <Button asChild variant="secondary" size="sm">
              <a href={h.url} target="_blank" rel="noreferrer">
                <ExternalLink /> Abrir página
              </a>
            </Button>
          ) : (
            <span />
          )}
          {hasDetails ? (
            <Button
              variant="ghost"
              size="sm"
              onClick={() => setOpen((v) => !v)}
              aria-expanded={open}
              aria-controls={open ? detailsId : undefined}
            >
              {open ? "Ocultar detalles" : "Ver detalles"}
              <ChevronDown className={cn("transition-transform", open && "rotate-180")} />
            </Button>
          ) : null}
        </footer>
      ) : null}
    </article>
  );
}
