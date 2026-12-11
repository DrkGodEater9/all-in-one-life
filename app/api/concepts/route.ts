import { withAuth } from "@/lib/auth";
import { created, ok } from "@/lib/http";
import { prisma } from "@/lib/db";
import {
  conceptFiltersSchema,
  conceptWhere,
  createConceptSchema,
  emptyToNull,
  queryObject,
} from "./_lib";

/** GET /api/concepts?q=&topic= — orden alfabético. */
export const GET = withAuth(async ({ searchParams }) => {
  const filters = conceptFiltersSchema.parse(queryObject(searchParams));
  const concepts = await prisma.concept.findMany({
    where: conceptWhere(filters),
    orderBy: { term: "asc" },
  });
  return ok(concepts);
});

/** POST /api/concepts */
export const POST = withAuth(async ({ req }) => {
  const data = createConceptSchema.parse(await req.json());
  const concept = await prisma.concept.create({
    data: { term: data.term, definition: data.definition, topic: emptyToNull(data.topic) },
  });
  return created(concept);
});
