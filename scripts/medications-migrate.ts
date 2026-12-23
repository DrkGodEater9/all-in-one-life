/**
 * Migra las pautas guardadas con el formato viejo al nuevo (`freq`, `unit`)
 * y comprueba, medicamento por medicamento, que programan exactamente lo mismo
 * durante 400 días. NO cambia nada si la comprobación falla.
 *
 *   # Probar sobre una copia (archivo de scripts/medications-backup.ts):
 *   npx tsx scripts/medications-migrate.ts --file backups/medications-XXXX.json
 *   # Probar contra la base real, sin escribir:
 *   npx tsx scripts/medications-migrate.ts
 *   # Aplicar a la base real:
 *   npx tsx scripts/medications-migrate.ts --apply
 *
 * Es idempotente. La app también lee el formato viejo, así que correrlo no es
 * obligatorio: solo deja los datos normalizados.
 */
import "dotenv/config";
import { readFileSync } from "node:fs";
import { PrismaClient } from "@prisma/client";
import { normalizeLegacyPhases, sameSchedule } from "../components/modules/medications/migrate";
import type { Phase } from "../components/modules/medications/schedule";

interface Row {
  id: number;
  name: string;
  startDate: string | null;
  repeat: boolean;
  active: boolean;
  phases: Phase[];
}

const args = process.argv.slice(2);
const apply = args.includes("--apply");
const fileIdx = args.indexOf("--file");
const file = fileIdx >= 0 ? args[fileIdx + 1] : null;

async function main() {
  const prisma = new PrismaClient();
  try {
    const rows: Row[] = file
      ? (JSON.parse(readFileSync(file, "utf8")) as { medications: Row[] }).medications
      : ((await prisma.medication.findMany({ orderBy: { id: "asc" } })) as unknown as Row[]);

    let bad = 0;
    const updates: Array<{ id: number; phases: Phase[] }> = [];
    for (const r of rows) {
      const before = { startDate: r.startDate ?? "2026-01-01", repeat: r.repeat, active: true, phases: r.phases };
      const phases = normalizeLegacyPhases(r.phases);
      const ok = sameSchedule(before, { ...before, phases }, before.startDate);
      console.log(`${ok ? "OK " : "MAL"} #${r.id} ${r.name} (${r.phases.length} fases)`);
      if (!ok) bad++;
      else updates.push({ id: r.id, phases });
    }
    if (bad) {
      console.error(`\n${bad} medicamento(s) cambiarían su programación. No se escribe nada.`);
      process.exitCode = 1;
      return;
    }
    if (file || !apply) {
      console.log(`\nTodo equivalente. ${file ? "(copia: nada que escribir)" : "Dry-run: usa --apply para escribir."}`);
      return;
    }
    for (const u of updates) await prisma.medication.update({ where: { id: u.id }, data: { phases: u.phases as never } });
    console.log(`\n${updates.length} medicamentos migrados.`);
  } finally {
    await prisma.$disconnect();
  }
}

void main();
