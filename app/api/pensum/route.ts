import { z } from "zod";
import { withAuth } from "@/lib/auth";
import { ok } from "@/lib/http";
import { prisma } from "@/lib/db";
import { courseBodySchema, routeSchema, setRoute, slotKeySchema, toCourseDTO, upsertCourse } from "./_lib";

async function loadState() {
  const [plan, rows] = await Promise.all([
    prisma.pensumPlan.findFirst({ orderBy: { id: "asc" } }),
    prisma.pensumCourse.findMany({ orderBy: [{ period: "asc" }, { id: "asc" }] }),
  ]);
  return {
    route: plan?.route ?? "general",
    courses: Object.fromEntries(rows.map((r) => {
      const { key, ...course } = toCourseDTO(r);
      return [key, course];
    })),
  };
}

/** GET /api/pensum — ruta elegida y materias marcadas, por clave de la malla. */
export const GET = withAuth(async () => ok(await loadState()));

/** PUT /api/pensum — cambia la ruta de formación. */
export const PUT = withAuth(async ({ req }) => {
  const { route } = routeSchema.parse(await req.json());
  await setRoute(prisma, route);
  return ok(await loadState());
});

const importSchema = z.object({
  route: routeSchema.shape.route.optional(),
  courses: z.record(slotKeySchema, courseBodySchema),
});

/**
 * POST /api/pensum — carga varias materias de una (p. ej. lo que había en el
 * navegador). Reemplaza las que ya existan con la misma clave.
 */
export const POST = withAuth(async ({ req }) => {
  const data = importSchema.parse(await req.json());
  await prisma.$transaction(async (tx) => {
    if (data.route) await setRoute(tx, data.route);
    for (const [key, body] of Object.entries(data.courses)) await upsertCourse(tx, key, body);
  });
  return ok(await loadState());
});
