import { withAuth } from "@/lib/auth";
import { ok } from "@/lib/http";
import { prisma } from "@/lib/db";
import { todayKey } from "@/lib/tz";
import {
  addDays,
  dueOn,
  nextDueDate,
  START_ERROR_LABEL,
  type Phase,
} from "@/components/modules/medications/schedule";
import {
  estimateSupply,
  prescriptionAlerts,
  supplyAlert,
  type MedAlert,
} from "@/components/modules/medications/alerts";
import { dateKeySchema, queryObject } from "../_lib";
import { loadSchedules } from "../_server";

const UPCOMING_LIMIT_DAYS = 60;

/**
 * GET /api/medications/today?date=YYYY-MM-DD (por defecto, hoy en America/Bogota)
 *
 * - `doses`: cada toma que toca ese día, con su estado, hora real y avisos. Si
 *   ya marcaste una toma y luego cambiaste la pauta, esa marca sigue
 *   apareciendo (`extra: true`) para que el historial no se pierda.
 * - `alternates`: productos para intercalar los días que el principal no toca.
 * - `upcoming`: medicamentos que ese día no tienen toma, con su próxima fecha.
 * - `notStarted`: medicamentos sin iniciar (para el botón "Iniciar ahora").
 * - `alerts`: fórmulas por vencer, controles próximos y tubos por acabarse.
 */
export const GET = withAuth(async ({ searchParams }) => {
  const q = queryObject(searchParams);
  const today = todayKey();
  const date = dateKeySchema.parse(q.date ?? today);

  const { entries, settings, ctx } = await loadSchedules();
  const logs = await prisma.medicationLog.findMany({ where: { date } });
  const logByKey = new Map(logs.map((l) => [`${l.medicationId}|${l.time}`, l]));

  const doses: Array<Record<string, unknown> & { time: string; name: string }> = [];
  const upcoming: Array<{ medicationId: number; name: string; color: string; nextDate: string }> = [];
  const alternates: Array<{ medicationId: number; name: string; color: string; use: string; bodyZone: string | null }> = [];
  const notStarted: Array<{ medicationId: number; name: string; color: string; waiting: string | null }> = [];

  for (const { med: m, res, sched } of entries) {
    const phases = m.phases as unknown as Phase[];
    const due = dueOn(sched, date, ctx);
    const scheduled = new Set(due?.times ?? []);

    const base = {
      medicationId: m.id,
      name: m.name,
      form: m.form,
      color: m.color,
      instructions: m.instructions,
      howToTake: m.howToTake,
      bodyZone: m.bodyZone,
      doseUnit: m.doseUnit,
      warnings: (m.warnings as unknown as string[]) ?? [],
      phaseCount: phases.length,
    };
    const statusOf = (time: string) => {
      const l = logByKey.get(`${m.id}|${time}`);
      return {
        status: l?.status ?? "pending",
        actualTime: l?.actualTime ?? null,
        snoozedUntil: l?.snoozedUntil ?? null,
      };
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
          ...statusOf(time),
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
        ...statusOf(l.time),
      });
    }

    const started = Boolean(sched.startDate);
    if (m.active && !started && !res?.dependent) {
      notStarted.push({ medicationId: m.id, name: m.name, color: m.color, waiting: null });
    } else if (m.active && !started && res?.dependent) {
      notStarted.push({
        medicationId: m.id,
        name: m.name,
        color: m.color,
        waiting: res.error ? START_ERROR_LABEL[res.error] : "Espera a otro medicamento",
      });
    }

    if (m.active && started && !due) {
      const next = nextDueDate(sched, addDays(date, 1), UPCOMING_LIMIT_DAYS, ctx);
      if (next) upcoming.push({ medicationId: m.id, name: m.name, color: m.color, nextDate: next });
      // Días que no toca el principal: se usa el producto para intercalar.
      const courseRunning = !sched.pausedUntil || date > sched.pausedUntil;
      if (m.alternateWith && courseRunning && sched.startDate && date >= sched.startDate) {
        alternates.push({
          medicationId: m.id,
          name: m.name,
          color: m.color,
          use: m.alternateWith,
          bodyZone: m.bodyZone,
        });
      }
    }
  }

  // Alertas (siempre respecto a hoy real, no al día que se está viendo).
  const alerts: MedAlert[] = [];
  const prescriptions = await prisma.prescription.findMany();
  for (const p of prescriptions) alerts.push(...prescriptionAlerts(p, today));
  for (const { med: m, sched } of entries) {
    if (!m.active || m.quantity == null) continue;
    const a = supplyAlert(m.name, m.id, estimateSupply(sched, m.quantity, m.perDose ?? 1, today, ctx));
    if (a) alerts.push(a);
  }

  doses.sort((a, b) => a.time.localeCompare(b.time) || a.name.localeCompare(b.name));
  upcoming.sort((a, b) => a.nextDate.localeCompare(b.nextDate) || a.name.localeCompare(b.name));
  return ok({ date, doses, upcoming, alternates, notStarted, alerts, settings });
});
