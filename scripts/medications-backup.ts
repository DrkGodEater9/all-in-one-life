/**
 * Respaldo de medicamentos y tomas a backups/medications-<fecha>.json (solo lectura).
 *   npx tsx scripts/medications-backup.ts
 */
import "dotenv/config";
import { mkdirSync, writeFileSync } from "node:fs";
import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

async function main() {
  const [medications, logs] = await Promise.all([
    prisma.medication.findMany({ orderBy: { id: "asc" } }),
    prisma.medicationLog.findMany({ orderBy: { id: "asc" } }),
  ]);
  mkdirSync("backups", { recursive: true });
  const file = `backups/medications-${new Date().toISOString().replace(/[:.]/g, "-")}.json`;
  writeFileSync(file, JSON.stringify({ medications, logs }, null, 2));
  console.log(`${medications.length} medicamentos y ${logs.length} tomas → ${file}`);
}

main().finally(() => prisma.$disconnect());
