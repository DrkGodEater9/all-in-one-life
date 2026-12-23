import { withAuth } from "@/lib/auth";
import { ok } from "@/lib/http";
import { prisma } from "@/lib/db";
import { settingsBodySchema } from "../_lib";
import { getSettings } from "../_server";

/** GET /api/medications/settings — momentos del día y recordatorios (con valores por defecto). */
export const GET = withAuth(async () => ok(await getSettings()));

/** PUT /api/medications/settings — parcial: manda solo lo que cambia. */
export const PUT = withAuth(async ({ req }) => {
  const d = settingsBodySchema.parse(await req.json());
  const current = await prisma.medicationSettings.findFirst();
  const moments = d.moments
    ? { ...((current?.moments as Record<string, string>) ?? {}), ...d.moments }
    : undefined;
  const data = {
    ...(moments && { moments }),
    ...(d.snoozeMinutes !== undefined && { snoozeMinutes: d.snoozeMinutes }),
    ...(d.remindersOn !== undefined && { remindersOn: d.remindersOn }),
  };
  if (current) await prisma.medicationSettings.update({ where: { id: current.id }, data });
  else await prisma.medicationSettings.create({ data });
  return ok(await getSettings());
});
