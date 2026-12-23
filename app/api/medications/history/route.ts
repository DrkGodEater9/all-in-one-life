import { withAuth } from "@/lib/auth";
import { badRequest, ok } from "@/lib/http";
import { prisma } from "@/lib/db";
import { todayKey } from "@/lib/tz";
import { addDays, diffDays, dueOn, isoWeekday } from "@/components/modules/medications/schedule";
import { dateKeySchema, queryObject } from "../_lib";
import { loadSchedules } from "../_server";

const MAX_DAYS = 120;

/**
 * GET /api/medications/history?from=&to= (por defecto, las últimas 4 semanas)
 *
 * Por día: tomas esperadas, tomadas, omitidas y sin registrar. Por semana
 * (lunes a domingo): adherencia = tomadas / esperadas.
 */
export const GET = withAuth(async ({ searchParams }) => {
  const q = queryObject(searchParams);
  const today = todayKey();
  const to = dateKeySchema.parse(q.to ?? today) > today ? today : dateKeySchema.parse(q.to ?? today);
  const from = dateKeySchema.parse(q.from ?? addDays(to, -27));
  if (from > to) throw badRequest("La fecha de inicio es posterior a la final");
  if (diffDays(to, from) + 1 > MAX_DAYS) throw badRequest(`Máximo ${MAX_DAYS} días por consulta`);

  const { entries, ctx } = await loadSchedules();
  const logs = await prisma.medicationLog.findMany({ where: { date: { gte: from, lte: to } } });
  const logByKey = new Map(logs.map((l) => [`${l.medicationId}|${l.date}|${l.time}`, l.status]));

  const days: Array<{ date: string; expected: number; taken: number; skipped: number; missed: number }> = [];
  for (let date = from; date <= to; date = addDays(date, 1)) {
    let expected = 0;
    let taken = 0;
    let skipped = 0;
    for (const { med, sched } of entries) {
      const due = dueOn(sched, date, ctx);
      if (!due) continue;
      for (const time of due.times) {
        expected++;
        const s = logByKey.get(`${med.id}|${date}|${time}`);
        if (s === "taken") taken++;
        else if (s === "skipped") skipped++;
      }
    }
    days.push({ date, expected, taken, skipped, missed: expected - taken - skipped });
  }

  const weeks = new Map<string, { start: string; expected: number; taken: number; skipped: number }>();
  for (const d of days) {
    const start = addDays(d.date, -(isoWeekday(d.date) - 1));
    const w = weeks.get(start) ?? { start, expected: 0, taken: 0, skipped: 0 };
    w.expected += d.expected;
    w.taken += d.taken;
    w.skipped += d.skipped;
    weeks.set(start, w);
  }
  const weekList = [...weeks.values()]
    .sort((a, b) => b.start.localeCompare(a.start))
    .map((w) => ({ ...w, pct: w.expected ? Math.round((w.taken / w.expected) * 100) : null }));

  return ok({ from, to, days, weeks: weekList });
});
