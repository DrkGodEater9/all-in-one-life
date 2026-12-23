import { withAuth } from "@/lib/auth";
import { notFound, ok } from "@/lib/http";
import { prisma } from "@/lib/db";
import { emptyToNull, parseId, prescriptionBodySchema } from "../../_lib";

const patchSchema = prescriptionBodySchema
  .partial()
  .refine((v) => Object.keys(v).length > 0, { message: "Nada que actualizar" });

async function assertExists(id: number) {
  if (!(await prisma.prescription.findUnique({ where: { id }, select: { id: true } }))) {
    throw notFound("Fórmula no encontrada");
  }
}

/** PATCH /api/medications/prescriptions/[id] */
export const PATCH = withAuth<{ id: string }>(async ({ params, req }) => {
  const id = parseId(params.id);
  const d = patchSchema.parse(await req.json());
  await assertExists(id);
  const p = await prisma.prescription.update({
    where: { id },
    data: {
      ...(d.doctor !== undefined && { doctor: emptyToNull(d.doctor) }),
      ...(d.center !== undefined && { center: emptyToNull(d.center) }),
      ...(d.issuedDate !== undefined && { issuedDate: d.issuedDate }),
      ...(d.validDays !== undefined && { validDays: d.validDays }),
      ...(d.controlDate !== undefined && { controlDate: d.controlDate }),
      ...(d.notes !== undefined && { notes: emptyToNull(d.notes) }),
    },
  });
  return ok(p);
});

/** DELETE /api/medications/prescriptions/[id] — los medicamentos se quedan, sin fórmula. */
export const DELETE = withAuth<{ id: string }>(async ({ params }) => {
  const id = parseId(params.id);
  await assertExists(id);
  await prisma.prescription.delete({ where: { id } });
  return ok({ success: true });
});
