"use client";

import * as React from "react";
import dynamic from "next/dynamic";
import { Skeleton, Tabs, TabsContent, TabsList, TabsTrigger, toast } from "@/components/ui";
import { api, ApiClientError } from "@/lib/api";
import { RoutinesTab } from "@/components/modules/gym/RoutinesTab";
import { WorkoutsTab } from "@/components/modules/gym/WorkoutsTab";
// Ambas pestañas dibujan con recharts (~100 kB). Se cargan solo cuando el
// usuario entra a ellas, en vez de pesar en la carga inicial de /gym.
const ProgressTab = dynamic(
  () => import("@/components/modules/gym/ProgressTab").then((m) => m.ProgressTab),
  { ssr: false, loading: () => <Skeleton className="h-64 w-full" /> }
);
const MeasurementsTab = dynamic(
  () => import("@/components/modules/gym/MeasurementsTab").then((m) => m.MeasurementsTab),
  { ssr: false, loading: () => <Skeleton className="h-64 w-full" /> }
);
import type { Routine } from "@/components/modules/gym/types";
import { useUrlTab } from "@/lib/use-url-tab";
import { ErrorState } from "@/components/ui/error-state";

const TABS = ["rutinas", "entrenos", "progreso", "medidas"] as const;

export function GymClient() {
  const [tab, setTab] = useUrlTab(TABS, "rutinas");
  const [routines, setRoutines] = React.useState<Routine[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [failed, setFailed] = React.useState(false);

  const loadRoutines = React.useCallback(async () => {
    try {
      setRoutines(await api.get<Routine[]>("/gym/routines"));
      setFailed(false);
    } catch (error) {
      setFailed(true);
      toast({
        variant: "destructive",
        title: "No se pudieron cargar las rutinas",
        description:
          error instanceof ApiClientError ? error.message : "Intenta de nuevo",
      });
    } finally {
      setLoading(false);
    }
  }, []);

  React.useEffect(() => {
    void loadRoutines();
  }, [loadRoutines]);

  return (
    <Tabs value={tab} onValueChange={setTab}>
      <TabsList className="grid w-full grid-cols-4">
        <TabsTrigger value="rutinas">Rutinas</TabsTrigger>
        <TabsTrigger value="entrenos">Historial</TabsTrigger>
        <TabsTrigger value="progreso">Progreso</TabsTrigger>
        <TabsTrigger value="medidas">Medidas</TabsTrigger>
      </TabsList>

      <TabsContent value="rutinas">
        {failed && routines.length === 0 ? (
          <ErrorState title="No se pudieron cargar las rutinas" onRetry={() => void loadRoutines()} />
        ) : (
          <RoutinesTab routines={routines} loading={loading} onChanged={loadRoutines} />
        )}
      </TabsContent>
      <TabsContent value="entrenos">
        <WorkoutsTab onGoToRoutines={() => setTab("rutinas")} />
      </TabsContent>
      <TabsContent value="progreso">
        <ProgressTab />
      </TabsContent>
      <TabsContent value="medidas">
        <MeasurementsTab />
      </TabsContent>
    </Tabs>
  );
}
