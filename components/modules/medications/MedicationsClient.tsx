"use client";

import * as React from "react";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui";
import { TodayTab } from "./TodayTab";
import { ConfigTab } from "./ConfigTab";
import { useMedicationReminders } from "./reminders";
import { api } from "@/lib/api";
import type { MedSettings } from "./types";
import { useUrlTab } from "@/lib/use-url-tab";

const TABS = ["today", "config"] as const;

export function MedicationsClient() {
  const [tab, setTab] = useUrlTab(TABS, "today");
  // Al cambiar la configuración, "Hoy" se vuelve a calcular.
  const [version, setVersion] = React.useState(0);
  const [remindersOn, setRemindersOn] = React.useState(false);
  // "Activar recordatorios" desde Hoy abre los ajustes directamente.
  const [wantsSettings, setWantsSettings] = React.useState(false);

  React.useEffect(() => {
    api
      .get<MedSettings>("/medications/settings")
      .then((s) => setRemindersOn(s.remindersOn))
      .catch(() => undefined);
  }, [version]);

  useMedicationReminders(remindersOn, () => setVersion((v) => v + 1));

  const select = (next: string) => {
    setWantsSettings(false);
    setTab(next);
  };

  return (
    <Tabs value={tab} onValueChange={select}>
      <TabsList className="flex w-full sm:inline-flex sm:w-auto">
        <TabsTrigger value="today" className="flex-1 sm:flex-none">
          Hoy
        </TabsTrigger>
        <TabsTrigger value="config" className="flex-1 sm:flex-none">
          Mis medicamentos
        </TabsTrigger>
      </TabsList>
      <TabsContent value="today" className="mt-4">
        <TodayTab
          reloadKey={version}
          onOpenConfig={(settings) => {
            setWantsSettings(Boolean(settings));
            setTab("config");
          }}
        />
      </TabsContent>
      <TabsContent value="config" className="mt-4">
        <ConfigTab openSettings={wantsSettings} onChanged={() => setVersion((v) => v + 1)} />
      </TabsContent>
    </Tabs>
  );
}
