import { z } from "zod";
import { withAuth } from "@/lib/auth";
import { ok } from "@/lib/http";
import { prisma } from "@/lib/db";
import { MODULE_IDS, sanitizeHidden } from "@/lib/modules";

const moduleList = z.array(z.enum(MODULE_IDS as [string, ...string[]])).max(MODULE_IDS.length);
const ids = z.array(z.string().trim().min(1).max(40)).max(60);

/** Todo opcional: cada parte (acomodo del tablero, módulos ocultos) se guarda por separado. */
const bodySchema = z
  .object({
    columns: z.array(ids).max(3),
    order: ids,
    /** Cards que ocupan 2 columnas en el Home bento. */
    wide: ids,
    hidden: moduleList,
    hiddenWidgets: moduleList,
  })
  .partial()
  .refine((v) => Object.keys(v).length > 0, { message: "Nada que guardar" });

function dto(
  row: { columns: unknown; order: unknown; wide?: unknown; hidden: unknown; hiddenWidgets: unknown } | null
) {
  return row
    ? {
        columns: row.columns,
        order: row.order,
        // null = nunca eligió tamaños: el tablero usa los de por defecto.
        wide: Array.isArray(row.wide) ? row.wide : null,
        hidden: sanitizeHidden(row.hidden),
        hiddenWidgets: sanitizeHidden(row.hiddenWidgets),
      }
    : null;
}

/** GET /api/dashboard/layout — acomodo del tablero, módulos y widgets ocultos, o null si nunca los cambió. */
export const GET = withAuth(async () => ok(dto(await prisma.dashboardLayout.findFirst())));

/** PUT /api/dashboard/layout — guarda solo las partes enviadas. */
export const PUT = withAuth(async ({ req }) => {
  const data = bodySchema.parse(await req.json());
  const patch = {
    ...data,
    ...(data.wide && { wide: [...new Set(data.wide)] }),
    ...(data.hidden && { hidden: [...new Set(data.hidden)] }),
    ...(data.hiddenWidgets && { hiddenWidgets: [...new Set(data.hiddenWidgets)] }),
  };

  const existing = await prisma.dashboardLayout.findFirst({ select: { id: true } });
  const row = existing
    ? await prisma.dashboardLayout.update({ where: { id: existing.id }, data: patch })
    : await prisma.dashboardLayout.create({ data: patch });
  return ok(dto(row));
});
