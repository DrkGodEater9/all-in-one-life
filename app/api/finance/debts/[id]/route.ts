import type { Prisma } from "@prisma/client";
import { withAuth } from "@/lib/auth";
import { badRequest, notFound, ok } from "@/lib/http";
import { prisma } from "@/lib/db";
import {
  assertSourceExists,
  money,
  num,
  parseDateKey,
  parseId,
  patchDebtSchema,
} from "../../_lib";

const debtInclude = {
  source: true,
  _count: { select: { payments: true } },
} satisfies Prisma.FinanceDebtInclude;

async function findDebtOrThrow(id: number) {
  const debt = await prisma.financeDebt.findUnique({ where: { id } });
  if (!debt) throw notFound("Deuda no encontrada");
  return debt;
}

/** GET /api/finance/debts/[id] — con su historial de pagos. */
export const GET = withAuth<{ id: string }>(async ({ params }) => {
  const debt = await prisma.financeDebt.findUnique({
    where: { id: parseId(params.id) },
    include: { ...debtInclude, payments: { orderBy: [{ date: "desc" }, { id: "desc" }] } },
  });
  if (!debt) throw notFound("Deuda no encontrada");
  return ok(debt);
});

/**
 * PATCH /api/finance/debts/[id]
 * Corrige los datos de la deuda. Como al crearla, no mueve balances. Si cambia
 * el monto, no puede quedar por debajo de lo ya abonado y `isSettled` se
 * recalcula.
 */
export const PATCH = withAuth<{ id: string }>(async ({ req, params }) => {
  const id = parseId(params.id);
  const data = patchDebtSchema.parse(await req.json());
  const current = await findDebtOrThrow(id);
  if (data.sourceId !== undefined) await assertSourceExists(data.sourceId);

  const update: Prisma.FinanceDebtUncheckedUpdateInput = {};
  if (data.direction !== undefined) update.direction = data.direction;
  if (data.person !== undefined) update.person = data.person;
  if (data.reason !== undefined) update.reason = data.reason;
  if (data.sourceId !== undefined) update.sourceId = data.sourceId;
  if (data.date !== undefined) update.date = parseDateKey(data.date);
  if (data.amount !== undefined) {
    const amount = money(data.amount);
    const paid = num(current.amountPaid);
    if (amount < paid) {
      throw badRequest(`El monto no puede ser menor que lo ya abonado (${paid})`, { paid });
    }
    update.amount = amount;
    update.isSettled = paid >= amount;
  }

  const debt = await prisma.financeDebt.update({ where: { id }, data: update, include: debtInclude });
  return ok(debt);
});

/** DELETE /api/finance/debts/[id] — borra la deuda y su historial de pagos. */
export const DELETE = withAuth<{ id: string }>(async ({ params }) => {
  const id = parseId(params.id);
  await findDebtOrThrow(id);

  await prisma.$transaction([
    prisma.financeDebtPayment.deleteMany({ where: { debtId: id } }),
    prisma.financeDebt.delete({ where: { id } }),
  ]);

  return ok({ success: true });
});
