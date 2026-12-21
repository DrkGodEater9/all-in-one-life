import { withAuth } from "@/lib/auth";
import { notFound, ok } from "@/lib/http";
import { prisma } from "@/lib/db";
import { emptyToNull, medicationBodySchema, parseId } from "../_lib";

const patchSchema = medicationBodySchema
  .partial()
  .refine((v) => Object.keys(v).length > 0, { message: "Nada que actualizar" });

async function assertExists(id: number) {
  if (!(await prisma.medication.findUnique({ where: { id }, select: { id: true } }))) {
    throw notFound("Medicamento no encontrado");
  }
}

/** GET /api/medications/[id] */
export const GET = withAuth<{ id: string }>(async ({ params }) => {
  const med = await prisma.medication.findUnique({ where: { id: parseId(params.id) } });
  if (!med) throw notFound("Medicamento no encontrado");
  return ok(med);
});

/** PATCH /api/medications/[id] */
export const PATCH = withAuth<{ id: string }>(async ({ params, req }) => {
  const id = parseId(params.id);
  const d = patchSchema.parse(await req.json());
  await assertExists(id);
  const med = await prisma.medication.update({
    where: { id },
    data: {
      ...(d.name !== undefined && { name: d.name }),
      ...(d.dose !== undefined && { dose: emptyToNull(d.dose) }),
      ...(d.form !== undefined && { form: d.form }),
      ...(d.color !== undefined && { color: d.color }),
      ...(d.startDate !== undefined && { startDate: d.startDate }),
      ...(d.repeat !== undefined && { repeat: d.repeat }),
      ...(d.active !== undefined && { active: d.active }),
      ...(d.instructions !== undefined && { instructions: emptyToNull(d.instructions) }),
      ...(d.notes !== undefined && { notes: emptyToNull(d.notes) }),
      ...(d.phases !== undefined && { phases: d.phases }),
    },
  });
  return ok(med);
});

/** DELETE /api/medications/[id] (borra también su historial de tomas) */
export const DELETE = withAuth<{ id: string }>(async ({ params }) => {
  const id = parseId(params.id);
  await assertExists(id);
  await prisma.medication.delete({ where: { id } });
  return ok({ success: true });
});
