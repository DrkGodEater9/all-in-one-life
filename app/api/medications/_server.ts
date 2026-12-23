import { prisma } from "@/lib/db";
import {
  mergeMoments,
  resolveStarts,
  withResolvedStart,
  type DepMed,
  type Moments,
  type Phase,
  type ScheduleCtx,
  type StartAfter,
  type StartResolution,
} from "@/components/modules/medications/schedule";

type MedRow = Awaited<ReturnType<typeof prisma.medication.findMany>>[number];

export function toDep(m: MedRow): DepMed {
  return {
    id: m.id,
    startDate: m.startDate,
    startTime: m.startTime,
    startAfter: (m.startAfter as unknown as StartAfter | null) ?? null,
    pausedUntil: m.pausedUntil,
    repeat: m.repeat,
    active: m.active,
    phases: m.phases as unknown as Phase[],
  };
}

export async function getSettings() {
  const row = await prisma.medicationSettings.findFirst();
  return {
    moments: mergeMoments(row?.moments as Partial<Moments> | null),
    snoozeMinutes: row?.snoozeMinutes ?? 10,
    remindersOn: row?.remindersOn ?? false,
  };
}

/** Medicamentos con su día 1 ya resuelto (incluye los que dependen de otro) y los momentos del día. */
export async function loadSchedules() {
  const [meds, settings] = await Promise.all([
    prisma.medication.findMany({ orderBy: { id: "asc" } }),
    getSettings(),
  ]);
  const starts = resolveStarts(meds.map(toDep));
  const ctx: ScheduleCtx = { moments: settings.moments };
  const entries = meds.map((m) => {
    const res: StartResolution | undefined = starts.get(m.id);
    return { med: m, res, sched: withResolvedStart(toDep(m), res) };
  });
  return { entries, settings, ctx };
}

import { badRequest } from "@/lib/http";
import { START_ERROR_LABEL } from "@/components/modules/medications/schedule";

/** Valida la dependencia "empieza cuando otro…" y la fórmula antes de guardar. */
export async function assertRefs(
  selfId: number | null,
  refs: { startAfter?: StartAfter | null; prescriptionId?: number | null }
) {
  const { startAfter, prescriptionId } = refs;
  if (prescriptionId) {
    const p = await prisma.prescription.findUnique({ where: { id: prescriptionId }, select: { id: true } });
    if (!p) throw badRequest("La fórmula elegida no existe");
  }
  if (!startAfter) return;
  if (selfId !== null && startAfter.medicationId === selfId) {
    throw badRequest("Un medicamento no puede esperarse a sí mismo");
  }
  const meds = await prisma.medication.findMany();
  if (!meds.some((m) => m.id === startAfter.medicationId)) {
    throw badRequest("El medicamento del que depende no existe");
  }
  if (selfId !== null) {
    const deps = meds.map((m) => (m.id === selfId ? { ...toDep(m), startAfter } : toDep(m)));
    const err = resolveStarts(deps).get(selfId)?.error;
    if (err === "cycle") throw badRequest(START_ERROR_LABEL.cycle);
  }
  const target = meds.find((m) => m.id === startAfter.medicationId)!;
  const count = (target.phases as unknown as Phase[]).length;
  if (startAfter.phase !== null && startAfter.phase >= count) {
    throw badRequest(`Ese medicamento solo tiene ${count} ${count === 1 ? "fase" : "fases"}`);
  }
}
