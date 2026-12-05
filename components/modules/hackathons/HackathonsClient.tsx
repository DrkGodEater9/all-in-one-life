"use client";

import * as React from "react";
import { CalendarClock, ExternalLink, Pencil, Plus, Trash2, Trophy } from "lucide-react";
import { api, ApiClientError } from "@/lib/api";
import { Badge, Button, EmptyState, Skeleton, toast } from "@/components/ui";
import {
  DATES_CONFIDENCE_LABEL,
  HACKATHON_STATUS_LABEL,
  HACKATHON_STATUS_TONE,
  MODALITY_LABEL,
} from "./constants";
import { HackathonDialog } from "./HackathonDialog";
import type { Hackathon } from "./types";
import {
  ARCHIVED,
  MILESTONES,
  daysUntil,
  formatInstant,
  nextMilestone,
  relativeDays,
  sortHackathons,
} from "./utils";

type Filter = "active" | "all" | "archived";
const FILTERS: [Filter, string][] = [
  ["active", "Activos"],
  ["all", "Todos"],
  ["archived", "Archivados"],
];

function errorMessage(e: unknown) {
  return e instanceof ApiClientError ? e.message : "Inténtalo de nuevo";
}

function HackathonCard({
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
  const next = ARCHIVED.has(h.status) ? null : nextMilestone(h);
  const dates = MILESTONES.filter(([key]) => h[key]);
  const facts: [string, string | null][] = [
    ["Temática", h.theme],
    ["Premios", h.prizes],
    ["Equipo", h.teamSize],
    ["Elegibilidad", h.eligibility],
  ];

  return (
    <article className="space-y-3 rounded-lg border border-border bg-surface p-4">
      <header className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 className="text-sm font-medium text-text">{h.name}</h3>
          <p className="mt-0.5 text-xs text-text-2">
            {[h.organizer, h.platform, h.location].filter(Boolean).join(" · ")}
          </p>
        </div>
        <div className="flex shrink-0 gap-1">
          <Button variant="ghost" size="icon-sm" aria-label="Editar" onClick={onEdit}>
            <Pencil />
          </Button>
          <Button variant="ghost" size="icon-sm" aria-label="Eliminar" onClick={onDelete}>
            <Trash2 />
          </Button>
        </div>
      </header>

      <div className="flex flex-wrap gap-1.5">
        <Badge variant={HACKATHON_STATUS_TONE[h.status]}>{HACKATHON_STATUS_LABEL[h.status]}</Badge>
        <Badge variant="outline">{MODALITY_LABEL[h.modality]}</Badge>
        {h.datesConfidence !== "confirmada" ? (
          <Badge variant="warning">{DATES_CONFIDENCE_LABEL[h.datesConfidence]}</Badge>
        ) : null}
      </div>

      {next ? (
        <p className="flex items-center gap-1.5 text-xs text-accent">
          <CalendarClock className="h-3.5 w-3.5" />
          {next.label} {relativeDays(next.iso)} · {formatInstant(next.iso)}
        </p>
      ) : null}

      {dates.length > 0 ? (
        <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-xs">
          {dates.map(([key, label]) => (
            <React.Fragment key={key}>
              <dt className="text-text-3">{label}</dt>
              <dd className={daysUntil(h[key]!) < 0 ? "text-text-3" : "text-text"}>
                {formatInstant(h[key])}
              </dd>
            </React.Fragment>
          ))}
        </dl>
      ) : (
        <p className="text-xs text-text-3">Sin fechas todavía.</p>
      )}

      {facts.some(([, v]) => v) ? (
        <dl className="space-y-1 text-xs">
          {facts
            .filter(([, v]) => v)
            .map(([label, value]) => (
              <div key={label} className="flex gap-2">
                <dt className="w-20 shrink-0 text-text-3">{label}</dt>
                <dd className="text-text-2">{value}</dd>
              </div>
            ))}
        </dl>
      ) : null}

      {h.pending.length > 0 ? (
        <div className="rounded-md border border-border bg-surface-2 p-2.5">
          <p className="mb-1.5 text-xs font-medium text-text">Pendiente</p>
          <ul className="space-y-1">
            {h.pending.map((item) => (
              <li key={item} className="flex items-start gap-2 text-xs text-text-2">
                <input
                  type="checkbox"
                  className="mt-0.5"
                  aria-label={`Marcar hecho: ${item}`}
                  onChange={() => onDonePending(item)}
                />
                <span>{item}</span>
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      {h.notes ? <p className="text-xs text-text-3">{h.notes}</p> : null}

      {h.url || h.signupUrl ? (
        <div className="flex flex-wrap gap-3 text-xs">
          {h.url ? (
            <a
              className="inline-flex items-center gap-1 text-accent hover:underline"
              href={h.url}
              target="_blank"
              rel="noreferrer"
            >
              <ExternalLink className="h-3 w-3" /> Página
            </a>
          ) : null}
          {h.signupUrl && h.signupUrl !== h.url ? (
            <a
              className="inline-flex items-center gap-1 text-accent hover:underline"
              href={h.signupUrl}
              target="_blank"
              rel="noreferrer"
            >
              <ExternalLink className="h-3 w-3" /> Inscripción
            </a>
          ) : null}
        </div>
      ) : null}
    </article>
  );
}

export function HackathonsClient() {
  const [items, setItems] = React.useState<Hackathon[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [filter, setFilter] = React.useState<Filter>("active");
  const [dialogOpen, setDialogOpen] = React.useState(false);
  const [editing, setEditing] = React.useState<Hackathon | null>(null);

  const load = React.useCallback(() => {
    api
      .get<Hackathon[]>("/hackathons")
      .then(setItems)
      .catch((error: unknown) =>
        toast({
          variant: "destructive",
          title: "No se pudieron cargar los hackatones",
          description: errorMessage(error),
        })
      )
      .finally(() => setLoading(false));
  }, []);

  React.useEffect(load, [load]);

  const sorted = React.useMemo(() => sortHackathons(items), [items]);
  const visible = sorted.filter((h) =>
    filter === "all" ? true : filter === "archived" ? ARCHIVED.has(h.status) : !ARCHIVED.has(h.status)
  );

  const active = items.filter((h) => !ARCHIVED.has(h.status));
  const stats = [
    { label: "Activos", value: active.length },
    { label: "Inscritos", value: active.filter((h) => h.applied).length },
    { label: "Por abrir", value: active.filter((h) => h.status === "aun_no_abre").length },
    { label: "Pendientes", value: active.reduce((n, h) => n + h.pending.length, 0) },
  ];

  async function donePending(h: Hackathon, item: string) {
    const snapshot = items;
    const pending = h.pending.filter((p) => p !== item);
    setItems((prev) => prev.map((x) => (x.id === h.id ? { ...x, pending } : x)));
    try {
      await api.patch(`/hackathons/${h.id}`, { pending });
    } catch (error) {
      setItems(snapshot);
      toast({ variant: "destructive", title: "No se pudo actualizar", description: errorMessage(error) });
    }
  }

  async function remove(h: Hackathon) {
    if (!window.confirm(`¿Eliminar el hackatón "${h.name}"?`)) return;
    try {
      await api.delete(`/hackathons/${h.id}`);
      toast({ title: "Hackatón eliminado" });
      load();
    } catch (error) {
      toast({ variant: "destructive", title: "No se pudo eliminar", description: errorMessage(error) });
    }
  }

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {stats.map((s) => (
          <div key={s.label} className="rounded-lg border border-border bg-surface p-3">
            <p className="font-mono text-2xl tabular-nums text-text">{s.value}</p>
            <p className="mt-0.5 text-xs text-text-2">{s.label}</p>
          </div>
        ))}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex gap-1">
          {FILTERS.map(([value, label]) => (
            <Button
              key={value}
              size="sm"
              variant={filter === value ? "secondary" : "ghost"}
              onClick={() => setFilter(value)}
            >
              {label}
            </Button>
          ))}
        </div>
        <Button
          size="sm"
          onClick={() => {
            setEditing(null);
            setDialogOpen(true);
          }}
        >
          <Plus className="h-4 w-4" />
          Nuevo hackatón
        </Button>
      </div>

      {loading ? (
        <div className="grid gap-4 md:grid-cols-2">
          <Skeleton className="h-56 w-full" />
          <Skeleton className="h-56 w-full" />
        </div>
      ) : visible.length === 0 ? (
        <EmptyState
          icon={Trophy}
          title={items.length === 0 ? "Aún no hay hackatones" : "Nada en esta vista"}
          description="Agrega los hackatones que sigas con sus fechas y lo que te falta por hacer."
        />
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {visible.map((h) => (
            <HackathonCard
              key={h.id}
              h={h}
              onEdit={() => {
                setEditing(h);
                setDialogOpen(true);
              }}
              onDelete={() => void remove(h)}
              onDonePending={(item) => void donePending(h, item)}
            />
          ))}
        </div>
      )}

      <HackathonDialog
        open={dialogOpen}
        initial={editing}
        onOpenChange={setDialogOpen}
        onSaved={load}
      />
    </div>
  );
}
