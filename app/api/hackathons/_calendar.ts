import type { Hackathon } from "@prisma/client";
import type { Tx } from "@/lib/db";
import { parseDateKey, parseTime } from "@/lib/utils";
import { HACKATHON_TZ } from "@/components/modules/hackathons/constants";

/**
 * Hackatón → eventos del calendario.
 *
 * Cada hito importante se refleja como un `CalendarEvent` marcado con
 * `source = "hackathon:<id>:<hito>"` (el campo es texto libre; así se pueden
 * actualizar o borrar sin duplicar ni tocar los eventos que creó el usuario).
 */
const MILESTONES = [
  { key: "start", field: "startsAt", label: "inicio" },
  { key: "signup-close", field: "signupClosesAt", label: "cierra la inscripción" },
  { key: "deadline", field: "submissionDueAt", label: "entrega del proyecto" },
] as const;

/** Hora por defecto cuando la fecha viene sin hora (medianoche en Bogotá). */
const DEFAULT_TIME = "09:00";

const PARTS = new Intl.DateTimeFormat("en-CA", {
  timeZone: HACKATHON_TZ,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});

/** Instante → { date: "YYYY-MM-DD", time: "HH:mm" } en hora de Bogotá. */
export function bogotaWallClock(at: Date) {
  const p = Object.fromEntries(PARTS.formatToParts(at).map((x) => [x.type, x.value]));
  const time = `${p.hour}:${p.minute}`;
  return { date: `${p.year}-${p.month}-${p.day}`, time: time === "00:00" ? DEFAULT_TIME : time };
}

const markerPrefix = (id: number) => `hackathon:${id}:`;

/** Eventos que debería tener este hackatón (ninguno si está descartado). */
export function desiredEvents(h: Hackathon) {
  if (h.status === "descartado") return [];
  return MILESTONES.flatMap(({ key, field, label }) => {
    const at = h[field];
    if (!at) return [];
    const { date, time } = bogotaWallClock(at);
    return [
      {
        source: `${markerPrefix(h.id)}${key}`,
        title: `${h.name}: ${label}`,
        date,
        time,
        location: h.location,
        notes: h.url,
      },
    ];
  });
}

/** Campos del hackatón que se reflejan en el calendario. */
const CALENDAR_FIELDS = ["name", "status", "location", "url", "startsAt", "signupClosesAt", "submissionDueAt"];

/** ¿Este PATCH toca algo que viaja al calendario? (marcar un pendiente, no). */
export const affectsCalendar = (patch: object) => CALENDAR_FIELDS.some((f) => f in patch);

/** Crea, actualiza o borra los eventos del calendario para que coincidan con el hackatón. */
export async function syncHackathonEvents(tx: Tx, h: Hackathon) {
  const wanted = desiredEvents(h);
  const existing = await tx.calendarEvent.findMany({
    where: { source: { startsWith: markerPrefix(h.id) } },
    select: { id: true, source: true },
  });

  for (const ev of wanted) {
    const data = {
      title: ev.title,
      date: parseDateKey(ev.date),
      time: parseTime(ev.time),
      location: ev.location,
      notes: ev.notes,
    };
    const found = existing.find((e) => e.source === ev.source);
    if (found) await tx.calendarEvent.update({ where: { id: found.id }, data });
    else await tx.calendarEvent.create({ data: { ...data, category: "work", source: ev.source } });
  }

  const keep = new Set(wanted.map((e) => e.source));
  const stale = existing.filter((e) => !keep.has(e.source)).map((e) => e.id);
  if (stale.length) await tx.calendarEvent.deleteMany({ where: { id: { in: stale } } });
}

/** Borra todos los eventos de un hackatón (al eliminarlo). */
export async function deleteHackathonEvents(tx: Tx, id: number) {
  await tx.calendarEvent.deleteMany({ where: { source: { startsWith: markerPrefix(id) } } });
}
