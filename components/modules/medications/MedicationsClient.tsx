"use client";

import * as React from "react";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui";
import { TodayTab } from "./TodayTab";
import { ConfigTab } from "./ConfigTab";
import { useMedicationReminders } from "./reminders";
import { api } from "@/lib/api";
import type { MedSettings } from "./types";

export function MedicationsClient() {
  // Al cambiar la configuración, "Hoy" se vuelve a calcular.
  const [version, setVersion] = React.useState(0);
  const [remindersOn, setRemindersOn] = React.useState(false);

  React.useEffect(() => {
    api
      .get<MedSettings>("/medications/settings")
      .then((s) => setRemindersOn(s.remindersOn))
      .catch(() => undefined);
  }, [version]);

  useMedicationReminders(remindersOn, () => setVersion((v) => v + 1));

  return (
    <Tabs defaultValue="today">
      <TabsList>
        <TabsTrigger value="today">Hoy</TabsTrigger>
        <TabsTrigger value="config">Configurar</TabsTrigger>
      </TabsList>
      <TabsContent value="today" className="mt-4">
        <TodayTab reloadKey={version} />
      </TabsContent>
      <TabsContent value="config" className="mt-4">
        <ConfigTab onChanged={() => setVersion((v) => v + 1)} />
      </TabsContent>
    </Tabs>
  );
}
