"use client";

import * as React from "react";
import { Minus, Plus, ShoppingBasket, X } from "lucide-react";
import { Button, Card, Checkbox, EmptyState, Progress, SectionHeader, Skeleton } from "@/components/ui";
import { ErrorState } from "@/components/ui/error-state";
import { formatNumber } from "@/lib/utils";
import { Segmented } from "./parts";
import { ProductList } from "./ProductList";
import { formatCop } from "./RecipeDetailDialog";
import type { Recipe } from "./types";

export type PlanEntry = { id: number; servings: number };

type Line = {
  key: string;
  name: string;
  /** Suma por unidad ("und", "ml", "g"…): una misma compra puede mezclar unidades. */
  amounts: Map<string, number>;
  cost: number;
  recipes: Set<string>;
};

function amountText(amounts: Map<string, number>) {
  return [...amounts.entries()].map(([unit, n]) => `${formatNumber(Math.round(n * 100) / 100)} ${unit}`).join(" + ");
}

export function ShoppingTab({
  recipes,
  recipesFailed,
  onRetryRecipes,
  onGoToRecipes,
  plan,
  onChange,
}: {
  recipes: Recipe[] | null;
  recipesFailed: boolean;
  onRetryRecipes: () => void;
  onGoToRecipes: () => void;
  plan: PlanEntry[];
  onChange: (plan: PlanEntry[]) => void;
}) {
  const [done, setDone] = React.useState<Set<string>>(new Set());
  // null = según lo que haya: tus recetas si elegiste alguna; si no, el recetario.
  const [chosen, setChosen] = React.useState<"mine" | "book" | null>(null);
  const view = chosen ?? (plan.length > 0 ? "mine" : "book");

  const planned = React.useMemo(
    () =>
      plan.flatMap((p) => {
        const recipe = recipes?.find((r) => r.id === p.id);
        return recipe ? [{ recipe, servings: p.servings }] : [];
      }),
    [plan, recipes]
  );

  const lines = React.useMemo(() => {
    const map = new Map<string, Line>();
    for (const { recipe, servings } of planned) {
      for (const item of recipe.items) {
        const key = item.foodName.trim().toLowerCase();
        const line =
          map.get(key) ?? { key, name: item.foodName, amounts: new Map(), cost: 0, recipes: new Set() };
        const hasQty = item.quantity != null && item.unit;
        const unit = hasQty ? item.unit! : "g";
        const amount = (hasQty ? item.quantity! : item.amountG) * servings;
        line.amounts.set(unit, (line.amounts.get(unit) ?? 0) + amount);
        line.cost += (item.costCop ?? 0) * servings;
        line.recipes.add(recipe.name);
        map.set(key, line);
      }
    }
    return [...map.values()].sort((a, b) => a.name.localeCompare(b.name, "es"));
  }, [planned]);

  const total = lines.reduce((t, l) => t + l.cost, 0);
  const bought = lines.filter((l) => done.has(l.key)).length;
  // Lo que falta arriba; lo ya comprado baja al final.
  const sorted = [...lines].sort((a, b) => Number(done.has(a.key)) - Number(done.has(b.key)));

  function setServings(id: number, servings: number) {
    onChange(plan.map((p) => (p.id === id ? { ...p, servings: Math.max(1, Math.min(30, servings)) } : p)));
  }

  const mine = recipesFailed ? (
    <ErrorState title="No se pudieron cargar las recetas" onRetry={onRetryRecipes} />
  ) : recipes === null ? (
    <Skeleton className="h-40 w-full" />
  ) : planned.length === 0 ? (
    <EmptyState
      icon={ShoppingBasket}
      title="Arma tu propia compra"
      description='Abre una receta y pulsa "Añadir a compras"; aquí se suman sus ingredientes.'
      action={
        <Button variant="outline" size="sm" onClick={onGoToRecipes}>
          Elegir recetas
        </Button>
      }
    />
  ) : (
    <div className="grid grid-cols-1 items-start gap-3 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
      <Card className="p-4">
        <SectionHeader
          title={`${bought} de ${lines.length} comprados`}
          description={
            total > 0 ? `≈ ${formatCop(total)} de lo que consumes (los paquetes completos cuestan más)` : undefined
          }
        />
        <Progress className="mt-2" value={lines.length ? (bought / lines.length) * 100 : 0} aria-label="Avance de la compra" />
        <ul className="mt-2 divide-y divide-border">
          {sorted.map((line) => {
            const checked = done.has(line.key);
            return (
              <li key={line.key}>
                <label className="flex min-h-11 cursor-pointer items-center gap-3 py-2">
                  <Checkbox
                    checked={checked}
                    aria-label={`Comprado: ${line.name}`}
                    onCheckedChange={(v) =>
                      setDone((prev) => {
                        const next = new Set(prev);
                        if (v) next.add(line.key);
                        else next.delete(line.key);
                        return next;
                      })
                    }
                  />
                  <span className={"min-w-0 flex-1 " + (checked ? "line-through opacity-50" : "")}>
                    <span className="block break-words text-sm text-text">{line.name}</span>
                    <span className="block truncate text-xs text-text-3">{[...line.recipes].join(" · ")}</span>
                  </span>
                  <span className="max-w-[45%] shrink-0 text-right">
                    <span className="block font-mono text-sm text-text">{amountText(line.amounts)}</span>
                    {line.cost > 0 ? (
                      <span className="block font-mono text-xs text-text-3">{formatCop(line.cost)}</span>
                    ) : null}
                  </span>
                </label>
              </li>
            );
          })}
        </ul>
      </Card>

      <Card className="p-4">
        <SectionHeader title="Porciones por receta" />
        <ul className="mt-2 divide-y divide-border">
          {planned.map(({ recipe, servings }) => (
            <li key={recipe.id} className="py-2">
              <p className="break-words text-sm text-text">{recipe.name}</p>
              <div className="mt-1 flex items-center gap-1">
                <Button
                  variant="secondary"
                  size="icon-sm"
                  aria-label={`Una porción menos de ${recipe.name}`}
                  disabled={servings <= 1}
                  onClick={() => setServings(recipe.id, servings - 1)}
                >
                  <Minus />
                </Button>
                <span className="w-8 text-center font-mono text-sm">{servings}</span>
                <Button
                  variant="secondary"
                  size="icon-sm"
                  aria-label={`Una porción más de ${recipe.name}`}
                  disabled={servings >= 30}
                  onClick={() => setServings(recipe.id, servings + 1)}
                >
                  <Plus />
                </Button>
                <Button
                  variant="ghost"
                  size="sm"
                  className="ml-auto"
                  aria-label={`Quitar ${recipe.name}`}
                  onClick={() => onChange(plan.filter((p) => p.id !== recipe.id))}
                >
                  <X />
                  Quitar
                </Button>
              </div>
            </li>
          ))}
        </ul>
      </Card>
    </div>
  );

  return (
    <div className="space-y-3">
      <div className="max-w-sm">
        <Segmented
          label="Qué lista ver"
          options={[
            { value: "mine", label: "Mis recetas elegidas" },
            { value: "book", label: "Productos y precios" },
          ]}
          value={view}
          onChange={setChosen}
        />
      </div>
      {view === "mine" ? mine : null}
      {/* Se queda montada para no perder las marcas al cambiar de lista. */}
      <div hidden={view !== "book"}>
        <ProductList />
      </div>
    </div>
  );
}
