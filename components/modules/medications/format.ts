import { addDays } from "./schedule";

/** "vie, 3 ene" (con año solo si no es el de `today`). */
export function shortDate(key: string, today?: string) {
  const [y, m, d] = key.split("-").map(Number);
  return new Date(y, m - 1, d).toLocaleDateString("es", {
    weekday: "short",
    day: "numeric",
    month: "short",
    ...(today && today.slice(0, 4) !== key.slice(0, 4) ? { year: "numeric" as const } : {}),
  });
}

/** "hoy", "mañana", "ayer" o la fecha corta. */
export function relativeDay(key: string, today: string) {
  if (key === today) return "hoy";
  if (key === addDays(today, 1)) return "mañana";
  if (key === addDays(today, -1)) return "ayer";
  return shortDate(key, today);
}
