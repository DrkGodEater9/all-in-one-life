"use client";

import * as React from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Loader2, Scale } from "lucide-react";
import {
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  Button,
  Card,
  EmptyState,
  Input,
  Label,
  Skeleton,
  Stat,
  toast,
} from "@/components/ui";
import { api } from "@/lib/api";
import { formatNumber } from "@/lib/utils";
import { sanitizeDecimal } from "./numeric";
import type { WeightLog } from "./types";

const schema = z.object({
  weightKg: z
    .number({ required_error: "Escribe tu peso", invalid_type_error: "Escribe tu peso" })
    .finite("Escribe tu peso")
    .positive("Debe ser mayor que 0")
    .max(500, "Valor fuera de rango (máx. 500 kg)"),
});
type Values = z.infer<typeof schema>;

/** 'YYYY-MM-DD' -> 'DD MMM' para el eje de la gráfica. */
function shortLabel(dateKey: string) {
  const [, m, d] = dateKey.split("-");
  const months = [
    "ene", "feb", "mar", "abr", "may", "jun",
    "jul", "ago", "sep", "oct", "nov", "dic",
  ];
  return `${Number(d)} ${months[Number(m) - 1] ?? ""}`;
}

export function WeightTab({
  date,
  logs,
  loading,
  onChanged,
}: {
  date: string;
  logs: WeightLog[];
  loading: boolean;
  onChanged: () => void;
}) {
  const today = logs.find((l) => l.date === date) ?? null;
  const latest = logs.length > 0 ? logs[logs.length - 1] : null;
  const first = logs.length > 0 ? logs[0] : null;
  const delta = latest && first ? latest.weightKg - first.weightKg : 0;
  const previous = logs.length > 1 ? logs[logs.length - 2] : null;
  const lastChange = latest && previous ? latest.weightKg - previous.weightKg : null;

  const form = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: { weightKg: today?.weightKg ?? latest?.weightKg },
  });
  const [saving, setSaving] = React.useState(false);

  const resetTo = today?.weightKg ?? latest?.weightKg;
  React.useEffect(() => {
    if (resetTo !== undefined && !form.formState.isDirty) {
      form.reset({ weightKg: resetTo });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [resetTo]);

  const chartData = React.useMemo(
    () =>
      logs.map((l) => ({
        date: l.date,
        label: shortLabel(l.date),
        weightKg: l.weightKg,
      })),
    [logs]
  );

  async function onSubmit(values: Values) {
    setSaving(true);
    try {
      await api.post("/nutrition/weight", { weightKg: values.weightKg, date });
      toast({
        title: today ? "Peso actualizado" : "Peso registrado",
        description: `${formatNumber(values.weightKg, 1)} kg`,
      });
      form.reset({ weightKg: values.weightKg });
      onChanged();
    } catch (error) {
      toast({
        title: "No se pudo guardar el peso",
        description: error instanceof Error ? error.message : undefined,
        variant: "destructive",
      });
    } finally {
      setSaving(false);
    }
  }

  if (loading) {
    return (
      <div className="space-y-3">
        <Skeleton className="h-28 w-full" />
        <Skeleton className="h-64 w-full" />
      </div>
    );
  }

  const signed = (n: number) => `${n > 0 ? "+" : ""}${formatNumber(n, 1)} kg`;

  return (
    <div className="space-y-3">
      <Card className="p-4">
        <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-1.5">
          <Label htmlFor="weightKg">Peso de hoy (kg)</Label>
          <div className="flex gap-2">
            <Input
              id="weightKg"
              type="text"
              inputMode="decimal"
              autoComplete="off"
              placeholder="Ej. 72.5"
              aria-invalid={form.formState.errors.weightKg ? true : undefined}
              onFocus={(e) => e.target.select()}
              className="min-w-0 max-w-[12rem] flex-1 font-mono"
              {...form.register("weightKg", {
                setValueAs: (v) =>
                  typeof v === "string" ? (v.trim() === "" ? NaN : Number(v.replace(",", "."))) : v,
                onChange: (e) => {
                  e.target.value = sanitizeDecimal(e.target.value, 1, 3);
                },
              })}
            />
            <Button type="submit" disabled={saving}>
              {saving ? <Loader2 className="animate-spin" /> : null}
              {today ? "Actualizar peso" : "Registrar peso"}
            </Button>
          </div>
          {form.formState.errors.weightKg ? (
            <p role="alert" className="text-xs text-danger">
              {form.formState.errors.weightKg.message}
            </p>
          ) : (
            <p className="text-xs text-text-3">
              {today ? "Ya registraste hoy; puedes corregirlo." : "Mejor por la mañana y en ayunas."}
            </p>
          )}
        </form>
      </Card>

      {latest && first ? (
        <Card className="p-4">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <Stat
              label={today ? "Hoy" : `Último, ${shortLabel(latest.date)}`}
              value={
                <span className="font-mono">
                  {formatNumber(latest.weightKg, 1)}
                  <span className="text-text-3"> kg</span>
                </span>
              }
              sub={lastChange !== null ? `${signed(lastChange)} desde el registro anterior` : undefined}
            />
            {logs.length > 1 ? (
              <p className="text-sm text-text-2">
                <span
                  className={"font-mono " + (delta > 0 ? "text-yellow" : delta < 0 ? "text-green" : "text-text")}
                >
                  {signed(delta)}
                </span>{" "}
                desde el {shortLabel(first.date)}
              </p>
            ) : null}
          </div>

          {logs.length > 1 ? (
            <div className="mt-4 h-52 w-full sm:h-64">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart
                  data={chartData}
                  margin={{ top: 8, right: 8, bottom: 0, left: -16 }}
                >
                  <XAxis
                    dataKey="label"
                    tick={{ fill: "var(--color-text-3)", fontSize: 11 }}
                    tickLine={false}
                    axisLine={{ stroke: "var(--color-border)" }}
                    minTickGap={24}
                  />
                  <YAxis
                    tick={{ fill: "var(--color-text-3)", fontSize: 11 }}
                    tickLine={false}
                    axisLine={false}
                    domain={["dataMin - 1", "dataMax + 1"]}
                    width={44}
                  />
                  <Tooltip
                    contentStyle={{
                      background: "var(--color-surface)",
                      border: "1px solid var(--color-border)",
                      borderRadius: 8,
                      fontSize: 12,
                    }}
                    labelStyle={{ color: "var(--color-text-2)" }}
                    itemStyle={{ color: "var(--color-text)" }}
                  />
                  <Line
                    type="monotone"
                    dataKey="weightKg"
                    name="Peso"
                    unit=" kg"
                    stroke="var(--color-accent)"
                    strokeWidth={2}
                    dot={{ r: 2, fill: "var(--color-accent)" }}
                    activeDot={{ r: 4 }}
                    isAnimationActive={false}
                  />
                </LineChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <p className="mt-4 text-xs text-text-3">Con un segundo registro verás aquí la gráfica.</p>
          )}

          {/* Las cifras exactas sin depender de tocar la gráfica. */}
          <details className="mt-3 border-t border-border pt-2">
            <summary className="cursor-pointer select-none py-1 text-sm text-text-2">
              Ver registros ({logs.length})
            </summary>
            <ul className="mt-1 divide-y divide-border">
              {[...logs].reverse().map((l) => (
                <li key={l.id} className="flex justify-between gap-2 py-1.5 text-sm">
                  <span className="text-text-2">
                    {shortLabel(l.date)} {l.date.slice(0, 4)}
                  </span>
                  <span className="font-mono text-text">{formatNumber(l.weightKg, 1)} kg</span>
                </li>
              ))}
            </ul>
          </details>
        </Card>
      ) : (
        <Card>
          <EmptyState
            icon={Scale}
            title="Todavía no hay pesos registrados"
            description="Registra el primero arriba para empezar tu historial."
          />
        </Card>
      )}
    </div>
  );
}
