import { withAuth } from "@/lib/auth";
import { badRequest, notFound, ok } from "@/lib/http";
import { prisma } from "@/lib/db";
import { addDays, dueOn, type Phase } from "@/components/modules/medications/schedule";
import { dateKeySchema, logBodySchema, parseId, queryObject, timeSchema } from "../../_lib";

async function getMedication(id: number) {
  const med = await prisma.medication.findUnique({ where: { id } });
  if (!med) throw notFound("Medicamento no encontrado");
  return med;
}

/** POST /api/medications/[id]/logs — marca una toma como tomada u omitida (idempotente). */
export const POST = withAuth<{ id: string }>(async ({ params, req }) => {
  const medicationId = parseId(params.id);
  const { date, time, status } = logBodySchema.parse(await req.json());
  const med = await getMedication(medicationId);

  // Un día de margen por las zonas horarias (el cliente manda su fecha local).
  if (date > addDays(new Date().toISOString().slice(0, 10), 1)) {
    throw badRequest("No puedes registrar una toma de un día futuro");
  }
  const due = dueOn(
    { startDate: med.startDate, repeat: med.repeat, active: med.active, phases: med.phases as unknown as Phase[] },
    date
  );
  if (!due || !due.times.includes(time)) {
    throw badRequest("Esa toma no está programada para ese día y hora");
  }
  const log = await prisma.medicationLog.upsert({
    where: { medicationId_date_time: { medicationId, date, time } },
    create: { medicationId, date, time, status },
    update: { status, loggedAt: new Date() },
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
