import { withAuth } from "@/lib/auth";
import { notFound, ok } from "@/lib/http";
import { prisma } from "@/lib/db";
import { emptyToNull, parseId, patchConceptSchema } from "../_lib";

async function assertExists(id: number) {
  const found = await prisma.concept.findUnique({ where: { id }, select: { id: true } });
  if (!found) throw notFound("Concepto no encontrado");
}

/** GET /api/concepts/[id] */
export const GET = withAuth<{ id: string }>(async ({ params }) => {
  const concept = await prisma.concept.findUnique({ where: { id: parseId(params.id) } });
  if (!concept) throw notFound("Concepto no encontrado");
  return ok(concept);
});

/** PATCH /api/concepts/[id] */
export const PATCH = withAuth<{ id: string }>(async ({ params, req }) => {
  const id = parseId(params.id);
  const data = patchConceptSchema.parse(await req.json());
  await assertExists(id);

  const concept = await prisma.concept.update({
    where: { id },
    data: {
      ...(data.term !== undefined && { term: data.term }),
      ...(data.definition !== undefined && { definition: data.definition }),
      ...(data.topic !== undefined && { topic: emptyToNull(data.topic) }),
    },
  });
  return ok(concept);
});

/** DELETE /api/concepts/[id] */
export const DELETE = withAuth<{ id: string }>(async ({ params }) => {
  const id = parseId(params.id);
  await assertExists(id);
  await prisma.concept.delete({ where: { id } });
  return ok({ success: true });
});
