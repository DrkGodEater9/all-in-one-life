// @vitest-environment node
import { describe, expect, it } from "vitest";
import { Prisma } from "@prisma/client";
import {
  GET as GET_TX,
  PATCH as PATCH_TX,
} from "@/app/api/finance/transactions/[id]/route";
import { GET as LIST_TX } from "@/app/api/finance/transactions/route";
import {
  DELETE as DELETE_DEBT,
  GET as GET_DEBT,
  PATCH as PATCH_DEBT,
} from "@/app/api/finance/debts/[id]/route";
import { GET as GET_ASSET, PATCH as PATCH_ASSET } from "@/app/api/finance/assets/[id]/route";
import { PATCH as PATCH_LINE } from "@/app/api/finance/credit-lines/[id]/route";
import { prismaMock } from "../../mocks/prisma";
import { del, get, patch } from "../../helpers/route";
import { signOut } from "../../mocks/session";

const dec = (v: string) => new Prisma.Decimal(v);
const tx = {
  id: 7,
  type: "expense",
  amount: dec("10000"),
  category: "otro",
  sourceId: 1,
  date: new Date("2026-12-01T00:00:00Z"),
  notes: null,
  source: { id: 1, userId: "u1", name: "daily", balance: dec("50000") },
};

describe("GET /api/finance/transactions", () => {
  it("aplica q (notas) y limit", async () => {
    prismaMock.financeTransaction.findMany.mockResolvedValue([]);
    const { status } = await get(LIST_TX, "/api/finance/transactions?q=mercado&limit=5");
    expect(status).toBe(200);
    const args = prismaMock.financeTransaction.findMany.mock.calls[0][0];
    expect(args.where.notes).toEqual({ contains: "mercado", mode: "insensitive" });
    expect(args.take).toBe(5);
  });
});

describe("GET /api/finance/transactions/[id]", () => {
  it("devuelve la transacción sin userId en la fuente", async () => {
    prismaMock.financeTransaction.findUnique.mockResolvedValue(tx);
    const { status, body } = await get(GET_TX, "/api/finance/transactions/7", { id: "7" });
    expect(status).toBe(200);
    expect(body.amount).toBe(10000);
    expect(body.source).not.toHaveProperty("userId");
  });

  it("404 si no existe y 401 sin sesión", async () => {
    prismaMock.financeTransaction.findUnique.mockResolvedValue(null);
    expect((await get(GET_TX, "/api/finance/transactions/9", { id: "9" })).status).toBe(404);
    signOut();
    expect((await get(GET_TX, "/api/finance/transactions/9", { id: "9" })).status).toBe(401);
  });
});

describe("PATCH /api/finance/transactions/[id]", () => {
  it("cambiar el monto ajusta el saldo por la diferencia", async () => {
    prismaMock.financeTransaction.findUnique.mockResolvedValue(tx);
    prismaMock.financeTransaction.update.mockResolvedValue({ ...tx, amount: dec("15000") });

    const { status } = await patch(PATCH_TX, "/api/finance/transactions/7", { amount: 15000 }, { id: "7" });

    expect(status).toBe(200);
    expect(prismaMock.financeTransaction.update.mock.calls[0][0].data).toEqual({ amount: 15000 });
    // gasto de 10.000 → 15.000: el saldo baja 5.000 más.
    expect(prismaMock.financeSource.update).toHaveBeenCalledTimes(1);
    expect(prismaMock.financeSource.update.mock.calls[0][0]).toEqual({
      where: { id: 1 },
      data: { balance: { increment: -5000 } },
    });
  });

  it("cambiar de fuente revierte en la vieja y aplica en la nueva", async () => {
    prismaMock.financeSource.findUnique.mockResolvedValue({ id: 2 });
    prismaMock.financeTransaction.findUnique.mockResolvedValue(tx);
    prismaMock.financeTransaction.update.mockResolvedValue({ ...tx, sourceId: 2 });

    await patch(PATCH_TX, "/api/finance/transactions/7", { sourceId: 2 }, { id: "7" });

    const calls = prismaMock.financeSource.update.mock.calls.map((c: any) => c[0]);
    expect(calls).toEqual([
      { where: { id: 1 }, data: { balance: { increment: 10000 } } },
      { where: { id: 2 }, data: { balance: { increment: -10000 } } },
    ]);
  });

  it("solo cambiar la categoría no toca saldos", async () => {
    prismaMock.financeTransaction.findUnique.mockResolvedValue(tx);
    prismaMock.financeTransaction.update.mockResolvedValue(tx);
    await patch(PATCH_TX, "/api/finance/transactions/7", { category: "salud" }, { id: "7" });
    expect(prismaMock.financeSource.update).not.toHaveBeenCalled();
  });

  it("400 con cuerpo vacío o categoría inválida, 404 si no existe", async () => {
    expect((await patch(PATCH_TX, "/api/finance/transactions/7", {}, { id: "7" })).status).toBe(400);
    const bad = await patch(PATCH_TX, "/api/finance/transactions/7", { category: "nada" }, { id: "7" });
    expect(bad.status).toBe(400);
    expect(bad.body.details.fieldErrors.category).toBeDefined();
    prismaMock.financeTransaction.findUnique.mockResolvedValue(null);
    expect((await patch(PATCH_TX, "/api/finance/transactions/7", { notes: "x" }, { id: "7" })).status).toBe(404);
  });
});

describe("/api/finance/debts/[id]", () => {
  const debt = { id: 3, amount: dec("100000"), amountPaid: dec("40000"), isSettled: false };

  it("GET incluye los pagos", async () => {
    prismaMock.financeDebt.findUnique.mockResolvedValue({ ...debt, payments: [] });
    const { status, body } = await get(GET_DEBT, "/api/finance/debts/3", { id: "3" });
    expect(status).toBe(200);
    expect(body.payments).toEqual([]);
    expect(prismaMock.financeDebt.findUnique.mock.calls[0][0].include.payments).toBeDefined();
  });

  it("PATCH no deja el monto por debajo de lo abonado", async () => {
    prismaMock.financeDebt.findUnique.mockResolvedValue(debt);
    const { status, body } = await patch(PATCH_DEBT, "/api/finance/debts/3", { amount: 30000 }, { id: "3" });
    expect(status).toBe(400);
    expect(body.details).toEqual({ paid: 40000 });
  });

  it("PATCH al monto abonado la marca saldada", async () => {
    prismaMock.financeDebt.findUnique.mockResolvedValue(debt);
    prismaMock.financeDebt.update.mockResolvedValue({ ...debt, amount: dec("40000"), isSettled: true });
    const { status } = await patch(PATCH_DEBT, "/api/finance/debts/3", { amount: 40000, reason: "Almuerzo" }, { id: "3" });
    expect(status).toBe(200);
    expect(prismaMock.financeDebt.update.mock.calls[0][0].data).toEqual({
      reason: "Almuerzo",
      amount: 40000,
      isSettled: true,
    });
  });

  it("DELETE borra los pagos y la deuda; 404 si no existe", async () => {
    prismaMock.financeDebt.findUnique.mockResolvedValue(debt);
    expect((await del(DELETE_DEBT, "/api/finance/debts/3", { id: "3" })).status).toBe(200);
    expect(prismaMock.financeDebtPayment.deleteMany).toHaveBeenCalledWith({ where: { debtId: 3 } });
    expect(prismaMock.financeDebt.delete).toHaveBeenCalledWith({ where: { id: 3 } });

    prismaMock.financeDebt.findUnique.mockResolvedValue(null);
    expect((await del(DELETE_DEBT, "/api/finance/debts/4", { id: "4" })).status).toBe(404);
  });
});

describe("activos y líneas de crédito", () => {
  it("GET de un activo y PATCH parcial", async () => {
    prismaMock.financeAsset.findUnique.mockResolvedValue({ id: 2, title: "BTC", userId: "u1" });
    const one = await get(GET_ASSET, "/api/finance/assets/2", { id: "2" });
    expect(one.body).toEqual({ id: 2, title: "BTC" });

    prismaMock.financeAsset.update.mockResolvedValue({ id: 2, title: "BTC", quantity: dec("0.5") });
    const { status } = await patch(PATCH_ASSET, "/api/finance/assets/2", { quantity: 0.5 }, { id: "2" });
    expect(status).toBe(200);
    expect(prismaMock.financeAsset.update.mock.calls[0][0].data).toEqual({ quantity: 0.5 });
  });

  it("PATCH de línea de crédito: parcial y 404 si no existe", async () => {
    prismaMock.financeCreditLine.findUnique.mockResolvedValue({ id: 1 });
    prismaMock.financeCreditLine.update.mockResolvedValue({
      id: 1,
      name: "Tarjeta",
      creditLimit: dec("1000000"),
      totalDebt: null,
      movements: [],
    });
    const { status, body } = await patch(PATCH_LINE, "/api/finance/credit-lines/1", { creditLimit: 1000000 }, { id: "1" });
    expect(status).toBe(200);
    expect(body).toMatchObject({ name: "Tarjeta", limit: 1000000, available: 1000000 });

    prismaMock.financeCreditLine.findUnique.mockResolvedValue(null);
    expect((await patch(PATCH_LINE, "/api/finance/credit-lines/9", { name: "X" }, { id: "9" })).status).toBe(404);
  });
});
