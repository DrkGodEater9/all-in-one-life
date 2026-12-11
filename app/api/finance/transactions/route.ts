import { withAuth } from "@/lib/auth";
import { created, ok } from "@/lib/http";
import { prisma } from "@/lib/db";
import {
  assertSourceExists,
  balanceDelta,
  createTransactionSchema,
  money,
  parseDateKey,
  queryObject,
  textOrNull,
  toDateKey,
  transactionFiltersSchema,
  transactionWhere,
} from "../_lib";

/** GET /api/finance/transactions ?type=&category=&sourceId=&from=&to=&q=&limit= */
export const GET = withAuth(async ({ searchParams }) => {
  const filters = transactionFiltersSchema.parse(queryObject(searchParams));

  const transactions = await prisma.financeTransaction.findMany({
    where: transactionWhere(filters),
    include: { source: true },
    orderBy: [{ date: "desc" }, { id: "desc" }],
    ...(filters.limit && { take: filters.limit }),
  });

  return ok(transactions);
});

/**
 * POST /api/finance/transactions
 * Crea la transacción y ajusta el balance de su fuente de forma atómica:
 * `income` suma, `expense` resta.
 */
export const POST = withAuth(async ({ req }) => {
  const data = createTransactionSchema.parse(await req.json());
  await assertSourceExists(data.sourceId);

  const amount = money(data.amount);
  const delta = balanceDelta(data.type, amount);

  const [transaction] = await prisma.$transaction([
    prisma.financeTransaction.create({
      data: {
        type: data.type,
        amount,
        category: data.category,
        sourceId: data.sourceId,
        date: parseDateKey(data.date ?? toDateKey()),
        notes: textOrNull(data.notes),
      },
      include: { source: true },
    }),
    prisma.financeSource.update({
      where: { id: data.sourceId },
      data: { balance: { increment: delta } },
    }),
  ]);

  return created(transaction);
});
