import type { Metadata } from "next";
import { PageHeader } from "@/components/layout/PageHeader";
import { HackathonsClient } from "@/components/modules/hackathons/HackathonsClient";

export const metadata: Metadata = { title: "Hackatones" };

export default function HackathonsPage() {
  return (
    <>
      <PageHeader
        title="Hackatones"
        description="Los que sigues: fechas clave, inscripción y lo que te falta por hacer."
      />
      <HackathonsClient />
    </>
  );
}
