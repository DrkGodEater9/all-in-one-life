import { z } from "zod";
import { COLORS, FORMS } from "@/components/modules/medications/schedule";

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

export const phaseSchema = z.object({
  days: z.number().int().min(1).max(3650).nullable(),
  every: z.number().int().min(1).max(365),
  // Se ordenan y se quitan repetidas: dos tomas a la misma hora serían una sola.
  times: z
    .array(timeSchema)
    .max(24)
    .transform((t) => [...new Set(t)].sort()),
  dose: z.string().trim().max(100).nullable().optional(),
  label: z.string().trim().max(60).nullable().optional(),
});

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

export const medicationBodySchema = z.object({
  name: z.string().trim().min(1, "El nombre es obligatorio").max(120),
  dose: z.string().trim().max(100).nullable().optional(),
  form: z.enum(FORMS).optional(),
  color: z.enum(COLORS).optional(),
  startDate: dateKeySchema,
  repeat: z.boolean().optional(),
  active: z.boolean().optional(),
  instructions: z.string().trim().max(500).nullable().optional(),
  notes: z.string().trim().max(2000).nullable().optional(),
  phases: phasesSchema,
});

export const logBodySchema = z.object({
  date: dateKeySchema,
  time: timeSchema,
  status: z.enum(["taken", "skipped"]).default("taken"),
});
