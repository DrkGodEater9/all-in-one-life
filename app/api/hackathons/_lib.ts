import { z } from "zod";
import type { Hackathon, Prisma } from "@prisma/client";
import {
  DATES_CONFIDENCE,
  HACKATHON_RESULTS,
  HACKATHON_STATUSES,
  MODALITIES,
} from "@/components/modules/hackathons/constants";

export { parseId, emptyToNull, urlSchema } from "../projects/_lib";

const DATE_ONLY = /^\d{4}-\d{2}-\d{2}$/;

/**
 * Fecha del hackatón: ISO 8601 con offset ("2026-12-12T13:00:00-05:00"),
 * o "YYYY-MM-DD", que se toma como las 00:00 de Bogotá.
 */
export const instantSchema = z
  .string()
  .trim()
  .refine(
    (v) => DATE_ONLY.test(v) || z.string().datetime({ offset: true }).safeParse(v).success,
    "Fecha inválida: usa ISO 8601 con offset (2026-12-12T13:00:00-05:00) o YYYY-MM-DD"
  )
  .transform((v) => (DATE_ONLY.test(v) ? new Date(`${v}T00:00:00-05:00`) : new Date(v)));

const nullableInstant = instantSchema.nullable().optional();
const text = (max: number) => z.string().trim().max(max).nullable().optional();
const link = z.union([z.string().trim().url().max(500), z.literal("")]).nullable().optional();

export const hackathonBodySchema = z.object({
  slug: z
    .string()
    .trim()
    .min(1)
    .max(120)
    .regex(/^[a-z0-9][a-z0-9-]*$/, "El slug usa minúsculas, números y guiones")
    .nullable()
    .optional(),
  name: z.string().trim().min(1, "El nombre es obligatorio").max(200),
  organizer: text(200),
  modality: z.enum(MODALITIES).optional(),
  location: text(200),
  url: link,
  signupUrl: link,
  platform: text(80),
  status: z.enum(HACKATHON_STATUSES).optional(),
  applied: z.boolean().optional(),
  appliedAt: nullableInstant,
  signupOpensAt: nullableInstant,
  signupClosesAt: nullableInstant,
  startsAt: nullableInstant,
  endsAt: nullableInstant,
  submissionDueAt: nullableInstant,
  finalsStartsAt: nullableInstant,
  finalsEndsAt: nullableInstant,
  teamSize: text(200),
  theme: text(500),
  prizes: text(500),
  eligibility: text(500),
  answersSent: text(2000),
  pending: z.array(z.string().trim().min(1).max(300)).max(50).optional(),
  datesConfidence: z.enum(DATES_CONFIDENCE).optional(),
  notes: text(5000),
  resultsAt: nullableInstant,
  result: z.enum(HACKATHON_RESULTS).nullable().optional(),
  projectUrl: link,
  repoUrl: link,
  demoUrl: link,
  teammates: text(500),
  learnings: text(5000),
});

export const hackathonFiltersSchema = z.object({
  status: z.enum(HACKATHON_STATUSES).optional(),
});

export type HackathonBody = z.infer<typeof hackathonBodySchema>;

/** "" y null → null; undefined se queda fuera (no tocar). */
const nn = <T>(v: T | null | undefined | "") => (v === "" || v === undefined ? null : v);

const FIELDS = [
  "slug", "organizer", "location", "url", "signupUrl", "platform", "appliedAt",
  "signupOpensAt", "signupClosesAt", "startsAt", "endsAt", "submissionDueAt",
  "finalsStartsAt", "finalsEndsAt", "teamSize", "theme", "prizes", "eligibility",
  "answersSent", "notes", "resultsAt", "result", "projectUrl", "repoUrl", "demoUrl",
  "teammates", "learnings",
] as const;

/** Campos opcionales presentes en el body, listos para Prisma (create y update). */
export function bodyToData(data: Partial<HackathonBody>) {
  const out: Record<string, unknown> = {};
  if (data.name !== undefined) out.name = data.name;
  if (data.modality !== undefined) out.modality = data.modality;
  if (data.status !== undefined) out.status = data.status;
  if (data.applied !== undefined) out.applied = data.applied;
  if (data.pending !== undefined) out.pending = data.pending;
  if (data.datesConfidence !== undefined) out.datesConfidence = data.datesConfidence;
  for (const f of FIELDS) if (data[f] !== undefined) out[f] = nn(data[f]);
  return out as Prisma.HackathonUncheckedUpdateInput;
}

export function toHackathonDTO(row: Hackathon) {
  const { userId: _userId, ...rest } = row;
  return rest;
}
