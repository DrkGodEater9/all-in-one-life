import { z } from "zod";
import { withAuth } from "@/lib/auth";
import { ok } from "@/lib/http";
import { prisma } from "@/lib/db";

const ids = z.array(z.string().trim().min(1).max(40)).max(60);

const bodySchema = z.object({
  columns: z.array(ids).max(3),
  order: ids,
});

/** GET /api/dashboard/layout — el acomodo guardado, o null si nunca lo cambió. */
export const GET = withAuth(async () => {
  const row = await prisma.dashboardLayout.findFirst();
  return ok(row ? { columns: row.columns, order: row.order } : null);
});

/** PUT /api/dashboard/layout — guarda (reemplaza) el acomodo del usuario. */
export const PUT = withAuth(async ({ req }) => {
  const { columns, order } = bodySchema.parse(await req.json());
  const existing = await prisma.dashboardLayout.findFirst({ select: { id: true } });
  if (existing) {
    await prisma.dashboardLayout.update({ where: { id: existing.id }, data: { columns, order } });
  } else {
    await prisma.dashboardLayout.create({ data: { columns, order } });
  }
  return ok({ columns, order });
});
