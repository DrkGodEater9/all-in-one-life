import { withAuth } from "@/lib/auth";
import { created, ok } from "@/lib/http";
import { prisma } from "@/lib/db";
import { emptyToNull, medicationBodySchema, medicationData } from "./_lib";
import { assertRefs } from "./_server";
import type { StartAfter } from "@/components/modules/medications/schedule";

/** GET /api/medications */
export const GET = withAuth(async () => {
  const meds = await prisma.medication.findMany({
    orderBy: [{ active: "desc" }, { id: "asc" }],
  });
  return ok(meds);
});

/** POST /api/medications (sin startDate queda "sin iniciar") */
export const POST = withAuth(async ({ req }) => {
  const d = medicationBodySchema.parse(await req.json());
  await assertRefs(null, { startAfter: d.startAfter as StartAfter | null | undefined, prescriptionId: d.prescriptionId });
  const med = await prisma.medication.create({
    data: {
      ...medicationData(d, emptyToNull),
      name: d.name,
      phases: d.phases,
      form: d.form ?? "pastilla",
      color: d.color ?? "blue",
      repeat: d.repeat ?? false,
      active: d.active ?? true,
      startDate: d.startDate ?? null,
    },
  });
  return created(med);
});
