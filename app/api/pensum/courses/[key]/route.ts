import { withAuth } from "@/lib/auth";
import { ok } from "@/lib/http";
import { prisma } from "@/lib/db";
import { courseBodySchema, parseKey, toCourseDTO, upsertCourse } from "../../_lib";

/** PUT /api/pensum/courses/[key] — marca o actualiza una materia de la malla. */
export const PUT = withAuth<{ key: string }>(async ({ params, req }) => {
  const key = parseKey(params.key);
  const body = courseBodySchema.parse(await req.json());
  return ok(toCourseDTO(await upsertCourse(prisma, key, body)));
});

/** DELETE /api/pensum/courses/[key] — la desmarca. */
export const DELETE = withAuth<{ key: string }>(async ({ params }) => {
  await prisma.pensumCourse.deleteMany({ where: { key: parseKey(params.key) } });
  return ok({ success: true });
});
