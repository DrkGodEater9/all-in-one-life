import * as React from "react";
import { CalendarDays, ChevronRight } from "lucide-react";
import { Badge, Button, EmptyState } from "@/components/ui";
import { HACKATHON_STATUS_LABEL, HACKATHON_STATUS_TONE, HACKATHON_TZ } from "./constants";
import type { Hackathon } from "./types";
import { agenda, daysUntil, relativeDays, urgency, type AgendaWhen } from "./utils";

const MONTH_FMT = new Intl.DateTimeFormat("es-CO", { timeZone: HACKATHON_TZ, month: "long", year: "numeric" });
const DAY_FMT = new Intl.DateTimeFormat("es-CO", { timeZone: HACKATHON_TZ, day: "numeric" });
const WEEKDAY_FMT = new Intl.DateTimeFormat("es-CO", { timeZone: HACKATHON_TZ, weekday: "short" });
const HOUR_FMT = new Intl.DateTimeFormat("es-CO", {
  timeZone: HACKATHON_TZ,
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});

const DAY_TONE = {
  today: "border-danger/40 bg-danger/10 text-danger",
  soon: "border-warning/40 bg-warning/10 text-warning",
  later: "border-border bg-surface-2 text-text",
} as const;

const WHEN_LABEL: Record<AgendaWhen, string> = { upcoming: "Próximas", past: "Pasadas" };

/** Hitos agrupados por mes: "qué se me viene" y "qué ya pasó". */
export function HackathonTimeline({
  items,
  onOpen,
  onClearFilters,
}: {
  items: Hackathon[];
  onOpen: (h: Hackathon) => void;
  onClearFilters?: () => void;
}) {
  const [choice, setChoice] = React.useState<AgendaWhen | null>(null);
  const lists = { upcoming: agenda(items, "upcoming"), past: agenda(items, "past") };
  // Sin elegir nada: lo que viene; si no viene nada, lo que ya pasó.
  const when = choice ?? (lists.upcoming.length === 0 && lists.past.length > 0 ? "past" : "upcoming");
  const rows = lists[when];

  const toggle = (
    <div className="flex flex-wrap gap-2" role="group" aria-label="Qué fechas ver">
      {(["upcoming", "past"] as const).map((w) => (
        <Button
          key={w}
          variant={w === when ? "secondary" : "ghost"}
          size="sm"
          aria-pressed={w === when}
          onClick={() => setChoice(w)}
        >
          {WHEN_LABEL[w]}
          <span className="font-mono tabular-nums">{lists[w].length}</span>
        </Button>
      ))}
    </div>
  );

  const empty = (
      <EmptyState
        icon={CalendarDays}
        title={when === "past" ? "No hay fechas pasadas" : "No hay fechas por venir"}
        description={
          onClearFilters
            ? `Ningún hackatón de esta búsqueda tiene fechas ${when === "past" ? "pasadas" : "futuras"}.`
            : "Agrega fechas a tus hackatones para verlas aquí en orden."
        }
        action={
          onClearFilters ? (
            <Button variant="outline" size="sm" onClick={onClearFilters}>
              Limpiar filtros
            </Button>
          ) : undefined
        }
      />
  );

  const groups = new Map<string, typeof rows>();
  for (const item of rows) {
    const key = MONTH_FMT.format(new Date(item.iso));
    groups.set(key, [...(groups.get(key) ?? []), item]);
  }

  return (
    <div className="max-w-3xl space-y-6">
      {toggle}
      {rows.length === 0 ? empty : null}
      {[...groups].map(([month, rows]) => (
        <section key={month}>
          <h3 className="mb-2 text-sm font-medium text-text first-letter:uppercase">{month}</h3>
          <ul className="space-y-2">
            {rows.map(({ iso, label, hackathon: h }) => {
              const date = new Date(iso);
              const hour = HOUR_FMT.format(date);
              return (
                <li key={`${h.id}-${label}`}>
                  <button
                    type="button"
                    onClick={() => onOpen(h)}
                    className="flex w-full items-center gap-3 rounded-lg border border-border bg-surface p-3 text-left transition-colors hover:border-accent/50"
                  >
                    <span
                      className={`flex h-12 w-12 shrink-0 flex-col items-center justify-center rounded-lg border ${DAY_TONE[when === "past" ? "later" : urgency(daysUntil(iso))]}`}
                    >
                      <span className="font-mono text-lg leading-5 tabular-nums">{DAY_FMT.format(date)}</span>
                      <span className="text-[11px] uppercase">{WEEKDAY_FMT.format(date)}</span>
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block break-words text-sm font-medium text-text">{h.name}</span>
                      <span className="block text-xs text-text-2">
                        {label} {relativeDays(iso)}
                        {hour !== "00:00" ? ` · ${hour}` : ""}
                      </span>
                      <Badge variant={HACKATHON_STATUS_TONE[h.status]} className="mt-1">
                        {HACKATHON_STATUS_LABEL[h.status]}
                      </Badge>
                    </span>
                    <ChevronRight aria-hidden className="h-4 w-4 shrink-0 text-text-3" />
                    <span className="sr-only">Editar hackatón</span>
                  </button>
                </li>
              );
            })}
          </ul>
        </section>
      ))}
    </div>
  );
}
