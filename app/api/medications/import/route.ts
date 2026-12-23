import { z } from "zod";
import { withAuth } from "@/lib/auth";
import { badRequest, created } from "@/lib/http";
import { prisma } from "@/lib/db";
import { emptyToNull, medicationBodySchema, medicationData, prescriptionBodySchema } from "../_lib";

const importSchema = z.object({
  version: z.literal(1, { message: "Archivo de una versión que no conozco" }),
  prescriptions: z
    .array(prescriptionBodySchema.extend({ ref: z.number().int() }))
    .max(200)
    .default([]),
  medications: z
    .array(
      medicationBodySchema
        .omit({ startAfter: true, prescriptionId: true })
        .extend({
          ref: z.number().int(),
          startAfterRef: z.number().int().nullable().optional(),
          startAfterPhase: z.number().int().min(0).nullable().optional(),
          prescriptionRef: z.number().int().nullable().optional(),
        })
    )
    .min(1, "El archivo no trae medicamentos")
    .max(200),
});

/**
 * POST /api/medications/import — crea los medicamentos y fórmulas de un
 * archivo exportado. Siempre agrega (no pisa los existentes). `?reset=1`
 * deja todos sin iniciar.
 */
export const POST = withAuth(async ({ req, searchParams }) => {
  const parsed = importSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) throw badRequest(parsed.error.issues[0]?.message ?? "Archivo inválido");
  const { prescriptions, medications } = parsed.data;
  const reset = searchParams.get("reset") === "1";

  const rxMap = new Map<number, number>();
  for (const p of prescriptions) {
    const row = await prisma.prescription.create({
      data: {
        doctor: emptyToNull(p.doctor),
        center: emptyToNull(p.center),
        issuedDate: p.issuedDate,
        validDays: p.validDays ?? 60,
        controlDate: p.controlDate ?? null,
        notes: emptyToNull(p.notes),
      },
    });
    rxMap.set(p.ref, row.id);
  }

  const medMap = new Map<number, number>();
  for (const m of medications) {
    const row = await prisma.medication.create({
      data: {
        ...medicationData(m, emptyToNull),
        name: m.name,
        phases: m.phases,
        form: m.form ?? "pastilla",
        color: m.color ?? "blue",
        repeat: m.repeat ?? false,
        active: m.active ?? true,
        startDate: reset ? null : (m.startDate ?? null),
        startTime: reset ? null : (m.startTime ?? null),
        prescriptionId: m.prescriptionRef != null ? (rxMap.get(m.prescriptionRef) ?? null) : null,
      },
    });
    medMap.set(m.ref, row.id);
  }

  // Segunda pasada: las dependencias apuntan a los ids nuevos.
  for (const m of medications) {
    const target = m.startAfterRef != null ? medMap.get(m.startAfterRef) : undefined;
    if (!target || target === medMap.get(m.ref)) continue;
    await prisma.medication.update({
      where: { id: medMap.get(m.ref)! },
      data: { startAfter: { medicationId: target, phase: m.startAfterPhase ?? null } },
    });
  }

  return created({ medications: medMap.size, prescriptions: rxMap.size });
});
