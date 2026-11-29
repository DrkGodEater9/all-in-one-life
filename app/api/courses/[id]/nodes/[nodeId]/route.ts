import { z } from "zod";
import { withAuth } from "@/lib/auth";
import { notFound, ok } from "@/lib/http";
import { prisma } from "@/lib/db";
import {
  descendantIds,
  emptyToNull,
  learnedSchema,
  parseId,
  syncAncestors,
  titleSchema,
  urlSchema,
} from "../../../_lib";

const patchSchema = z
  .object({
    title: titleSchema.optional(),
    done: z.boolean().optional(),
    learned: learnedSchema,
    url: urlSchema,
  })
  .refine((v) => Object.keys(v).length > 0, { message: "Nada que actualizar" });

async function findNode(courseId: number, nodeId: number) {
  const node = await prisma.courseNode.findFirst({ where: { id: nodeId, courseId } });
  if (!node) throw notFound("Elemento no encontrado");
  return node;
}

/**
 * PATCH /api/courses/[id]/nodes/[nodeId]
 * Marcar `done` en un grupo lo propaga a todo lo que contiene; y el estado de
 * los grupos de arriba se recalcula solo.
 */
export const PATCH = withAuth<{ id: string; nodeId: string }>(async ({ params, req }) => {
  const courseId = parseId(params.id);
  const nodeId = parseId(params.nodeId);
  const d = patchSchema.parse(await req.json());
  const node = await findNode(courseId, nodeId);

  const updated = await prisma.courseNode.update({
    where: { id: nodeId },
    data: {
      ...(d.title !== undefined && { title: d.title }),
      ...(d.done !== undefined && { done: d.done }),
      ...(d.url !== undefined && { url: emptyToNull(d.url) }),
      ...(d.learned !== undefined && { learned: emptyToNull(d.learned) }),
    },
  });

  if (d.done !== undefined) {
    const all = await prisma.courseNode.findMany({
      where: { courseId },
      select: { id: true, parentId: true, done: true },
    });
    const below = descendantIds(all, nodeId);
    if (below.length > 0) {
      await prisma.courseNode.updateMany({
        where: { id: { in: below }, courseId },
        data: { done: d.done },
      });
    }
    await syncAncestors(courseId, node.parentId);
  }
  return ok(updated);
});

/** DELETE /api/courses/[id]/nodes/[nodeId] — borra el nodo y todo lo que contiene. */
export const DELETE = withAuth<{ id: string; nodeId: string }>(async ({ params }) => {
  const courseId = parseId(params.id);
  const nodeId = parseId(params.nodeId);
  const node = await findNode(courseId, nodeId);
  await prisma.courseNode.delete({ where: { id: nodeId } });
  await syncAncestors(courseId, node.parentId);
  return ok({ success: true });
});
