import { z } from "zod";
import type { PensumCourse } from "@prisma/client";
import {
  MAX_GRADE,
  MAX_PERIOD,
  MIN_GRADE,
  ROUTE_IDS,
  SLOT_KEYS,
} from "@/components/modules/pensum/catalog";
import { COURSE_STATUSES, type Cut, type TakenCourse } from "@/components/modules/pensum/utils";
import { prisma, type Tx } from "@/lib/db";
import { badRequest } from "@/lib/http";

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

export function parseKey(raw: string) {
  const r = slotKeySchema.safeParse(decodeURIComponent(raw));
  if (!r.success) throw badRequest("Esa materia no está en la malla");
  return r.data;
}

export function bodyToData(body: CourseBody) {
  return {
    status: body.status,
    period: body.period,
    grade: body.status === "vista" ? (body.grade as number) : null,
    name: body.name?.trim() || null,
    cuts: body.cuts ?? [],
  };
}

/** Crea o actualiza la materia `key` del usuario. */
export async function upsertCourse(db: Tx | typeof prisma, key: string, body: CourseBody) {
  const data = bodyToData(body);
  const existing = await db.pensumCourse.findFirst({ where: { key }, select: { id: true } });
  return existing
    ? db.pensumCourse.update({ where: { id: existing.id }, data })
    : db.pensumCourse.create({ data: { ...data, key } });
}

export async function setRoute(db: Tx | typeof prisma, route: string) {
  const existing = await db.pensumPlan.findFirst({ orderBy: { id: "asc" }, select: { id: true } });
  return existing
    ? db.pensumPlan.update({ where: { id: existing.id }, data: { route } })
    : db.pensumPlan.create({ data: { route } });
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
