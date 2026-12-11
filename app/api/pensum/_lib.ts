import { z } from "zod";
import type { PensumCourse } from "@prisma/client";
import {
  MAX_GRADE,
  MAX_PERIOD,
  MIN_GRADE,
  PENSUM_SLOTS,
  ROUTE_IDS,
  SLOT_KEYS,
} from "@/components/modules/pensum/catalog";
import { COURSE_STATUSES, type Cut, type TakenCourse } from "@/components/modules/pensum/utils";
import { prisma, type Tx } from "@/lib/db";
import { badRequest } from "@/lib/http";
import { requireUserId } from "@/lib/user-context";

const grade = z.number().min(MIN_GRADE).max(MAX_GRADE);

export const routeSchema = z.object({ route: z.enum(ROUTE_IDS) });

export const slotKeySchema = z
  .string()
  .refine((k) => SLOT_KEYS.has(k), "Esa materia no está en la malla");

/**
 * Una materia marcada. 'vista' exige nota definitiva; 'cursando' y 'planeada'
 * no la llevan (se descarta si llega).
 */
export const courseBodySchema = z
  .object({
    status: z.enum(COURSE_STATUSES),
    period: z.number().int().min(1).max(MAX_PERIOD),
    grade: grade.nullable().optional(),
    name: z.string().trim().max(120).nullable().optional(),
    cuts: z
      .array(z.object({ weight: z.number().min(0).max(100), grade: grade.nullable() }))
      .max(10)
      .optional(),
  })
  .refine((c) => c.status !== "vista" || typeof c.grade === "number", {
    message: "Una materia vista necesita su nota",
    path: ["grade"],
  });

export type CourseBody = z.infer<typeof courseBodySchema>;

/** Next ya entrega el parámetro decodificado; las claves son [a-z0-9-]. */
export function parseKey(raw: string) {
  const r = slotKeySchema.safeParse(raw);
  if (!r.success) throw badRequest("Esa materia no está en la malla");
  return r.data;
}

const FREE_KEYS = new Set(PENSUM_SLOTS.filter((s) => s.kind === "free").map((s) => s.key));

/**
 * Normaliza lo que se guarda: nota solo en 'vista', cortes solo en
 * 'cursando' y nombre solo en las casillas de electiva/extrínseca.
 */
export function bodyToData(key: string, body: CourseBody) {
  return {
    status: body.status,
    period: body.period,
    grade: body.status === "vista" ? (body.grade as number) : null,
    name: FREE_KEYS.has(key) ? body.name?.trim() || null : null,
    cuts: body.status === "cursando" ? body.cuts ?? [] : [],
  };
}

/** Crea o actualiza la materia `key` del usuario en una sola operación atómica. */
export async function upsertCourse(db: Tx | typeof prisma, key: string, body: CourseBody) {
  const data = bodyToData(key, body);
  return db.pensumCourse.upsert({
    where: { userId_key: { userId: requireUserId(), key } },
    create: { ...data, key },
    update: data,
  });
}

export async function setRoute(db: Tx | typeof prisma, route: string) {
  return db.pensumPlan.upsert({
    where: { userId: requireUserId() },
    create: { route },
    update: { route },
  });
}

export function toCourseDTO(row: PensumCourse): TakenCourse & { key: string } {
  return {
    key: row.key,
    status: row.status as TakenCourse["status"],
    period: row.period,
    grade: row.grade,
    cuts: Array.isArray(row.cuts) ? (row.cuts as unknown as Cut[]) : [],
    ...(row.name ? { name: row.name } : {}),
  };
}
