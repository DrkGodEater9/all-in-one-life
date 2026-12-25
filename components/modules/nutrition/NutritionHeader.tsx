"use client";

import { Flame } from "lucide-react";
import { Card, Progress, Skeleton } from "@/components/ui";
import { formatNumber } from "@/lib/utils";
import { MACRO_BAR, type Streak, type Summary } from "./types";

function pct(value: number, goal: number) {
  if (!goal || goal <= 0) return 0;
  return Math.min(100, Math.round((value / goal) * 100));
}

function MacroBar({
  variant,
  value,
  goal,
}: {
  variant: keyof typeof MACRO_BAR;
  value: number;
  goal: number;
}) {
  const meta = MACRO_BAR[variant];
  return (
    <div className="flex min-w-0 flex-col gap-1.5">
      <span className="text-xs text-text-2">{meta.label}</span>
      <Progress
        value={pct(value, goal)}
        indicatorClassName={meta.bar}
        aria-label={`${meta.label}: ${formatNumber(value)} de ${formatNumber(goal)} gramos`}
      />
      <span className="font-mono text-xs text-text">
        {formatNumber(value)}
        <span className="text-text-3">/{formatNumber(goal)} g</span>
      </span>
    </div>
  );
}

export function NutritionHeader({
  summary,
  streak,
  loading,
}: {
  summary: Summary | null;
  streak: Streak | null;
  loading: boolean;
}) {
  if (loading) {
    return (
      <Card className="p-4 sm:p-5">
        <Skeleton className="h-12 w-48" />
        <div className="mt-5 grid grid-cols-3 gap-3">
          <Skeleton className="h-10 w-full" />
          <Skeleton className="h-10 w-full" />
          <Skeleton className="h-10 w-full" />
        </div>
      </Card>
    );
  }
  if (!summary) return null;

  const { totals, goal, remaining } = summary;
  const over = remaining.kcal < 0;

  return (
    <Card className="p-4 sm:p-5">
      {/* Lo que se decide con un vistazo: cuánto queda. */}
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="flex flex-wrap items-baseline gap-x-2">
            <span className={`stat-value text-[2.25rem] sm:text-[2.75rem] ${over ? "text-danger" : ""}`}>
              {formatNumber(Math.abs(remaining.kcal))}
            </span>
            <span className="text-sm text-text-2">{over ? "kcal por encima de la meta" : "kcal te quedan"}</span>
          </p>
          <p className="mt-1 text-xs text-text-3">
            {formatNumber(totals.kcal)} de {formatNumber(goal.kcal)} kcal
          </p>
        </div>

        {streak && streak.streak > 0 ? (
          <p className="flex shrink-0 items-center gap-1 text-xs text-text-2">
            <Flame className="h-4 w-4 text-yellow" strokeWidth={1.75} aria-hidden />
            <span className="font-mono text-text">{streak.streak}</span>
            {streak.streak === 1 ? "día seguido" : "días seguidos"}
          </p>
        ) : null}
      </div>

      <Progress
        className="mt-3"
        value={pct(totals.kcal, goal.kcal)}
        indicatorClassName={over ? "bg-danger" : "bg-accent"}
        aria-label="Calorías consumidas"
      />

      <div className="mt-4 grid grid-cols-3 gap-3 sm:gap-4">
        <MacroBar variant="protein" value={totals.proteinG} goal={goal.proteinG} />
        <MacroBar variant="carbs" value={totals.carbsG} goal={goal.carbsG} />
        <MacroBar variant="fat" value={totals.fatG} goal={goal.fatG} />
      </div>
    </Card>
  );
}
