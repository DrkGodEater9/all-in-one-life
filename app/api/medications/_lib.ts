import { Prisma } from "@prisma/client";
import { z } from "zod";
import { COLORS, FORMS, MAX_PER_WEEK, type Moments } from "@/components/modules/medications/schedule";

export { parseId, emptyToNull, queryObject } from "../projects/_lib";

export const dateKeySchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Formato de fecha inválido, se espera YYYY-MM-DD")
  .refine((v) => {
    const [y, m, d] = v.split("-").map(Number);
    const dt = new Date(Date.UTC(y, m - 1, d));
    return y >= 2000 && y <= 2100 && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
  }, "Fecha inexistente o fuera de rango (2000-2100)");

export const timeSchema = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Hora inválida, se espera HH:MM");

const freqSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("interval"), every: z.number().int().min(1).max(365) }),
  z.object({
    kind: z.literal("weekdays"),
    days: z
      .array(z.number().int().min(1).max(7))
      .min(1, "Elige al menos un día de la semana")
      .max(7)
      .transform((d) => [...new Set(d)].sort((a, b) => a - b)),
  }),
  z.object({
    kind: z.literal("perWeek"),
    n: z
      .number()
      .int()
      .min(1)
      .max(MAX_PER_WEEK, `Sin días seguidos caben máximo ${MAX_PER_WEEK} veces por semana`),
  }),
]);

const momentEnum = z.enum(["wake", "breakfast", "lunch", "dinner", "bed"]);

const slotSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("fixed"), time: timeSchema }),
  z.object({ kind: z.literal("moment"), moment: momentEnum }),
  z.object({
    kind: z.literal("after"),
    hours: z.number().min(0.5, "Mínimo media hora").max(23),
    ref: z.number().int().min(0).max(11),
  }),
  z.object({ kind: z.literal("perDay"), count: z.number().int().min(2).max(12) }),
]);

export const phaseSchema = z
  .object({
    days: z.number().int().min(1, "La duración mínima es 1 día").max(3650).nullable(),
    every: z.number().int().min(1).max(365).default(1),
    // Se ordenan y se quitan repetidas: dos tomas a la misma hora serían una sola.
    times: z
      .array(timeSchema)
      .max(24)
      .transform((t) => [...new Set(t)].sort()),
    dose: z.string().trim().max(100).nullable().optional(),
    label: z.string().trim().max(60).nullable().optional(),
    freq: freqSchema.nullable().optional(),
    slots: z.array(slotSchema).max(12).nullable().optional(),
    unit: z.enum(["days", "weeks", "control"]).nullable().optional(),
    controlDate: dateKeySchema.nullable().optional(),
  })
  .refine((p) => p.unit !== "control" || Boolean(p.controlDate), {
    message: "Pon la fecha del control para esa fase",
    path: ["controlDate"],
  })
  .refine(
    (p) => (p.slots ?? []).every((s, i) => s.kind !== "after" || s.ref < i),
    { message: "Una toma solo puede ir después de otra que esté antes en la lista", path: ["slots"] }
  );

export const phasesSchema = z
  .array(phaseSchema)
  .min(1, "Agrega al menos una fase")
  .max(30)
  .refine((phases) => phases.reduce((n, p) => n + (p.days ?? 0), 0) <= 3650, {
    message: "La pauta no puede durar más de 10 años",
  })
  .refine(
    (phases) => phases.every((p, i) => p.days !== null || i === phases.length - 1),
    { message: "Solo la última fase puede no tener fin" }
  );

const startAfterSchema = z.object({
  medicationId: z.number().int().positive(),
  phase: z.number().int().min(0).max(29).nullable(),
});

export const medicationBodySchema = z.object({
  name: z.string().trim().min(1, "El nombre es obligatorio").max(120),
  dose: z.string().trim().max(100).nullable().optional(),
  form: z.enum(FORMS).optional(),
  color: z.enum(COLORS).optional(),
  /** null = sin iniciar; se arranca con "Iniciar ahora". */
  startDate: dateKeySchema.nullable().optional(),
  startTime: timeSchema.nullable().optional(),
  startAfter: startAfterSchema.nullable().optional(),
  pausedUntil: dateKeySchema.nullable().optional(),
  repeat: z.boolean().optional(),
  active: z.boolean().optional(),
  instructions: z.string().trim().max(500).nullable().optional(),
  howToTake: z.string().trim().max(200).nullable().optional(),
  notes: z.string().trim().max(2000).nullable().optional(),
  doseUnit: z.string().trim().max(40).nullable().optional(),
  bodyZone: z.string().trim().max(80).nullable().optional(),
  alternateWith: z.string().trim().max(80).nullable().optional(),
  warnings: z.array(z.string().trim().min(1).max(200)).max(20).optional(),
  prescriptionId: z.number().int().positive().nullable().optional(),
  quantity: z.number().min(0).max(100000).nullable().optional(),
  perDose: z.number().positive("La cantidad por toma debe ser mayor que 0").max(10000).nullable().optional(),
  phases: phasesSchema,
});

export type MedicationBody = z.infer<typeof medicationBodySchema>;

export const logBodySchema = z.object({
  date: dateKeySchema,
  time: timeSchema,
  status: z.enum(["taken", "skipped", "snoozed"]).default("taken"),
  /** Hora real en que se tomó; si falta se usa la hora actual de Bogotá. */
  actualTime: timeSchema.nullable().optional(),
  /** Con status "snoozed": hasta qué hora se pospone. */
  snoozedUntil: timeSchema.nullable().optional(),
});

export const prescriptionBodySchema = z.object({
  doctor: z.string().trim().max(120).nullable().optional(),
  center: z.string().trim().max(120).nullable().optional(),
  issuedDate: dateKeySchema,
  validDays: z.number().int().min(1, "La vigencia mínima es 1 día").max(730).optional(),
  controlDate: dateKeySchema.nullable().optional(),
  notes: z.string().trim().max(1000).nullable().optional(),
});

export const settingsBodySchema = z
  .object({
    moments: z
      .object({
        wake: timeSchema,
        breakfast: timeSchema,
        lunch: timeSchema,
        dinner: timeSchema,
        bed: timeSchema,
      })
      .partial()
      .optional(),
    snoozeMinutes: z.number().int().min(1).max(240).optional(),
    remindersOn: z.boolean().optional(),
  })
  .refine((v) => Object.keys(v).length > 0, { message: "Nada que actualizar" })
  .refine((v) => !v.moments?.wake || !v.moments?.bed || v.moments.wake < v.moments.bed, {
    message: "La hora de despertar debe ser antes de la hora de acostarse",
  });

/** Campos de Medication a partir del cuerpo validado (solo los que vengan). */
export function medicationData(d: Partial<MedicationBody>, emptyToNull: (v: string | null | undefined) => string | null) {
  return {
    ...(d.name !== undefined && { name: d.name }),
    ...(d.dose !== undefined && { dose: emptyToNull(d.dose) }),
    ...(d.form !== undefined && { form: d.form }),
    ...(d.color !== undefined && { color: d.color }),
    ...(d.startDate !== undefined && { startDate: d.startDate }),
    ...(d.startTime !== undefined && { startTime: d.startTime }),
    ...(d.startAfter !== undefined && { startAfter: d.startAfter === null ? Prisma.DbNull : d.startAfter }),
    ...(d.pausedUntil !== undefined && { pausedUntil: d.pausedUntil }),
    ...(d.repeat !== undefined && { repeat: d.repeat }),
    ...(d.active !== undefined && { active: d.active }),
    ...(d.instructions !== undefined && { instructions: emptyToNull(d.instructions) }),
    ...(d.howToTake !== undefined && { howToTake: emptyToNull(d.howToTake) }),
    ...(d.notes !== undefined && { notes: emptyToNull(d.notes) }),
    ...(d.doseUnit !== undefined && { doseUnit: emptyToNull(d.doseUnit) }),
    ...(d.bodyZone !== undefined && { bodyZone: emptyToNull(d.bodyZone) }),
    ...(d.alternateWith !== undefined && { alternateWith: emptyToNull(d.alternateWith) }),
    ...(d.warnings !== undefined && { warnings: d.warnings }),
    ...(d.prescriptionId !== undefined && { prescriptionId: d.prescriptionId }),
    ...(d.quantity !== undefined && { quantity: d.quantity }),
    ...(d.perDose !== undefined && { perDose: d.perDose }),
    ...(d.phases !== undefined && { phases: d.phases }),
  };
}

export type MomentsInput = Partial<Moments>;
