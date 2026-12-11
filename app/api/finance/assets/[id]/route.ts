import { withAuth } from "@/lib/auth";
import { notFound, ok } from "@/lib/http";
import { prisma } from "@/lib/db";
import { assetSchema, parseId, patchAssetSchema, textOrNull } from "../../_lib";

async function assertExists(id: number) {
  const existing = await prisma.financeAsset.findUnique({ where: { id }, select: { id: true } });
  if (!existing) throw notFound("Activo no encontrado");
}

/** GET /api/finance/assets/[id] */
export const GET = withAuth<{ id: string }>(async ({ params }) => {
  const asset = await prisma.financeAsset.findUnique({ where: { id: parseId(params.id) } });
  if (!asset) throw notFound("Activo no encontrado");
  return ok(asset);
});

/** PUT /api/finance/assets/[id] — reemplazo completo. */
export const PUT = withAuth<{ id: string }>(async ({ req, params }) => {
  const id = parseId(params.id);
  const data = assetSchema.parse(await req.json());
  await assertExists(id);

  const asset = await prisma.financeAsset.update({
    where: { id },
    data: {
      title: data.title,
      quantity: data.quantity,
      unit: textOrNull(data.unit),
      priceEach: data.priceEach ?? null,
      notes: textOrNull(data.notes),
    },
  });

  return ok(asset);
});

/** PATCH /api/finance/assets/[id] — solo los campos enviados. */
export const PATCH = withAuth<{ id: string }>(async ({ req, params }) => {
  const id = parseId(params.id);
  const data = patchAssetSchema.parse(await req.json());
  await assertExists(id);

  const asset = await prisma.financeAsset.update({
    where: { id },
    data: {
      ...(data.title !== undefined && { title: data.title }),
      ...(data.quantity !== undefined && { quantity: data.quantity }),
      ...(data.unit !== undefined && { unit: textOrNull(data.unit) }),
      ...(data.priceEach !== undefined && { priceEach: data.priceEach }),
      ...(data.notes !== undefined && { notes: textOrNull(data.notes) }),
    },
  });

  return ok(asset);
});

/** DELETE /api/finance/assets/[id] */
export const DELETE = withAuth<{ id: string }>(async ({ params }) => {
  const id = parseId(params.id);
  await assertExists(id);
  await prisma.financeAsset.delete({ where: { id } });
  return ok({ success: true });
});
