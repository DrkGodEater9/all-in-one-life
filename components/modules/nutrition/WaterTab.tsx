"use client";

import * as React from "react";
import { Droplet, Loader2 } from "lucide-react";
import { Button, Card, SectionHeader, Skeleton, toast } from "@/components/ui";
import { api } from "@/lib/api";
import { formatNumber } from "@/lib/utils";
import type { WaterDay } from "./types";

const QUICK_ADDS = [
  { label: "+250 ml", hint: "Vaso", amountMl: 250 },
  { label: "+500 ml", hint: "Botella", amountMl: 500 },
  { label: "+1 L", hint: "Termo", amountMl: 1000 },
];

const SIZE = 160;
const STROKE = 12;
const RADIUS = (SIZE - STROKE) / 2;
const CIRCUMFERENCE = 2 * Math.PI * RADIUS;

function WaterRing({ totalMl, goalMl }: { totalMl: number; goalMl: number }) {
  const ratio = goalMl > 0 ? Math.min(1, totalMl / goalMl) : 0;
  const pct = Math.round(ratio * 100);

  return (
    <div
      className="relative"
      style={{ width: SIZE, height: SIZE }}
      role="img"
      aria-label={`${totalMl} de ${goalMl} mililitros, ${pct}%`}
    >
      <svg width={SIZE} height={SIZE} className="-rotate-90">
        <circle
          cx={SIZE / 2}
          cy={SIZE / 2}
          r={RADIUS}
          fill="none"
          stroke="var(--color-surface-2)"
          strokeWidth={STROKE}
        />
        <circle
          cx={SIZE / 2}
          cy={SIZE / 2}
          r={RADIUS}
          fill="none"
          stroke="var(--color-accent)"
          strokeWidth={STROKE}
          strokeLinecap="round"
          strokeDasharray={CIRCUMFERENCE}
          strokeDashoffset={CIRCUMFERENCE * (1 - ratio)}
          style={{ transition: "stroke-dashoffset 150ms ease-out" }}
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <span className="font-mono text-2xl text-text">
          {formatNumber(totalMl)}
        </span>
        <span className="font-mono text-xs text-text-3">
          / {formatNumber(goalMl)} ml
        </span>
        <span className="mt-1 text-[11px] text-text-2">
          {pct}%
        </span>
      </div>
    </div>
  );
}

export function WaterTab({
  date,
  water,
  loading,
  onChanged,
}: {
  date: string;
  water: WaterDay | null;
  loading: boolean;
  onChanged: () => void;
}) {
  const [saving, setSaving] = React.useState<number | null>(null);

  async function add(amountMl: number) {
    setSaving(amountMl);
    try {
      await api.post("/nutrition/water", { amountMl, date });
      toast({ title: `+${formatNumber(amountMl)} ml registrados` });
      onChanged();
    } catch (error) {
      toast({
        title: "No se pudo registrar el agua",
        description: error instanceof Error ? error.message : undefined,
        variant: "destructive",
      });
    } finally {
      setSaving(null);
    }
  }

  if (loading || !water) {
    return <Skeleton className="h-80 w-full" />;
  }

  const missing = water.goalMl - water.totalMl;
  const logs = [...water.logs].reverse();

  return (
    <div className="grid grid-cols-1 items-start gap-3 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
      <Card className="p-4 sm:p-5">
        <div className="flex flex-col items-center gap-5 sm:flex-row sm:flex-wrap sm:justify-center sm:gap-8">
          <WaterRing totalMl={water.totalMl} goalMl={water.goalMl} />

          <div className="w-full min-w-0 flex-1 space-y-3 text-center sm:min-w-[18rem] sm:text-left">
            <h2 className="text-lg font-semibold text-text">
              {missing <= 0 ? "Objetivo cumplido" : `Te faltan ${formatNumber(missing)} ml`}
            </h2>
            <div className="grid grid-cols-3 gap-2">
              {QUICK_ADDS.map((q) => (
                <Button
                  key={q.amountMl}
                  variant={q.amountMl === 250 ? "default" : "secondary"}
                  className="h-16 flex-col gap-0.5 px-1 [@media(pointer:coarse)]:h-16"
                  aria-label={`Registrar ${q.label}`}
                  onClick={() => void add(q.amountMl)}
                  disabled={saving !== null}
                >
                  <span className="flex items-center gap-1">
                    {saving === q.amountMl ? <Loader2 className="animate-spin" /> : <Droplet className="max-[359px]:hidden" />}
                    {q.label}
                  </span>
                  <span className="text-[11px] font-normal opacity-80">{q.hint}</span>
                </Button>
              ))}
            </div>
          </div>
        </div>
      </Card>

      <Card className="p-4">
        <SectionHeader
          title="Tomas de hoy"
          description={
            logs.length > 0 ? `${logs.length} ${logs.length === 1 ? "toma" : "tomas"}` : "Aún no has registrado agua hoy."
          }
        />
        {logs.length > 0 ? (
          <ul className="mt-2 divide-y divide-border">
            {logs.map((l) => (
              <li key={l.id} className="flex justify-between gap-2 py-2 text-sm">
                <span className="text-text-2">
                  {new Date(l.createdAt).toLocaleTimeString("es-CO", { hour: "numeric", minute: "2-digit" })}
                </span>
                <span className="font-mono text-text">{formatNumber(l.amountMl)} ml</span>
              </li>
            ))}
          </ul>
        ) : null}
      </Card>
    </div>
  );
}
