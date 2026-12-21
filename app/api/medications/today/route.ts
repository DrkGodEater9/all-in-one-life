import { withAuth } from "@/lib/auth";
import { ok } from "@/lib/http";
import { prisma } from "@/lib/db";
import {
  addDays,
  dueOn,
  nextDueDate,
  type Phase,
  type ScheduleMed,
} from "@/components/modules/medications/schedule";
import { dateKeySchema, queryObject } from "../_lib";

const UPCOMING_LIMIT_DAYS = 60;

/**
 * GET /api/medications/today?date=YYYY-MM-DD (por defecto, hoy en UTC; el
 * frontend siempre manda su fecha local).
 *
 * - `doses`: cada toma que toca ese día, con su estado. Si ya marcaste una toma
 *   y luego cambiaste la pauta, esa marca sigue apareciendo (`extra: true`)
 *   para que el historial no se pierda.
 * - `upcoming`: medicamentos activos que ese día no tienen toma, con su
 *   próxima fecha (hasta 60 días), para saber qué viene.
 */
export const GET = withAuth(async ({ searchParams }) => {
  const q = queryObject(searchParams);
  const date = dateKeySchema.parse(q.date ?? new Date().toISOString().slice(0, 10));

  const meds = await prisma.medication.findMany({ orderBy: { id: "asc" } });
  const logs = await prisma.medicationLog.findMany({ where: { date } });
  const logByKey = new Map(logs.map((l) => [`${l.medicationId}|${l.time}`, l]));

  const asSchedule = (m: (typeof meds)[number]): ScheduleMed => ({
    startDate: m.startDate,
    repeat: m.repeat,
    active: m.active,
    phases: m.phases as unknown as Phase[],
  });

  const doses: Array<Record<string, unknown> & { time: string; name: string }> = [];
  const upcoming: Array<{ medicationId: number; name: string; color: string; nextDate: string }> = [];

  for (const m of meds) {
    const phases = m.phases as unknown as Phase[];
    const due = dueOn(asSchedule(m), date);
    const scheduled = new Set(due?.times ?? []);

    const base = {
      medicationId: m.id,
      name: m.name,
      form: m.form,
      color: m.color,
      instructions: m.instructions,
      phaseCount: phases.length,
    };

    if (due) {
      for (const time of due.times) {
        doses.push({
          ...base,
          dose: due.dose ?? m.dose,
          time,
          phaseLabel: due.phase.label ?? null,
          phaseIndex: due.phaseIndex,
          dayInPhase: due.dayInPhase,
          phaseDays: due.phaseDays,
          dayOfCourse: due.dayOfCourse,
          extra: false,
          status: logByKey.get(`${m.id}|${time}`)?.status ?? "pending",
        });
      }
    }

    // Marcas de tomas que ya no están en la pauta (cambió horas, fase o estado).
    for (const l of logs) {
      if (l.medicationId !== m.id || scheduled.has(l.time)) continue;
      doses.push({
        ...base,
        dose: m.dose,
        time: l.time,
        phaseLabel: null,
        phaseIndex: 0,
        dayInPhase: 0,
        phaseDays: null,
        dayOfCourse: 0,
        extra: true,
        status: l.status,
      });
    }

    if (m.active && !due) {
      const from = addDays(date, 1);
      const next = nextDueDate(asSchedule(m), from, UPCOMING_LIMIT_DAYS);
      if (next) upcoming.push({ medicationId: m.id, name: m.name, color: m.color, nextDate: next });
    }
  }

  doses.sort((a, b) => a.time.localeCompare(b.time) || a.name.localeCompare(b.name));
  upcoming.sort((a, b) => a.nextDate.localeCompare(b.nextDate) || a.name.localeCompare(b.name));
  return ok({ date, doses, upcoming });
});
