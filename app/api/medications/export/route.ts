import { withAuth } from "@/lib/auth";
import { ok } from "@/lib/http";
import { prisma } from "@/lib/db";
import { getSettings } from "../_server";

/** GET /api/medications/export — todo el módulo en un JSON (sin el historial de tomas). */
export const GET = withAuth(async () => {
  const [meds, prescriptions, settings] = await Promise.all([
    prisma.medication.findMany({ orderBy: { id: "asc" } }),
    prisma.prescription.findMany({ orderBy: { id: "asc" } }),
    getSettings(),
  ]);
  return ok({
    version: 1,
    exportedAt: new Date().toISOString(),
    settings,
    prescriptions: prescriptions.map((p) => ({
      ref: p.id,
      doctor: p.doctor,
      center: p.center,
      issuedDate: p.issuedDate,
      validDays: p.validDays,
      controlDate: p.controlDate,
      notes: p.notes,
    })),
    medications: meds.map((m) => ({
      ref: m.id,
      name: m.name,
      dose: m.dose,
      form: m.form,
      color: m.color,
      startDate: m.startDate,
      startTime: m.startTime,
      startAfterRef: (m.startAfter as { medicationId: number; phase: number | null } | null)?.medicationId ?? null,
      startAfterPhase: (m.startAfter as { medicationId: number; phase: number | null } | null)?.phase ?? null,
      pausedUntil: m.pausedUntil,
      repeat: m.repeat,
      active: m.active,
      instructions: m.instructions,
      howToTake: m.howToTake,
      notes: m.notes,
      doseUnit: m.doseUnit,
      bodyZone: m.bodyZone,
      alternateWith: m.alternateWith,
      warnings: m.warnings,
      quantity: m.quantity,
      perDose: m.perDose,
      prescriptionRef: m.prescriptionId,
      phases: m.phases,
    })),
  });
});
