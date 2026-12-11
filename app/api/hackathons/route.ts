import type { Prisma } from "@prisma/client";
import { withAuth } from "@/lib/auth";
import { created, ok } from "@/lib/http";
import { prisma } from "@/lib/db";
import { syncHackathonEvents } from "./_calendar";
import { bodyToData, hackathonBodySchema, hackathonFiltersSchema, toHackathonDTO } from "./_lib";
import { queryObject } from "../projects/_lib";

/**
 * GET /api/hackathons[?status=inscrito] — orden por fecha de inicio (los sin
 * fecha al final); la UI y el MCP reordenan según lo que necesiten.
 */
export const GET = withAuth(async ({ searchParams }) => {
  const { status } = hackathonFiltersSchema.parse(queryObject(searchParams));
  const rows = await prisma.hackathon.findMany({
    where: status ? { status } : undefined,
    orderBy: [{ startsAt: { sort: "asc", nulls: "last" } }, { id: "asc" }],
  });
  return ok(rows.map(toHackathonDTO));
});

/** POST /api/hackathons */
export const POST = withAuth(async ({ req }) => {
  const data = hackathonBodySchema.parse(await req.json());
  const row = await prisma.$transaction(async (tx) => {
    const hackathon = await tx.hackathon.create({
      data: { ...bodyToData(data), name: data.name } as Prisma.HackathonUncheckedCreateInput,
    });
    await syncHackathonEvents(tx, hackathon);
    return hackathon;
  });
  return created(toHackathonDTO(row));
});
