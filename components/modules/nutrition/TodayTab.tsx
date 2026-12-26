"use client";

import * as React from "react";
import { Plus, Trash2 } from "lucide-react";
import {
  Badge,
  Button,
  Card,
  Skeleton,
  toast,
} from "@/components/ui";
import { api } from "@/lib/api";
import { formatNumber } from "@/lib/utils";
import { confirmAction } from "@/components/ui/confirm";
import { FoodSearchDialog } from "./FoodSearchDialog";
import { guessMealType } from "./parts";
import {
  MEAL_LABELS,
  MEAL_TYPES,
  STATE_LABELS,
  type DayLog,
  type MealItem,
  type MealType,
} from "./types";

function ItemRow({
  item,
  onDelete,
}: {
  item: MealItem;
  onDelete: () => void;
}) {
  return (
    <li className="flex items-center gap-2 border-t border-border py-2.5">
      <div className="min-w-0 flex-1">
        <p className="line-clamp-2 break-words text-sm text-text">{item.foodName}</p>
        <p className="mt-0.5 flex flex-wrap items-center gap-x-3 text-xs text-text-3">
          <span>
            {formatNumber(item.amountG)} g
            {item.state !== "unknown" ? ` · ${STATE_LABELS[item.state]}` : ""}
          </span>
          <span className="font-mono">
            {`P\u00a0${formatNumber(item.proteinG)} · C\u00a0${formatNumber(item.carbsG)} · G\u00a0${formatNumber(item.fatG)}`}
          </span>
          {item.isEstimated ? <Badge variant="neutral">estimado</Badge> : null}
        </p>
      </div>
      <span className="shrink-0 font-mono text-sm text-text">
        {formatNumber(item.kcal)}
        <span className="text-text-3"> kcal</span>
      </span>
      <Button
        variant="ghost"
        size="icon-sm"
        aria-label={`Eliminar ${item.foodName}`}
        onClick={onDelete}
      >
        <Trash2 />
      </Button>
    </li>
  );
}

export function TodayTab({
  date,
  log,
  loading,
  onChanged,
}: {
  date: string;
  log: DayLog | null;
  loading: boolean;
  onChanged: () => void;
}) {
  const [dialogMeal, setDialogMeal] = React.useState<MealType | null>(null);

  const byType = React.useMemo(() => {
    const map = new Map<MealType, MealItem[]>();
    for (const meal of log?.meals ?? []) map.set(meal.mealType, meal.items);
    return map;
  }, [log]);

  async function deleteItem(item: MealItem) {
    const ok = await confirmAction({
      title: `¿Eliminar «${item.foodName}» de hoy?`,
      description: `${formatNumber(item.amountG)} g · ${formatNumber(item.kcal)} kcal`,
      confirmLabel: "Eliminar alimento",
    });
    if (!ok) return;
    try {
      await api.delete(`/nutrition/log/item/${item.id}`);
      toast({ title: "Alimento eliminado" });
      onChanged();
    } catch (error) {
      toast({
        title: "No se pudo eliminar",
        description: error instanceof Error ? error.message : undefined,
        variant: "destructive",
      });
    }
  }

  if (loading) {
    return (
      <div className="space-y-3">
        <Skeleton className="h-11 w-full" />
        <Skeleton className="h-64 w-full" />
      </div>
    );
  }

  return (
    <div className="space-y-3">
      <Button size="lg" className="w-full sm:w-auto" onClick={() => setDialogMeal(guessMealType())}>
        <Plus />
        Añadir alimento
      </Button>

      {/* Una sola lista con las cuatro comidas: las vacías ocupan una línea. */}
      <Card className="divide-y divide-border">
        {MEAL_TYPES.map((mealType) => {
          const items = byType.get(mealType) ?? [];
          const kcal = items.reduce((sum, i) => sum + i.kcal, 0);

          return (
            <section key={mealType} className="px-4 py-2">
              <div className="flex min-h-10 items-center gap-3">
                <h2 className="min-w-0 flex-1 text-sm font-medium text-text">{MEAL_LABELS[mealType]}</h2>
                {items.length > 0 ? (
                  <span className="font-mono text-sm text-text">{formatNumber(kcal)} kcal</span>
                ) : (
                  <span className="text-xs text-text-3">Sin registros</span>
                )}
                <Button
                  variant="ghost"
                  size="icon-sm"
                  aria-label={`Añadir alimento a ${MEAL_LABELS[mealType]}`}
                  onClick={() => setDialogMeal(mealType)}
                >
                  <Plus />
                </Button>
              </div>

              {items.length > 0 ? (
                <ul>
                  {items.map((item) => (
                    <ItemRow key={item.id} item={item} onDelete={() => void deleteItem(item)} />
                  ))}
                </ul>
              ) : null}
            </section>
          );
        })}
      </Card>

      {dialogMeal ? (
        <FoodSearchDialog
          open
          onOpenChange={(open) => {
            if (!open) setDialogMeal(null);
          }}
          mealType={dialogMeal}
          date={date}
          onAdded={onChanged}
        />
      ) : null}
    </div>
  );
}
