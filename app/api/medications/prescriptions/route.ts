import { withAuth } from "@/lib/auth";
import { created, ok } from "@/lib/http";
import { prisma } from "@/lib/db";
import { emptyToNull, prescriptionBodySchema } from "../_lib";

/** GET /api/medications/prescriptions — fórmulas con sus medicamentos. */
export const GET = withAuth(async () => {
  const list = await prisma.prescription.findMany({
    orderBy: [{ issuedDate: "desc" }, { id: "desc" }],
    include: { medications: { select: { id: true, name: true, color: true } } },
  });
  return ok(list);
});

/** POST /api/medications/prescriptions */
export const POST = withAuth(async ({ req }) => {
  const d = prescriptionBodySchema.parse(await req.json());
  const p = await prisma.prescription.create({
    data: {
      doctor: emptyToNull(d.doctor),
      center: emptyToNull(d.center),
      issuedDate: d.issuedDate,
      validDays: d.validDays ?? 60,
      controlDate: d.controlDate ?? null,
      notes: emptyToNull(d.notes),
    },
  });
  return created(p);
});
