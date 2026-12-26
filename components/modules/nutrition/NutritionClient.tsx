"use client";

import * as React from "react";
import dynamic from "next/dynamic";
import { Skeleton, Tabs, TabsContent, TabsList, TabsTrigger, toast } from "@/components/ui";
import { api, qs } from "@/lib/api";
import { toDateKey } from "@/lib/utils";
import { NutritionHeader } from "./NutritionHeader";
import { TodayTab } from "./TodayTab";
// Gráfica de peso con recharts: fuera del bundle inicial de /nutrition.
const WeightTab = dynamic(() => import("./WeightTab").then((m) => m.WeightTab), {
  ssr: false,
  loading: () => <Skeleton className="h-64 w-full" />,
});
import { WaterTab } from "./WaterTab";
import { RecipesTab } from "./RecipesTab";
import { ShoppingTab, type PlanEntry } from "./ShoppingTab";
import type {
  DayLog,
  Recipe,
  Streak,
  Summary,
  WaterDay,
  WeightLog,
} from "./types";
import { useUrlTab } from "@/lib/use-url-tab";
import { ErrorState } from "@/components/ui/error-state";

const TABS = ["today", "recipes", "shopping", "water", "weight"] as const;

export function NutritionClient() {
  const [tab, setTab] = useUrlTab(TABS, "today");
  // La fecha se fija en el cliente para respetar el huso del usuario.
  const [date, setDate] = React.useState<string | null>(null);
  React.useEffect(() => setDate(toDateKey()), []);

  const [summary, setSummary] = React.useState<Summary | null>(null);
  const [streak, setStreak] = React.useState<Streak | null>(null);
  const [log, setLog] = React.useState<DayLog | null>(null);
  const [weights, setWeights] = React.useState<WeightLog[]>([]);
  const [water, setWater] = React.useState<WaterDay | null>(null);

  const [recipes, setRecipes] = React.useState<Recipe[] | null>(null);
  // Lista de compras: se recuerda en este navegador.
  const [plan, setPlan] = React.useState<PlanEntry[]>([]);
  React.useEffect(() => {
    try {
      const raw = localStorage.getItem("nutrition-shopping-plan");
      if (raw) setPlan(JSON.parse(raw) as PlanEntry[]);
    } catch {
      /* sin almacenamiento: la lista vive solo en memoria */
    }
  }, []);
  const updatePlan = React.useCallback((next: PlanEntry[]) => {
    setPlan(next);
    try {
      localStorage.setItem("nutrition-shopping-plan", JSON.stringify(next));
    } catch {
      /* ignorar */
    }
  }, []);
  const togglePlan = (id: number) =>
    updatePlan(plan.some((p) => p.id === id) ? plan.filter((p) => p.id !== id) : [...plan, { id, servings: 1 }]);

  // El aviso solo hace falta si ya hay datos en pantalla (recarga fallida);
  // en la primera carga cada pestaña muestra su propio error con "Reintentar".
  const loaded = React.useRef({ recipes: false, day: false, weight: false, water: false });

  const [recipesFailed, setRecipesFailed] = React.useState(false);
  const [dayFailed, setDayFailed] = React.useState(false);
  const [weightFailed, setWeightFailed] = React.useState(false);
  const [waterFailed, setWaterFailed] = React.useState(false);

  const loadRecipes = React.useCallback(async () => {
    setRecipesFailed(false);
    try {
      setRecipes(await api.get<Recipe[]>("/nutrition/recipes"));
      loaded.current.recipes = true;
    } catch (error) {
      setRecipes([]);
      setRecipesFailed(true);
      if (loaded.current.recipes) {
        toast({
          title: "No se pudieron cargar las recetas",
          description: error instanceof Error ? error.message : undefined,
          variant: "destructive",
        });
      }
    }
  }, []);
  React.useEffect(() => {
    void loadRecipes();
  }, [loadRecipes]);

  const [loadingDay, setLoadingDay] = React.useState(true);
  const [loadingWeight, setLoadingWeight] = React.useState(true);
  const [loadingWater, setLoadingWater] = React.useState(true);

  const loadDay = React.useCallback(async (key: string) => {
    setLoadingDay(true);
    setDayFailed(false);
    try {
      const [s, l, st] = await Promise.all([
        api.get<Summary>(`/nutrition/summary${qs({ date: key })}`),
        api.get<DayLog>(`/nutrition/log${qs({ date: key })}`),
        api.get<Streak>(`/nutrition/streak${qs({ date: key })}`),
      ]);
      setSummary(s);
      setLog(l);
      setStreak(st);
      loaded.current.day = true;
    } catch (error) {
      setDayFailed(true);
      if (loaded.current.day) {
        toast({
          title: "No se pudo cargar el día",
          description: error instanceof Error ? error.message : undefined,
          variant: "destructive",
        });
      }
    } finally {
      setLoadingDay(false);
    }
  }, []);

  const loadWeights = React.useCallback(async () => {
    setLoadingWeight(true);
    setWeightFailed(false);
    try {
      setWeights(await api.get<WeightLog[]>("/nutrition/weight"));
      loaded.current.weight = true;
    } catch (error) {
      setWeightFailed(true);
      if (loaded.current.weight) {
        toast({
          title: "No se pudo cargar el peso",
          description: error instanceof Error ? error.message : undefined,
          variant: "destructive",
        });
      }
    } finally {
      setLoadingWeight(false);
    }
  }, []);

  const loadWater = React.useCallback(async (key: string) => {
    setLoadingWater(true);
    setWaterFailed(false);
    try {
      setWater(await api.get<WaterDay>(`/nutrition/water${qs({ date: key })}`));
      loaded.current.water = true;
    } catch (error) {
      setWaterFailed(true);
      if (loaded.current.water) {
        toast({
          title: "No se pudo cargar el agua",
          description: error instanceof Error ? error.message : undefined,
          variant: "destructive",
        });
      }
    } finally {
      setLoadingWater(false);
    }
  }, []);

  React.useEffect(() => {
    if (!date) return;
    void loadDay(date);
    void loadWeights();
    void loadWater(date);
  }, [date, loadDay, loadWeights, loadWater]);

  const refreshDay = React.useCallback(() => {
    if (date) void loadDay(date);
  }, [date, loadDay]);

  const refreshWater = React.useCallback(() => {
    if (date) void loadWater(date);
  }, [date, loadWater]);

  return (
    <Tabs value={tab} onValueChange={setTab}>
      {/* Lo diario primero: registrar lo que se come. En celular las pestañas ocupan todo el ancho. */}
      <TabsList className="flex w-full sm:inline-flex sm:w-auto">
        {[
          ["today", "Hoy"],
          ["recipes", "Recetas"],
          ["shopping", "Compras"],
          ["water", "Agua"],
          ["weight", "Peso"],
        ].map(([value, label]) => (
          <TabsTrigger key={value} value={value} className="flex-auto px-2 sm:flex-none sm:px-4">
            {label}
            {value === "shopping" && plan.length > 0 ? (
              <span className="font-mono text-text-3" aria-label={`${plan.length} recetas elegidas`}>
                {plan.length}
              </span>
            ) : null}
          </TabsTrigger>
        ))}
      </TabsList>

      <TabsContent value="today">
        {dayFailed && !log ? (
          <ErrorState title="No se pudo cargar el día" onRetry={refreshDay} />
        ) : (
          <div className="space-y-3">
            <NutritionHeader summary={summary} streak={streak} loading={!date || (loadingDay && !summary)} />
            <TodayTab
              date={date ?? ""}
              log={log}
              loading={!date || (loadingDay && !log)}
              onChanged={refreshDay}
            />
          </div>
        )}
      </TabsContent>

        <TabsContent value="recipes">
          {recipesFailed && !recipes?.length ? (
            <ErrorState title="No se pudieron cargar las recetas" onRetry={() => void loadRecipes()} />
          ) : (
            <RecipesTab
              date={date ?? ""}
              recipes={recipes}
              onReload={() => void loadRecipes()}
              onLogged={refreshDay}
              plan={plan.map((p) => p.id)}
              onTogglePlan={togglePlan}
            />
          )}
        </TabsContent>

        <TabsContent value="shopping">
          <ShoppingTab
            recipes={recipes}
            recipesFailed={recipesFailed && !recipes?.length}
            onRetryRecipes={() => void loadRecipes()}
            onGoToRecipes={() => setTab("recipes")}
            plan={plan}
            onChange={updatePlan}
          />
        </TabsContent>

        <TabsContent value="weight">
          {weightFailed && weights.length === 0 ? (
            <ErrorState title="No se pudo cargar tu peso" onRetry={() => void loadWeights()} />
          ) : (
            <WeightTab
              date={date ?? ""}
              logs={weights}
              loading={!date || (loadingWeight && weights.length === 0)}
              onChanged={loadWeights}
            />
          )}
        </TabsContent>

        <TabsContent value="water">
          {waterFailed && !water ? (
            <ErrorState title="No se pudo cargar el agua" onRetry={refreshWater} />
          ) : (
            <WaterTab
              date={date ?? ""}
              water={water}
              loading={!date || (loadingWater && !water)}
              onChanged={refreshWater}
            />
          )}
        </TabsContent>
    </Tabs>
  );
}

export default NutritionClient;
