import { withAuth } from "@/lib/auth";
import { badRequest, notFound, ok } from "@/lib/http";
import { prisma } from "@/lib/db";
import { parseId, patchLabelSchema } from "../../_lib";

/** PATCH /api/tasks/labels/[id] — renombra o cambia el color. */
export const PATCH = withAuth<{ id: string }>(async ({ params, req }) => {
  const id = parseId(params.id);
  const body = patchLabelSchema.parse(await req.json());

  const label = await prisma.taskLabel.findUnique({
    where: { id },
    include: { _count: { select: { tasks: true } } },
  });
  if (!label) throw notFound("Etiqueta no encontrada");

  if (body.name !== undefined && body.name !== label.name) {
    const taken = await prisma.taskLabel.findFirst({ where: { name: body.name } });
    if (taken) throw badRequest("Ya existe una etiqueta con ese nombre");
  }

  const updated = await prisma.taskLabel.update({
    where: { id },
    data: {
      ...(body.name !== undefined && { name: body.name }),
      ...(body.color !== undefined && { color: body.color ?? null }),
    },
  });

  return ok({
    id: updated.id,
    name: updated.name,
    color: updated.color,
    taskCount: label._count.tasks,
  });
});

/**
 * DELETE /api/tasks/labels/[id]
 * Borra la etiqueta y sus asignaciones (la tabla puente no tiene cascada en
 * el schema, así que se limpian a mano dentro de la transacción).
 */
export const DELETE = withAuth<{ id: string }>(async ({ params }) => {
  const id = parseId(params.id);

  const label = await prisma.taskLabel.findUnique({ where: { id } });
  if (!label) throw notFound("Etiqueta no encontrada");

  await prisma.$transaction([
    prisma.taskLabelAssignment.deleteMany({ where: { labelId: id } }),
    prisma.taskLabel.delete({ where: { id } }),
  ]);

  return ok({ success: true });
});
