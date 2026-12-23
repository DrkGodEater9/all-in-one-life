import { withAuth } from "@/lib/auth";
import { badRequest, notFound, ok } from "@/lib/http";
import { prisma } from "@/lib/db";
import { timeInZone, todayKey } from "@/lib/tz";
import { dueOn, resolveStarts, withResolvedStart } from "@/components/modules/medications/schedule";
import { dateKeySchema, logBodySchema, parseId, queryObject, timeSchema } from "../../_lib";
import { getSettings, toDep } from "../../_server";

async function getMedication(id: number) {
  const med = await prisma.medication.findUnique({ where: { id } });
  if (!med) throw notFound("Medicamento no encontrado");
  return med;
}

/**
 * POST /api/medications/[id]/logs — marca una toma como tomada, omitida o
 * pospuesta (idempotente). Guarda la hora real en que se tomó.
 */
export const POST = withAuth<{ id: string }>(async ({ params, req }) => {
  const medicationId = parseId(params.id);
  const body = logBodySchema.parse(await req.json());
  const { date, time, status } = body;
  const med = await getMedication(medicationId);

  // "Hoy" se calcula en America/Bogota, no en UTC.
  if (date > todayKey()) {
    throw badRequest("No puedes registrar una toma de un día futuro");
  }
  if (status === "snoozed" && !body.snoozedUntil) {
    throw badRequest("Para posponer indica hasta qué hora");
  }

  const [all, settings] = await Promise.all([prisma.medication.findMany(), getSettings()]);
  const starts = resolveStarts(all.map(toDep));
  const sched = withResolvedStart(toDep(med), starts.get(med.id));
  const due = dueOn(sched, date, { moments: settings.moments });
  if (!due || !due.times.includes(time)) {
    throw badRequest("Esa toma no está programada para ese día y hora");
  }

  const actualTime = status === "taken" ? (body.actualTime ?? timeInZone()) : null;
  const snoozedUntil = status === "snoozed" ? body.snoozedUntil! : null;
  const log = await prisma.medicationLog.upsert({
    where: { medicationId_date_time: { medicationId, date, time } },
    create: { medicationId, date, time, status, actualTime, snoozedUntil },
    update: { status, actualTime, snoozedUntil, loggedAt: new Date() },
  });
  return ok(log);
});

/** DELETE /api/medications/[id]/logs?date=&time= — deshace la marca. */
export const DELETE = withAuth<{ id: string }>(async ({ params, searchParams }) => {
  const medicationId = parseId(params.id);
  const q = queryObject(searchParams);
  const date = dateKeySchema.parse(q.date);
  const time = timeSchema.parse(q.time);
  await getMedication(medicationId);
  await prisma.medicationLog.deleteMany({ where: { medicationId, date, time } });
  return ok({ success: true });
});
