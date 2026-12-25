import type { Metadata } from "next";
import { PageHeader } from "@/components/layout/PageHeader";
import { SettingsClient } from "@/components/modules/settings/settings-client";

export const metadata: Metadata = {
  title: "Configuración — Personal OS",
  description: "Módulos, apariencia, metas y conexiones.",
};

export default function SettingsPage() {
  return (
    <>
      <PageHeader
        title="Configuración"
        description="Módulos, apariencia, metas y conexiones."
      />
      <SettingsClient />
    </>
  );
}
