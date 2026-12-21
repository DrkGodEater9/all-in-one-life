import type { Metadata } from "next";
import { PageHeader } from "@/components/layout/PageHeader";
import { MedicationsClient } from "@/components/modules/medications/MedicationsClient";

export const metadata: Metadata = { title: "Medicamentos" };

export default function MedicationsPage() {
  return (
    <>
      <PageHeader
        title="Medicamentos"
        description="Qué te toca tomar hoy y la pauta de cada medicamento, por fases."
      />
      <MedicationsClient />
    </>
  );
}
