import { z } from "zod";
import type { JobApplication, Prisma } from "@prisma/client";
import { dbDateKey } from "@/lib/utils";
import {
  applicationStatusSchema,
  dateKeySchema,
  optionalText,
  requiredText,
  urlSchema,
} from "../_lib";

export const applicationBodySchema = z.object({
  company: requiredText("La empresa"),
  position: requiredText("El cargo"),
  url: z.union([urlSchema, z.literal("")]).nullable().optional(),
  source: optionalText(80).nullable().optional(),
  status: applicationStatusSchema.optional(),
  appliedAt: dateKeySchema.optional(),
  salary: optionalText(80).nullable().optional(),
  notes: optionalText(5000).nullable().optional(),
});

export const applicationFiltersSchema = z.object({
  status: applicationStatusSchema.optional(),
  /** Busca en empresa y cargo. */
  q: z.string().trim().min(1).optional(),
});

export function applicationWhere(
  filters: z.infer<typeof applicationFiltersSchema>
): Prisma.JobApplicationWhereInput {
  const where: Prisma.JobApplicationWhereInput = {};
  if (filters.status) where.status = filters.status;
  if (filters.q) {
    where.OR = [
      { company: { contains: filters.q, mode: "insensitive" } },
      { position: { contains: filters.q, mode: "insensitive" } },
    ];
  }
  return where;
}

/** `appliedAt` viaja como "YYYY-MM-DD" (columna @db.Date, leída en UTC). */
export function toApplicationDTO(row: JobApplication) {
  const { userId: _userId, ...rest } = row;
  return { ...rest, appliedAt: dbDateKey(row.appliedAt) };
}
