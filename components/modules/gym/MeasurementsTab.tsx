"use client";

import * as React from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { Plus, Ruler } from "lucide-react";
import {
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  EmptyState,
  Input,
  Label,
  Skeleton,
  toast,
} from "@/components/ui";
import { api, ApiClientError } from "@/lib/api";
import { cn } from "@/lib/utils";
import { axisProps, lineProps, tooltipProps } from "@/components/modules/gym/chart-theme";
import { sanitizeDecimal } from "@/components/modules/gym/numeric";
import {
  MEASUREMENT_FIELDS,
  formatDateShort,
  formatKg,
  todayKey,
  type Measurement,
  type MeasurementKey,
} from "@/components/modules/gym/types";
import { ErrorState } from "@/components/ui/error-state";

/** Los inputs numéricos viajan como texto; se convierten al enviar. */
const measureField = z
  .string()
  .trim()
  .refine((value) => {
    if (value === "") return true;
    const parsed = Number(value.replace(",", "."));
    return Number.isFinite(parsed) && parsed > 0 && parsed <= 300;
  }, "Ingresa un valor entre 0 y 300");

const NONE_FILLED = "Anota al menos una medida";

const schema = z
  .object({
    date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Elige una fecha"),
    chestCm: measureField,
    waistCm: measureField,
    hipsCm: measureField,
    armsCm: measureField,
    thighsCm: measureField,
  })
  .refine(
    (values) =>
      MEASUREMENT_FIELDS.some((field) => values[field.key].trim() !== ""),
    { message: NONE_FILLED, path: ["chestCm"] }
  );

type FormValues = z.infer<typeof schema>;

function emptyForm(): FormValues {
  return {
    date: todayKey(),
    chestCm: "",
    waistCm: "",
    hipsCm: "",
    armsCm: "",
    thighsCm: "",
  };
}

export function MeasurementsTab() {
  const [measurements, setMeasurements] = React.useState<Measurement[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [failed, setFailed] = React.useState(false);
  const [attempt, setAttempt] = React.useState(0);
  const [metric, setMetric] = React.useState<MeasurementKey>("waistCm");
  const [formOpen, setFormOpen] = React.useState(false);

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting, isDirty },
  } = useForm<FormValues>({
    resolver: zodResolver(schema),
    mode: "onTouched",
    defaultValues: emptyForm(),
  });

  React.useEffect(() => {
    let active = true;
    setLoading(true);
    setFailed(false);
    (async () => {
      try {
        const data = await api.get<Measurement[]>("/gym/measurements");
        if (active) setMeasurements(data);
      } catch (error) {
        if (active) {
          setFailed(true);
          toast({
            variant: "destructive",
            title: "No se pudieron cargar las medidas",
            description:
              error instanceof ApiClientError ? error.message : "Intenta de nuevo",
          });
        }
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [attempt]);

  function openForm() {
    // Sin nada escrito, la fecha vuelve a ser hoy; lo ya escrito no se borra.
    if (!isDirty) reset(emptyForm());
    setFormOpen(true);
  }

  const onSubmit = handleSubmit(async (values) => {
    const num = (value: string) =>
      value.trim() === "" ? null : Number(value.replace(",", "."));

    try {
      const saved = await api.post<Measurement>("/gym/measurements", {
        date: values.date,
        chestCm: num(values.chestCm),
        waistCm: num(values.waistCm),
        hipsCm: num(values.hipsCm),
        armsCm: num(values.armsCm),
        thighsCm: num(values.thighsCm),
      });
      setMeasurements((current) =>
        [...current, saved].sort((a, b) => a.date.localeCompare(b.date))
      );
      reset(emptyForm());
      setFormOpen(false);
      toast({ title: "Medidas guardadas" });
    } catch (error) {
      toast({
        variant: "destructive",
        title: "No se pudieron guardar las medidas",
        description:
          error instanceof ApiClientError ? error.message : "Intenta de nuevo",
      });
    }
  });

  /** Registros con valor de una medida, del más antiguo al más reciente. */
  const seriesOf = (key: MeasurementKey) =>
    measurements
      .filter((measurement) => measurement[key] !== null)
      .map((measurement) => ({
        label: formatDateShort(measurement.date),
        valor: measurement[key] as number,
      }));

  const chartData = seriesOf(metric);
  const metricLabel = MEASUREMENT_FIELDS.find((field) => field.key === metric)?.label ?? "";

  return (
    <div className="space-y-4">
      {loading ? (
        <>
          <Skeleton className="h-20 w-full" />
          <Skeleton className="h-64 w-full" />
        </>
      ) : failed && measurements.length === 0 ? (
        <ErrorState title="No se pudieron cargar las medidas" onRetry={() => setAttempt((n) => n + 1)} />
      ) : measurements.length === 0 ? (
        <EmptyState
          icon={Ruler}
          title="Todavía no tienes medidas"
          description="Anota pecho, cintura, cadera, brazos o muslos en cm para ver cómo cambian."
          action={
            <Button onClick={openForm}>
              <Plus />
              Registrar medidas
            </Button>
          }
        />
      ) : (
        <>
          <Button className="w-full sm:w-auto" size="lg" onClick={openForm}>
            <Plus />
            Registrar medidas
          </Button>

          {/* Último valor de cada medida; tocar una la muestra en la gráfica. */}
          <div className="grid grid-cols-3 gap-2 lg:grid-cols-5" role="group" aria-label="Medida">
            {MEASUREMENT_FIELDS.map((field) => {
              const points = seriesOf(field.key);
              const last = points[points.length - 1];
              const previous = points[points.length - 2];
              const delta = last && previous ? last.valor - previous.valor : null;
              return (
                <button
                  key={field.key}
                  type="button"
                  aria-pressed={metric === field.key}
                  onClick={() => setMetric(field.key)}
                  className={cn(
                    "min-w-0 rounded-lg border bg-surface p-2.5 text-left sm:p-3 transition-colors hover:bg-surface-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/60",
                    metric === field.key ? "border-accent" : "border-border"
                  )}
                >
                  <span className="block text-xs text-text-2">{field.label}</span>
                  <span className="mt-1 block font-mono text-lg tabular-nums text-text">
                    {last ? `${formatKg(last.valor)} cm` : "—"}
                  </span>
                  <span className="block text-[11px] text-text-3">
                    {!last
                      ? "Sin registro"
                      : delta === null
                        ? last.label
                        : delta === 0
                          ? `Igual · ${last.label}`
                          : `${delta > 0 ? "+" : "−"}${formatKg(Math.round(Math.abs(delta) * 10) / 10)} · ${last.label}`}
                  </span>
                </button>
              );
            })}
          </div>

          <Card>
            <CardHeader>
              <CardTitle>Evolución: {metricLabel.toLowerCase()}</CardTitle>
            </CardHeader>
            <CardContent>
              {chartData.length === 0 ? (
                <EmptyState
                  icon={Ruler}
                  title={`Sin registros de ${metricLabel.toLowerCase()}`}
                  description="Anótala en tu próximo registro o elige otra medida."
                />
              ) : (
                <div className="h-56 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart
                      data={chartData}
                      margin={{ top: 8, right: 8, bottom: 0, left: 0 }}
                    >
                      <XAxis dataKey="label" {...axisProps} />
                      <YAxis width={60} unit=" cm" domain={["auto", "auto"]} {...axisProps} />
                      <Tooltip {...tooltipProps} />
                      <Line type="monotone" dataKey="valor" name={metricLabel} {...lineProps} />
                    </LineChart>
                  </ResponsiveContainer>
                </div>
              )}
            </CardContent>
          </Card>
        </>
      )}

      <Dialog open={formOpen} onOpenChange={setFormOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Registrar medidas</DialogTitle>
            <DialogDescription>En centímetros. Llena solo las que hayas tomado.</DialogDescription>
          </DialogHeader>
          <form onSubmit={onSubmit} noValidate className="flex min-h-0 flex-1 flex-col">
            <DialogBody className="space-y-4">
              <div className="grid grid-cols-2 gap-3">
                {MEASUREMENT_FIELDS.map((field) => {
                  const message = errors[field.key]?.message;
                  const own = message && message !== NONE_FILLED ? message : null;
                  return (
                    <div key={field.key} className="space-y-1.5">
                      <Label htmlFor={`measure-${field.key}`}>{field.label}</Label>
                      <Input
                        id={`measure-${field.key}`}
                        type="text"
                        inputMode="decimal"
                        autoComplete="off"
                        placeholder="cm"
                        aria-invalid={!!own}
                        className="h-11 font-mono tabular-nums"
                        {...register(field.key, {
                          onChange: (e) => {
                            e.target.value = sanitizeDecimal(e.target.value, 1, 3);
                          },
                        })}
                      />
                      {own ? (
                        <p role="alert" className="text-xs text-danger">{own}</p>
                      ) : null}
                    </div>
                  );
                })}
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="measurement-date">Fecha</Label>
                <Input
                  id="measurement-date"
                  type="date"
                  className="font-mono"
                  {...register("date")}
                />
                {errors.date ? (
                  <p role="alert" className="text-xs text-danger">{errors.date.message}</p>
                ) : null}
              </div>

              {errors.chestCm?.message === NONE_FILLED ? (
                <p role="alert" className="text-xs text-danger">{NONE_FILLED}</p>
              ) : null}
            </DialogBody>
            <DialogFooter>
              <Button type="button" variant="ghost" onClick={() => setFormOpen(false)} disabled={isSubmitting}>
                Cancelar
              </Button>
              <Button type="submit" disabled={isSubmitting}>
                {isSubmitting ? "Guardando..." : "Guardar medidas"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
