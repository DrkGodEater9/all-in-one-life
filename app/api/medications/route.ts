import { withAuth } from "@/lib/auth";
import { created, ok } from "@/lib/http";
import { prisma } from "@/lib/db";
import { emptyToNull } from "./_lib";
import { medicationBodySchema } from "./_lib";

/** GET /api/medications */
export const GET = withAuth(async () => {
  const meds = await prisma.medication.findMany({
    orderBy: [{ active: "desc" }, { startDate: "desc" }, { id: "desc" }],
  });
  return ok(meds);
});

/** POST /api/medications */
export const POST = withAuth(async ({ req }) => {
  const d = medicationBodySchema.parse(await req.json());
  const med = await prisma.medication.create({
    data: {
      name: d.name,
      dose: emptyToNull(d.dose),
      form: d.form ?? "pastilla",
      color: d.color ?? "blue",
      startDate: d.startDate,
      repeat: d.repeat ?? false,
      active: d.active ?? true,
      instructions: emptyToNull(d.instructions),
      notes: emptyToNull(d.notes),
      phases: d.phases,
    },
  });
  return created(med);
});
