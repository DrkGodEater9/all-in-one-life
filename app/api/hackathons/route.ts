import type { Prisma } from "@prisma/client";
import { withAuth } from "@/lib/auth";
import { created, ok } from "@/lib/http";
import { prisma } from "@/lib/db";
import { bodyToData, hackathonBodySchema, toHackathonDTO } from "./_lib";

/**
 * GET /api/hackathons[?status=inscrito] — orden por fecha de inicio (los sin
 * fecha al final); la UI y el MCP reordenan según lo que necesiten.
 */
export const GET = withAuth(async ({ req }) => {
  const status = new URL(req.url).searchParams.get("status");
  const rows = await prisma.hackathon.findMany({
    where: status ? { status } : undefined,
    orderBy: [{ startsAt: { sort: "asc", nulls: "last" } }, { id: "asc" }],
  });
  return ok(rows.map(toHackathonDTO));
});

/** POST /api/hackathons */
export const POST = withAuth(async ({ req }) => {
  const data = hackathonBodySchema.parse(await req.json());
  const row = await prisma.hackathon.create({
    data: { ...bodyToData(data), name: data.name } as Prisma.HackathonUncheckedCreateInput,
  });
  return created(toHackathonDTO(row));
});
