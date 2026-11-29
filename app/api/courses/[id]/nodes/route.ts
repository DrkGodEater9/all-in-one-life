import { z } from "zod";
import { withAuth } from "@/lib/auth";
import { badRequest, created } from "@/lib/http";
import { prisma } from "@/lib/db";
import { assertCourse, emptyToNull, parseId, syncAncestors, titleSchema, urlSchema } from "../../_lib";

const createSchema = z.object({
  title: titleSchema,
  url: urlSchema,
  parentId: z.number().int().positive().nullable().optional(),
});

/** POST /api/courses/[id]/nodes — agrega un grupo/ítem (en la raíz o dentro de otro). */
export const POST = withAuth<{ id: string }>(async ({ params, req }) => {
  const courseId = parseId(params.id);
  const d = createSchema.parse(await req.json());
  await assertCourse(courseId);

  const parentId = d.parentId ?? null;
  if (parentId !== null) {
    const parent = await prisma.courseNode.findFirst({ where: { id: parentId, courseId } });
    if (!parent) throw badRequest("El grupo padre no existe en este curso");
  }

  const last = await prisma.courseNode.findFirst({
    where: { courseId, parentId },
    orderBy: { position: "desc" },
    select: { position: true },
  });
  const node = await prisma.courseNode.create({
    data: { courseId, parentId, title: d.title, url: emptyToNull(d.url), position: (last?.position ?? -1) + 1 },
  });
  // Un hijo nuevo sin completar desmarca a sus ancestros.
  await syncAncestors(courseId, parentId);
  return created(node);
});
