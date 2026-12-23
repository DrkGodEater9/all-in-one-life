/**
 * Fecha y hora "de pared" en la zona horaria de la app (Bogotá, UTC-5, sin
 * horario de verano). Nunca uses `toISOString().slice(0, 10)` para saber qué
 * día es hoy: es UTC y desde las 7 pm en Colombia ya da el día siguiente.
 */
export const APP_TZ = "America/Bogota";

function parts(d: Date, tz: string) {
  const out: Record<string, string> = {};
  for (const p of new Intl.DateTimeFormat("en-CA", {
    timeZone: tz,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(d)) {
    out[p.type] = p.value;
  }
  return out;
}

/** 'YYYY-MM-DD' de ese instante en la zona dada. */
export function dateKeyInZone(d: Date = new Date(), tz: string = APP_TZ): string {
  const p = parts(d, tz);
  return `${p.year}-${p.month}-${p.day}`;
}

/** 'HH:MM' de ese instante en la zona dada. */
export function timeInZone(d: Date = new Date(), tz: string = APP_TZ): string {
  const p = parts(d, tz);
  return `${p.hour === "24" ? "00" : p.hour}:${p.minute}`;
}

/** Minutos desde medianoche en la zona dada. */
export function minutesInZone(d: Date = new Date(), tz: string = APP_TZ): number {
  const [h, m] = timeInZone(d, tz).split(":").map(Number);
  return h * 60 + m;
}

/** Hoy, como 'YYYY-MM-DD', en la zona de la app. */
export function todayKey(tz: string = APP_TZ): string {
  return dateKeyInZone(new Date(), tz);
}
