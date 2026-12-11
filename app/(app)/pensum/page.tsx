import type { Metadata } from "next";
import { PageHeader } from "@/components/layout/PageHeader";
import { PensumClient } from "@/components/modules/pensum/PensumClient";

export const metadata: Metadata = { title: "Pensum" };

export default function PensumPage() {
  return (
    <>
      <PageHeader
        title="Pensum"
        description="Ingeniería de Sistemas: materias vistas, notas, ruta de formación y promedios."
      />
      <PensumClient />
    </>
  );
}
