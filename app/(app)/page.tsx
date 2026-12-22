import type { Metadata } from "next";
import { PageHeader } from "@/components/layout/PageHeader";
import { DashboardBoard } from "@/components/modules/dashboard/dashboard-board";
import { ServiceWorkerRegister } from "@/components/modules/dashboard/service-worker-register";

export const metadata: Metadata = {
  title: "Personal OS",
  description: "Tablero con una card por módulo, ordenable a tu gusto.",
};

/**
 * Dashboard home ("/"): un tablero de 3 columnas (1 en pantallas chicas) con
 * una card por módulo. Cada card carga su propio dato (ver
 * `components/modules/dashboard/*`): si la API de un módulo falla, solo esa
 * card muestra un error y el resto sigue funcionando. Las cards se reordenan
 * arrastrando el agarre ⋮⋮ de su cabecera.
 */
export default function HomePage() {
  return (
    <>
      <ServiceWorkerRegister />
      <PageHeader title="Home" description="Una card por módulo. Arrastra el ⋮⋮ para acomodarlas a tu gusto." />
      <DashboardBoard />
    </>
  );
}
