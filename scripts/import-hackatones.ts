/**
 * Importa hackatones desde un JSON (esquema_version 1). Idempotente por slug:
 * si ya existe, actualiza sus datos.
 *
 *   SEED_USER_ID=<uuid> npx tsx scripts/import-hackatones.ts scripts/data/hackatones.json
 */
import { readFileSync } from "node:fs";
import type { Prisma } from "@prisma/client";
import { prisma, runAsUser } from "../lib/db";
import { syncHackathonEvents } from "../app/api/hackathons/_calendar";

const SEED_USER_ID = process.env.SEED_USER_ID;
if (!SEED_USER_ID) {
  console.error("Falta SEED_USER_ID (Supabase > Authentication > Users > UID)");
  process.exit(1);
}
const file = process.argv[2];
if (!file) {
  console.error("Uso: npx tsx scripts/import-hackatones.ts <archivo.json>");
  process.exit(1);
}

type Src = Record<string, any>;
const rows = (JSON.parse(readFileSync(file, "utf8")) as { hackatones: Src[] }).hackatones;

/** Con offset → tal cual; solo fecha → 00:00 de Bogotá; vacío → null. */
function when(v: string | null | undefined): Date | null {
  if (!v) return null;
  return new Date(/^\d{4}-\d{2}-\d{2}$/.test(v) ? `${v}T00:00:00-05:00` : v);
}

function toData(h: Src): Prisma.HackathonUncheckedCreateInput {
  return {
    slug: h.id,
    name: h.nombre,
    organizer: h.organizador ?? null,
    modality: h.modalidad ?? "online",
    location: h.lugar ?? null,
    url: h.url ?? null,
    signupUrl: h.url_inscripcion ?? null,
    platform: h.plataforma ?? null,
    status: h.estado ?? "aun_no_abre",
    applied: Boolean(h.postulado),
    appliedAt: when(h.fecha_postulacion),
    signupOpensAt: when(h.fecha_apertura_inscripcion),
    signupClosesAt: when(h.fecha_cierre_inscripcion),
    startsAt: when(h.fecha_inicio_evento),
    endsAt: when(h.fecha_fin_evento),
    submissionDueAt: when(h.fecha_entrega_proyecto),
    finalsStartsAt: when(h.finales?.inicio),
    finalsEndsAt: when(h.finales?.fin),
    teamSize: h.tamano_equipo ?? null,
    theme: h.tematica ?? null,
    prizes: h.premios ?? null,
    eligibility: h.elegibilidad ?? null,
    answersSent: h.respuestas_enviadas ?? null,
    pending: h.pendiente_usuario ?? [],
    datesConfidence: h.confianza_fechas ?? "confirmada",
    notes: h.notas ?? null,
  };
}

async function main() {
  try {
    let created = 0;
    for (const h of rows) {
      const data = toData(h);
      const existing = await prisma.hackathon.findFirst({ where: { slug: data.slug } });
      await prisma.$transaction(async (tx) => {
        const { slug: _slug, ...rest } = data;
        const row = existing
          ? await tx.hackathon.update({ where: { id: existing.id }, data: rest })
          : await tx.hackathon.create({ data });
        if (!existing) created += 1;
        await syncHackathonEvents(tx, row); // también deja sus eventos en el calendario
      });
    }
    console.log(`✓ Hackatones: ${created} nuevos, ${rows.length - created} actualizados`);
  } finally {
    await prisma.$disconnect();
  }
}

runAsUser(SEED_USER_ID, main).catch((e) => {
  console.error(e);
  process.exit(1);
});
