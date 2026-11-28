import { z } from "zod";
import { withAuth } from "@/lib/auth";
import { ApiError, created, ok } from "@/lib/http";
import { prisma } from "@/lib/db";
import { computeProgress, courseFields, emptyToNull } from "./_lib";

const createSchema = z.object(courseFields);

/** GET /api/courses — cursos con su avance calculado (sin exponer la contraseña). */
export const GET = withAuth(async () => {
  // TEMPORAL (diagnóstico): mostrar la causa real del fallo en pantalla.
  const courses = await prisma.course
    .findMany({
      orderBy: { createdAt: "desc" },
      include: { nodes: { select: { id: true, parentId: true, done: true } } },
    })
    .catch((e: unknown) => {
      const msg = e instanceof Error ? e.message : String(e);
      throw new ApiError(500, `DIAG: ${msg.slice(-600)}`);
    });
  return ok(
    courses.map(({ nodes, credPassword, ...course }) => ({
      ...course,
      progress: computeProgress(nodes),
      hasCredentials: Boolean(
        credPassword || course.credUser || course.platformUrl || course.credNotes
      ),
    }))
  );
});

/** POST /api/courses */
export const POST = withAuth(async ({ req }) => {
  const d = createSchema.parse(await req.json());
  const course = await prisma.course.create({
    data: {
      name: d.name,
      description: emptyToNull(d.description),
      imageUrl: emptyToNull(d.imageUrl),
      platformUrl: emptyToNull(d.platformUrl),
      credUser: emptyToNull(d.credUser),
      credPassword: emptyToNull(d.credPassword),
      credNotes: emptyToNull(d.credNotes),
    },
  });
  return created(course);
});
