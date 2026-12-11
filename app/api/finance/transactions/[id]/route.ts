import type { Prisma } from "@prisma/client";
import { withAuth } from "@/lib/auth";
import { notFound, ok } from "@/lib/http";
import { prisma } from "@/lib/db";
import {
  assertSourceExists,
  balanceDelta,
  money,
  num,
  parseDateKey,
  parseId,
  patchTransactionSchema,
  textOrNull,
} from "../../_lib";

/** GET /api/finance/transactions/[id] */
export const GET = withAuth<{ id: string }>(async ({ params }) => {
  const transaction = await prisma.financeTransaction.findUnique({
    where: { id: parseId(params.id) },
    include: { source: true },
  });
  if (!transaction) throw notFound("Transacción no encontrada");
  return ok(transaction);
});

/**
 * PATCH /api/finance/transactions/[id]
 * Cambia solo los campos enviados. Si cambian tipo, monto o fuente, revierte
 * el efecto anterior sobre el balance y aplica el nuevo, todo en una misma
 * transacción de base de datos.
 */
export const PATCH = withAuth<{ id: string }>(async ({ req, params }) => {
  const id = parseId(params.id);
  const data = patchTransactionSchema.parse(await req.json());
  if (data.sourceId !== undefined) await assertSourceExists(data.sourceId);

  const transaction = await prisma.$transaction(async (tx) => {
    const current = await tx.financeTransaction.findUnique({ where: { id } });
    if (!current) throw notFound("Transacción no encontrada");

    const next = {
      type: data.type ?? current.type,
      amount: data.amount !== undefined ? money(data.amount) : num(current.amount),
      sourceId: data.sourceId ?? current.sourceId,
    };

    const update: Prisma.FinanceTransactionUncheckedUpdateInput = {};
    if (data.type !== undefined) update.type = data.type;
    if (data.amount !== undefined) update.amount = next.amount;
    if (data.category !== undefined) update.category = data.category;
    if (data.sourceId !== undefined) update.sourceId = data.sourceId;
    if (data.date !== undefined) update.date = parseDateKey(data.date);
    if (data.notes !== undefined) update.notes = textOrNull(data.notes);

    const updated = await tx.financeTransaction.update({
      where: { id },
      data: update,
      include: { source: true },
    });

    const before = balanceDelta(current.type, num(current.amount));
    const after = balanceDelta(next.type, next.amount);
    if (next.sourceId === current.sourceId) {
      const diff = money(after - before);
      if (diff !== 0) {
        await tx.financeSource.update({
          where: { id: current.sourceId },
          data: { balance: { increment: diff } },
        });
      }
    } else {
      await tx.financeSource.update({
        where: { id: current.sourceId },
        data: { balance: { increment: -before } },
      });
      await tx.financeSource.update({
        where: { id: next.sourceId },
        data: { balance: { increment: after } },
      });
    }

    return updated;
  });

  return ok(transaction);
});

/**
 * DELETE /api/finance/transactions/[id]
 * Borra la transacción y revierte su efecto sobre el balance de la fuente,
 * todo dentro de la misma transacción de base de datos.
 */
export const DELETE = withAuth<{ id: string }>(async ({ params }) => {
  const id = parseId(params.id);

  await prisma.$transaction(async (tx) => {
    const transaction = await tx.financeTransaction.findUnique({ where: { id } });
    if (!transaction) throw notFound("Transacción no encontrada");

    const delta = balanceDelta(transaction.type, num(transaction.amount));

    await tx.financeTransaction.delete({ where: { id } });
    await tx.financeSource.update({
      where: { id: transaction.sourceId },
      data: { balance: { increment: -delta } },
    });
  });

  return ok({ success: true });
});
