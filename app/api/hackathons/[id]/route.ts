import { withAuth } from "@/lib/auth";
import { notFound, ok } from "@/lib/http";
import { prisma } from "@/lib/db";
import { affectsCalendar, deleteHackathonEvents, syncHackathonEvents } from "../_calendar";
import { bodyToData, hackathonBodySchema, parseId, toHackathonDTO } from "../_lib";

const patchSchema = hackathonBodySchema
  .partial()
  .refine((v) => Object.keys(v).length > 0, { message: "Nada que actualizar" });

async function assertExists(id: number) {
  if (!(await prisma.hackathon.findUnique({ where: { id }, select: { id: true } }))) {
    throw notFound("Hackatón no encontrado");
  }
}

/** GET /api/hackathons/[id] */
export const GET = withAuth<{ id: string }>(async ({ params }) => {
  const row = await prisma.hackathon.findUnique({ where: { id: parseId(params.id) } });
  if (!row) throw notFound("Hackatón no encontrado");
  return ok(toHackathonDTO(row));
});

/** PATCH /api/hackathons/[id] — solo cambia los campos enviados; null borra la fecha/texto. */
export const PATCH = withAuth<{ id: string }>(async ({ params, req }) => {
  const id = parseId(params.id);
  const data = patchSchema.parse(await req.json());
  await assertExists(id);
  const row = await prisma.$transaction(async (tx) => {
    const hackathon = await tx.hackathon.update({ where: { id }, data: bodyToData(data) });
    if (affectsCalendar(data)) await syncHackathonEvents(tx, hackathon);
    return hackathon;
  });
  return ok(toHackathonDTO(row));
});

/** DELETE /api/hackathons/[id] */
export const DELETE = withAuth<{ id: string }>(async ({ params }) => {
  const id = parseId(params.id);
  await assertExists(id);
  await prisma.$transaction(async (tx) => {
    await deleteHackathonEvents(tx, id);
    await tx.hackathon.delete({ where: { id } });
  });
  return ok({ success: true });
});
