/**
 * Helpers compartidos por las rutas de `/api/finance`.
 *
 * No es una route: Next solo trata como endpoint los archivos `route.ts`.
 */
import { Prisma, type FinanceSource } from "@prisma/client";
import { prisma } from "@/lib/db";
import { badRequest } from "@/lib/http";
import { parseDateKey, toDateKey } from "@/lib/utils";
import { z } from "zod";
import {
  FINANCE_CATEGORIES,
  SOURCE_NAMES,
  type SourceName,
} from "@/components/modules/finance/constants";

// ─────────────────────────────────────────
// Fuentes
// ─────────────────────────────────────────

/**
 * Devuelve las dos fuentes (`daily` y `savings`) creándolas con balance 0
 * si el seed no llegó a correr. Idempotente.
 */
export async function ensureSources(): Promise<Record<SourceName, FinanceSource>> {
  const existing = await prisma.financeSource.findMany({
    where: { name: { in: [...SOURCE_NAMES] } },
    orderBy: { id: "asc" },
  });

  const byName = new Map<string, FinanceSource>();
  for (const source of existing) {
    // Si por lo que sea hubiese duplicados, nos quedamos con el más antiguo.
    if (!byName.has(source.name)) byName.set(source.name, source);
  }

  for (const name of SOURCE_NAMES) {
    if (!byName.has(name)) {
      byName.set(name, await prisma.financeSource.create({ data: { name, balance: 0 } }));
    }
  }

  return {
    daily: byName.get("daily")!,
    savings: byName.get("savings")!,
  };
}

/**
 * Valida que el `sourceId` recibido corresponda a una fuente real.
 *
 * Una sola query: antes llamaba a `ensureSources()` (un findMany sobre la
 * tabla, más posibles creates) y ACTO SEGUIDO un findUnique del mismo id —
 * dos viajes a la base en cada POST de transacción y de deuda para validar
 * un id que el caller va a usar igual. El sembrado de las dos fuentes vive
 * en el seed y en `/finance/balance` (que sí necesita crearlas si faltan);
 * aquí basta con comprobar que la fila existe.
 */
export async function assertSourceExists(sourceId: number): Promise<FinanceSource> {
  const source = await prisma.financeSource.findUnique({ where: { id: sourceId } });
  if (!source) throw badRequest("La fuente indicada no existe");
  return source;
}

// ─────────────────────────────────────────
// Esquemas reutilizables
// ─────────────────────────────────────────

export const dateKeySchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Formato de fecha inválido, se espera YYYY-MM-DD");

export const monthKeySchema = z
  .string()
  .regex(/^\d{4}-\d{2}$/, "Formato de mes inválido, se espera YYYY-MM");

export const amountSchema = z
  .number({ invalid_type_error: "El monto debe ser un número" })
  .finite()
  .positive("El monto debe ser mayor que cero")
  .max(9_999_999_999, "El monto es demasiado grande");

export const categorySchema = z.enum(FINANCE_CATEGORIES);

const nonEmpty = <T extends z.ZodRawShape>(shape: z.ZodObject<T>) =>
  shape.partial().refine((v) => Object.keys(v).length > 0, { message: "Nada que actualizar" });

export const transactionFiltersSchema = z.object({
  type: z.enum(["expense", "income"]).optional(),
  category: z.string().min(1).optional(),
  sourceId: z.coerce.number().int().positive().optional(),
  from: dateKeySchema.optional(),
  to: dateKeySchema.optional(),
  /** Busca en las notas. */
  q: z.string().trim().min(1).optional(),
  /** Máximo de filas (las más recientes); sin él, todas. Lo ignora el export. */
  limit: z.coerce.number().int().min(1).max(1000).optional(),
});

export const monthlySummaryQuerySchema = z.object({
  month: monthKeySchema.optional(),
  sourceId: z.coerce.number().int().positive().optional(),
});

export const createTransactionSchema = z.object({
  type: z.enum(["expense", "income"]),
  amount: amountSchema,
  category: categorySchema,
  sourceId: z.number().int().positive(),
  date: dateKeySchema.optional(),
  notes: z.string().trim().max(500).optional().nullable(),
});

export const patchTransactionSchema = nonEmpty(createTransactionSchema);

export const debtFiltersSchema = z.object({
  direction: z.enum(["i_owe", "they_owe_me"]).optional(),
  isSettled: z
    .enum(["true", "false"])
    .transform((v) => v === "true")
    .optional(),
});

export const createDebtSchema = z.object({
  direction: z.enum(["i_owe", "they_owe_me"]),
  person: z
    .string()
    .trim()
    .min(1, "Indica la persona")
    .max(120)
    .regex(/^[\p{L}\s'’-]+$/u, "La persona solo puede llevar letras"),
  reason: z.string().trim().min(1, "Indica el motivo").max(240),
  amount: amountSchema,
  sourceId: z.number().int().positive(),
  date: dateKeySchema.optional(),
});

export const patchDebtSchema = nonEmpty(createDebtSchema);

export const debtPaymentSchema = z.object({
  amount: amountSchema,
  date: dateKeySchema.optional(),
});

export const assetSchema = z.object({
  title: z.string().trim().min(1, "Indica un título").max(160),
  quantity: z
    .number({ invalid_type_error: "La cantidad debe ser un número" })
    .finite()
    .positive("La cantidad debe ser mayor que cero")
    .max(99_999_999, "La cantidad es demasiado grande"),
  unit: z.string().trim().max(32).optional().nullable(),
  priceEach: z
    .number({ invalid_type_error: "El precio debe ser un número" })
    .finite()
    .nonnegative("El precio no puede ser negativo")
    .max(9_999_999_999, "El precio es demasiado grande")
    .optional()
    .nullable(),
  notes: z.string().trim().max(500).optional().nullable(),
});

export const patchAssetSchema = nonEmpty(assetSchema);

/** "" o espacios → null; si no, el texto recortado. */
export function textOrNull(value: string | null | undefined): string | null {
  return value?.trim() ? value.trim() : null;
}

export type TransactionFilters = z.infer<typeof transactionFiltersSchema>;

/** `params.id` numérico. Lanza 400 si no es un entero positivo. */
export function parseId(raw: string | string[] | undefined): number {
  const value = Array.isArray(raw) ? raw[0] : raw;
  const id = Number(value);
  if (!Number.isInteger(id) || id <= 0) throw badRequest("id inválido");
  return id;
}

/** Convierte un `URLSearchParams` en objeto plano, omitiendo valores vacíos. */
export function queryObject(searchParams: URLSearchParams): Record<string, string> {
  const out: Record<string, string> = {};
  searchParams.forEach((value, key) => {
    if (value !== "") out[key] = value;
  });
  return out;
}

// ─────────────────────────────────────────
// Fechas
// ─────────────────────────────────────────

/**
 * Reexportados de `@/lib/utils` para que las rutas de finanzas tengan
 * un único punto de importación:
 * - `parseDateKey('YYYY-MM-DD')` → Date UTC medianoche (columnas @db.Date)
 * - `toDateKey(date)`            → 'YYYY-MM-DD' en hora local
 */
export { parseDateKey, toDateKey };

/** Date de una columna @db.Date → 'YYYY-MM-DD'. */
export function toDateKeyUTC(date: Date): string {
  return date.toISOString().slice(0, 10);
}

/** Mes actual como 'YYYY-MM' en hora local. */
export function currentMonthKey(now = new Date()): string {
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
}

/** Rango [inicio, finExclusivo) en UTC para un mes 'YYYY-MM'. */
export function monthRange(month: string): { start: Date; end: Date } {
  const [year, m] = month.split("-").map(Number);
  return {
    start: new Date(Date.UTC(year, m - 1, 1)),
    end: new Date(Date.UTC(year, m, 1)),
  };
}

// ─────────────────────────────────────────
// Consultas
// ─────────────────────────────────────────

/** Construye el `where` del listado y del export a partir de los filtros. */
export function transactionWhere(
  filters: TransactionFilters
): Prisma.FinanceTransactionWhereInput {
  const where: Prisma.FinanceTransactionWhereInput = {};
  if (filters.type) where.type = filters.type;
  if (filters.category) where.category = filters.category;
  if (filters.sourceId) where.sourceId = filters.sourceId;
  if (filters.q) where.notes = { contains: filters.q, mode: "insensitive" };
  if (filters.from || filters.to) {
    where.date = {
      ...(filters.from ? { gte: parseDateKey(filters.from) } : {}),
      ...(filters.to ? { lte: parseDateKey(filters.to) } : {}),
    };
  }
  return where;
}

/** Decimal de Prisma (o number/string) → number. */
export function num(value: Prisma.Decimal | number | string | null | undefined): number {
  if (value === null || value === undefined) return 0;
  return Number(value.toString());
}

/** Redondea a 2 decimales, que es la precisión de las columnas Decimal(12,2). */
export function money(value: number): number {
  // +Number.EPSILON: `1.005 * 100` es en realidad 100.49999999999999 en
  // punto flotante, así que Math.round lo trunca a 100 (1.00) en vez de
  // redondear a 1.01. El epsilon empuja esos casos límite al lado correcto.
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

/**
 * Efecto de una transacción sobre el balance de su fuente:
 * `income` suma, `expense` resta.
 */
export function balanceDelta(type: string, amount: number): number {
  return type === "income" ? money(amount) : -money(amount);
}

// ─────────────────────────────────────────
// Líneas de crédito
// ─────────────────────────────────────────

export const creditMovementTypeSchema = z.enum(["withdrawal", "payment"]);

export const creditLineSchema = z.object({
  name: z.string().trim().min(1, "El nombre es obligatorio").max(80),
  creditLimit: z.number().finite().positive().max(9_999_999_999).nullable().optional(),
  totalDebt: z.number().finite().min(0).max(9_999_999_999).nullable().optional(),
});

export const patchCreditLineSchema = nonEmpty(creditLineSchema);

export const creditMovementSchema = z.object({
  type: creditMovementTypeSchema,
  amount: amountSchema,
  date: dateKeySchema.optional(),
  notes: z.string().trim().max(500).optional(),
});

/**
 * Cupo: usado = Σ retiros; disponible = cupo − usado. Los pagos NO devuelven cupo
 * (es un crédito: pagar baja lo que debes, no lo que ya usaste). Solo depende
 * de los movimientos.
 * Deuda (`totalDebt`) es un seguimiento APARTE, independiente del cupo:
 * debe = total a pagar (`totalDebt`, fijo) − Σ pagos; los retiros no cuentan
 * (null si no se lleva).
 * Nunca negativo hacia afuera.
 */
export function creditLineBalance(
  movements: { type: string; amount: Prisma.Decimal | number }[],
  creditLimit: Prisma.Decimal | number | null,
  totalDebt: Prisma.Decimal | number | null = null
) {
  let withdrawn = 0;
  let paid = 0;
  for (const m of movements) {
    if (m.type === "withdrawal") withdrawn += num(m.amount);
    else paid += num(m.amount);
  }
  const limit = creditLimit === null || creditLimit === undefined ? null : num(creditLimit);
  const used = money(withdrawn);
  const tracked = totalDebt !== null && totalDebt !== undefined;
  return {
    used,
    limit,
    available: limit === null ? null : money(Math.max(0, limit - used)),
    owed: tracked ? Math.max(0, money(num(totalDebt) - paid)) : null,
  };
}

/** Valida que la línea de crédito exista. */
export async function assertCreditLineExists(id: number) {
  const line = await prisma.financeCreditLine.findUnique({ where: { id } });
  if (!line) throw badRequest("La línea de crédito indicada no existe");
  return line;
}
