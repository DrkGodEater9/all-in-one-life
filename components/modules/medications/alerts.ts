import {
  addDays,
  diffDays,
  dueOn,
  type ScheduleCtx,
  type ScheduleMed,
} from "./schedule";

export interface PrescriptionLike {
  id: number;
  doctor?: string | null;
  center?: string | null;
  issuedDate: string;
  validDays: number;
  controlDate?: string | null;
}

export type AlertKind = "prescriptionExpiring" | "prescriptionExpired" | "controlSoon" | "controlPassed" | "runningOut";

export interface MedAlert {
  kind: AlertKind;
  severity: "warning" | "danger";
  text: string;
  medicationId?: number;
  prescriptionId?: number;
}

export const ALERT_DAYS = 7;
const SUPPLY_ALERT_DAYS = 5;

/** Último día en que la fórmula todavía sirve. */
export function prescriptionValidUntil(p: PrescriptionLike): string {
  return addDays(p.issuedDate, p.validDays);
}

function prescriptionName(p: PrescriptionLike) {
  return p.doctor ? `La fórmula de ${p.doctor}` : "La fórmula";
}

export function prescriptionAlerts(p: PrescriptionLike, today: string): MedAlert[] {
  const out: MedAlert[] = [];
  const left = diffDays(prescriptionValidUntil(p), today);
  if (left < 0) {
    out.push({ kind: "prescriptionExpired", severity: "danger", prescriptionId: p.id, text: `${prescriptionName(p)} venció hace ${-left} ${-left === 1 ? "día" : "días"}` });
  } else if (left <= ALERT_DAYS) {
    out.push({
      kind: "prescriptionExpiring",
      severity: "warning",
      prescriptionId: p.id,
      text: left === 0 ? `${prescriptionName(p)} vence hoy` : `${prescriptionName(p)} vence en ${left} ${left === 1 ? "día" : "días"}`,
    });
  }
  if (p.controlDate) {
    const c = diffDays(p.controlDate, today);
    if (c < 0 && c >= -30) {
      out.push({ kind: "controlPassed", severity: "danger", prescriptionId: p.id, text: `El control era hace ${-c} ${-c === 1 ? "día" : "días"}` });
    } else if (c >= 0 && c <= ALERT_DAYS) {
      out.push({
        kind: "controlSoon",
        severity: "warning",
        prescriptionId: p.id,
        text: c === 0 ? "El control es hoy" : `El control es en ${c} ${c === 1 ? "día" : "días"}`,
      });
    }
  }
  return out;
}

export interface SupplyEstimate {
  /** Unidades que se estima que ya gastaste. */
  used: number;
  remaining: number;
  /** Días de alcance al ritmo de los próximos 14 días; null si no se puede estimar. */
  daysLeft: number | null;
}

/** Cantidad entregada vs. consumo estimado (tomas programadas desde el inicio hasta hoy). */
export function estimateSupply(
  med: ScheduleMed,
  quantity: number,
  perDose: number,
  today: string,
  ctx?: ScheduleCtx
): SupplyEstimate | null {
  if (!med.startDate) return null;
  let doses = 0;
  const span = Math.min(3650, Math.max(0, diffDays(today, med.startDate)) + 1);
  for (let i = 0; i < span; i++) doses += dueOn(med, addDays(med.startDate, i), ctx)?.times.length ?? 0;
  const used = doses * perDose;
  const remaining = quantity - used;
  let future = 0;
  for (let i = 1; i <= 14; i++) future += dueOn(med, addDays(today, i), ctx)?.times.length ?? 0;
  const perDay = (future * perDose) / 14;
  return { used, remaining, daysLeft: perDay > 0 ? Math.max(0, remaining) / perDay : null };
}

export function supplyAlert(name: string, medicationId: number, s: SupplyEstimate | null): MedAlert | null {
  if (!s) return null;
  if (s.remaining <= 0) {
    return { kind: "runningOut", severity: "danger", medicationId, text: `Según tus tomas, a "${name}" ya se le acabó lo entregado` };
  }
  if (s.daysLeft !== null && s.daysLeft <= SUPPLY_ALERT_DAYS) {
    const d = Math.max(1, Math.round(s.daysLeft));
    return { kind: "runningOut", severity: "warning", medicationId, text: `"${name}" alcanza para unos ${d} ${d === 1 ? "día" : "días"}` };
  }
  return null;
}
