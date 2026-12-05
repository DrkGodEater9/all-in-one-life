import { CalendarDays } from "lucide-react";
import { Badge, EmptyState } from "@/components/ui";
import { HACKATHON_STATUS_LABEL, HACKATHON_STATUS_TONE, HACKATHON_TZ } from "./constants";
import type { Hackathon } from "./types";
import { daysUntil, formatInstant, relativeDays, upcomingAgenda, urgency } from "./utils";

const MONTH_FMT = new Intl.DateTimeFormat("es-CO", { timeZone: HACKATHON_TZ, month: "long", year: "numeric" });
const DAY_FMT = new Intl.DateTimeFormat("es-CO", { timeZone: HACKATHON_TZ, day: "numeric" });
const WEEKDAY_FMT = new Intl.DateTimeFormat("es-CO", { timeZone: HACKATHON_TZ, weekday: "short" });

const DAY_TONE = {
  today: "border-danger/40 bg-danger/10 text-danger",
  soon: "border-warning/40 bg-warning/10 text-warning",
  later: "border-border bg-surface-2 text-text",
} as const;

/** Todos los hitos que vienen, agrupados por mes: "qué se me viene". */
export function HackathonTimeline({ items }: { items: Hackathon[] }) {
  const agenda = upcomingAgenda(items);

  if (agenda.length === 0) {
    return (
      <EmptyState
        icon={CalendarDays}
        title="No hay fechas por venir"
        description="Agrega fechas a tus hackatones o cambia los filtros."
      />
    );
  }

  const groups = new Map<string, typeof agenda>();
  for (const item of agenda) {
    const key = MONTH_FMT.format(new Date(item.iso));
    groups.set(key, [...(groups.get(key) ?? []), item]);
  }

  return (
    <div className="space-y-6">
      {[...groups].map(([month, rows]) => (
        <section key={month}>
          <h3 className="mb-2 text-xs font-medium uppercase tracking-wide text-text-3">{month}</h3>
          <ul className="space-y-2">
            {rows.map(({ iso, label, hackathon: h }) => (
              <li
                key={`${h.id}-${label}`}
                className="flex items-center gap-3 rounded-lg border border-border bg-surface p-3"
              >
                <div
                  className={`flex h-12 w-12 shrink-0 flex-col items-center justify-center rounded-lg border ${DAY_TONE[urgency(daysUntil(iso))]}`}
                >
                  <span className="font-mono text-lg leading-5 tabular-nums">{DAY_FMT.format(new Date(iso))}</span>
                  <span className="text-[10px] uppercase">{WEEKDAY_FMT.format(new Date(iso))}</span>
                </div>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm text-text">{label}</p>
                  <p className="truncate text-xs text-text-2">
                    {h.name} · {formatInstant(iso)}
                  </p>
                </div>
                <div className="flex shrink-0 flex-col items-end gap-1">
                  <Badge variant={HACKATHON_STATUS_TONE[h.status]}>{HACKATHON_STATUS_LABEL[h.status]}</Badge>
                  <span className="text-[11px] text-text-3">{relativeDays(iso)}</span>
                </div>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}
