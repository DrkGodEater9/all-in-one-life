import { z } from "zod";
import { withAuth } from "@/lib/auth";
import { notFound, ok } from "@/lib/http";
import { prisma } from "@/lib/db";
import { assertCourse, computeProgress, courseFields, emptyToNull, parseId } from "../_lib";

const patchSchema = z
  .object(courseFields)
  .partial()
  .refine((v) => Object.keys(v).length > 0, { message: "Nada que actualizar" });

/** GET /api/courses/[id] — curso con credenciales y nodos planos (el cliente arma el árbol). */
export const GET = withAuth<{ id: string }>(async ({ params }) => {
  const id = parseId(params.id);
  const course = await prisma.course.findUnique({
    where: { id },
    include: { nodes: { orderBy: [{ position: "asc" }, { id: "asc" }] } },
  });
  if (!course) throw notFound("Curso no encontrado");
  return ok({ ...course, progress: computeProgress(course.nodes) });
});

/** PATCH /api/courses/[id] */
export const PATCH = withAuth<{ id: string }>(async ({ params, req }) => {
  const id = parseId(params.id);
  const d = patchSchema.parse(await req.json());
  await assertCourse(id);

  const data: Record<string, unknown> = {};
  if (d.name !== undefined) data.name = d.name;
  for (const key of [
    "description",
    "imageUrl",
    "platformUrl",
    "credUser",
    "credPassword",
    "credNotes",
  ] as const) {
    if (d[key] !== undefined) data[key] = emptyToNull(d[key]);
  }
  return ok(await prisma.course.update({ where: { id }, data }));
});

/** DELETE /api/courses/[id] — borra también todos sus nodos (cascade). */
export const DELETE = withAuth<{ id: string }>(async ({ params }) => {
  const id = parseId(params.id);
  await assertCourse(id);
  await prisma.course.delete({ where: { id } });
  return ok({ success: true });
});
