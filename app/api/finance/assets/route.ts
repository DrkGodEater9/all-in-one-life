import { withAuth } from "@/lib/auth";
import { created, ok } from "@/lib/http";
import { prisma } from "@/lib/db";
import { assetSchema, textOrNull } from "../_lib";

/** GET /api/finance/assets */
export const GET = withAuth(async () => {
  const assets = await prisma.financeAsset.findMany({
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
  });
  return ok(assets);
});

/** POST /api/finance/assets */
export const POST = withAuth(async ({ req }) => {
  const data = assetSchema.parse(await req.json());

  const asset = await prisma.financeAsset.create({
    data: {
      title: data.title,
      quantity: data.quantity,
      unit: textOrNull(data.unit),
      priceEach: data.priceEach ?? null,
      notes: textOrNull(data.notes),
    },
  });

  return created(asset);
});
