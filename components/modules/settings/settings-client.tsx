"use client";

import * as React from "react";
import { useForm, type Path, type UseFormReturn } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Loader2 } from "lucide-react";
import { api, ApiClientError } from "@/lib/api";
import {
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  CardDescription,
  Input,
  Label,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Skeleton,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
  toast,
} from "@/components/ui";
import { ErrorState } from "@/components/ui/error-state";
import { useUrlTab } from "@/lib/use-url-tab";
import type { Goal } from "@/components/modules/nutrition/types";
import { DEFAULT_WATER_GOAL_ML, usePreferences } from "./use-preferences";
import { ModulesSection } from "./ModulesSection";
import { PaletteSection } from "./PaletteSection";
import { McpSection } from "./McpSection";
import { TelegramSection } from "./TelegramSection";
import { AgentSection } from "./AgentSection";

/** Registro RHF que deja pasar solo dígitos (filtra en onChange). */
function digitsOnly<T extends Record<string, unknown>>(form: UseFormReturn<T>, name: Path<T>) {
  const reg = form.register(name);
  return {
    ...reg,
    onChange: (e: React.ChangeEvent<HTMLInputElement>) => {
      e.target.value = e.target.value.replace(/\D/g, "");
      return reg.onChange(e);
    },
  };
}

// ─────────────────────────────────────────
// Metas nutricionales — GET/PUT /api/nutrition/goals (ya existe)
// ─────────────────────────────────────────

const goalsSchema = z.object({
  kcal: z.coerce.number({ invalid_type_error: "Ingresa solo números" }).int("Debe ser entero").min(500, "Mínimo 500").max(10000, "Máximo 10000"),
  proteinG: z.coerce.number({ invalid_type_error: "Ingresa solo números" }).int("Debe ser entero").min(0, "Mínimo 0").max(1000, "Máximo 1000"),
  carbsG: z.coerce.number({ invalid_type_error: "Ingresa solo números" }).int("Debe ser entero").min(0, "Mínimo 0").max(2000, "Máximo 2000"),
  fatG: z.coerce.number({ invalid_type_error: "Ingresa solo números" }).int("Debe ser entero").min(0, "Mínimo 0").max(500, "Máximo 500"),
});
type GoalsValues = z.infer<typeof goalsSchema>;

const GOAL_FIELDS = [
  { name: "kcal", label: "Calorías (kcal)", maxLength: 5 },
  { name: "proteinG", label: "Proteína (g)", maxLength: 4 },
  { name: "carbsG", label: "Carbohidratos (g)", maxLength: 4 },
  { name: "fatG", label: "Grasa (g)", maxLength: 3 },
] as const;

/** Acción principal de un formulario: a todo el ancho en celular y avisa si hay cambios pendientes. */
function SaveRow({ label, dirty, saving = false }: { label: string; dirty: boolean; saving?: boolean }) {
  return (
    <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:gap-3">
      <Button type="submit" className="w-full sm:w-auto" disabled={saving || !dirty}>
        {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
        {saving ? "Guardando…" : label}
      </Button>
      {dirty && !saving ? <p className="text-xs text-warning">Tienes cambios sin guardar.</p> : null}
    </div>
  );
}

function NutritionGoalsSection() {
  const [loading, setLoading] = React.useState(true);
  const [saving, setSaving] = React.useState(false);
  const [failed, setFailed] = React.useState(false);
  const [attempt, setAttempt] = React.useState(0);

  const form = useForm<GoalsValues>({
    mode: "onTouched",
    resolver: zodResolver(goalsSchema),
    defaultValues: { kcal: 2000, proteinG: 150, carbsG: 200, fatG: 60 },
  });

  React.useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setFailed(false);
    api
      .get<Goal>("/nutrition/goals")
      .then((goal) => {
        if (cancelled) return;
        form.reset({
          kcal: goal.kcal,
          proteinG: goal.proteinG,
          carbsG: goal.carbsG,
          fatG: goal.fatG,
        });
      })
      .catch(() => {
        // Sin las metas reales no se muestra el formulario: guardarlo las pisaría.
        if (!cancelled) setFailed(true);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [attempt]);

  async function onSubmit(values: GoalsValues) {
    setSaving(true);
    try {
      const goal = await api.put<Goal>("/nutrition/goals", values);
      form.reset({
        kcal: goal.kcal,
        proteinG: goal.proteinG,
        carbsG: goal.carbsG,
        fatG: goal.fatG,
      });
      toast({ title: "Metas guardadas" });
    } catch (error) {
      toast({
        variant: "destructive",
        title: "No se pudieron guardar las metas",
        description: error instanceof ApiClientError ? error.message : undefined,
      });
    } finally {
      setSaving(false);
    }
  }

  const { errors, isDirty } = form.formState;

  return (
    <Card>
      <CardHeader>
        <CardTitle role="heading" aria-level={2}>Metas diarias de nutrición</CardTitle>
        <CardDescription>Se usan en el resumen de Nutrición y en la card de calorías del Home.</CardDescription>
      </CardHeader>
      <CardContent>
        {failed ? (
          <ErrorState compact title="No se pudieron cargar tus metas" onRetry={() => setAttempt((n) => n + 1)} />
        ) : loading ? (
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {GOAL_FIELDS.map((f) => (
              <Skeleton key={f.name} className="h-16 w-full" />
            ))}
          </div>
        ) : (
          <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              {GOAL_FIELDS.map(({ name, label, maxLength }) => (
                <div key={name} className="space-y-1.5">
                  <Label htmlFor={name}>{label}</Label>
                  <Input
                    id={name}
                    type="text"
                    inputMode="numeric"
                    pattern="[0-9]*"
                    autoComplete="off"
                    maxLength={maxLength}
                    className="font-mono"
                    aria-invalid={errors[name] ? true : undefined}
                    aria-describedby={errors[name] ? `${name}-error` : undefined}
                    {...digitsOnly(form, name)}
                  />
                  {errors[name] ? (
                    <p id={`${name}-error`} role="alert" className="text-xs text-danger">
                      {errors[name]?.message}
                    </p>
                  ) : null}
                </div>
              ))}
            </div>
            <SaveRow label="Guardar metas" dirty={isDirty} saving={saving} />
          </form>
        )}
      </CardContent>
    </Card>
  );
}

// ─────────────────────────────────────────
// Zona horaria + objetivo de agua — localStorage (ver use-preferences.ts)
// ─────────────────────────────────────────

/** Lista de husos horarios soportados por el motor JS del navegador. */
function useTimezoneOptions() {
  return React.useMemo(() => {
    try {
      const supported = (
        Intl as unknown as { supportedValuesOf?: (key: string) => string[] }
      ).supportedValuesOf?.("timeZone");
      if (supported && supported.length > 0) return supported;
    } catch {
      // Intl.supportedValuesOf no disponible en este motor: usar el fallback.
    }
    return [
      "America/Bogota",
      "America/Mexico_City",
      "America/Lima",
      "America/Santiago",
      "America/Buenos_Aires",
      "America/New_York",
      "America/Los_Angeles",
      "Europe/Madrid",
      "UTC",
    ];
  }, []);
}

const preferencesSchema = z.object({
  timezone: z.string().min(1, "Selecciona una zona horaria"),
  waterGoalMl: z.coerce.number({ invalid_type_error: "Ingresa solo números" }).int("Debe ser entero").min(250, "Mínimo 250 ml").max(10000, "Máximo 10000 ml"),
});
type PreferencesValues = z.infer<typeof preferencesSchema>;

function PreferencesSection() {
  const { preferences, hydrated, update } = usePreferences();
  const timezones = useTimezoneOptions();

  const form = useForm<PreferencesValues>({
    mode: "onTouched",
    resolver: zodResolver(preferencesSchema),
    defaultValues: { timezone: preferences.timezone, waterGoalMl: preferences.waterGoalMl },
  });

  React.useEffect(() => {
    if (hydrated) {
      form.reset({ timezone: preferences.timezone, waterGoalMl: preferences.waterGoalMl });
    }
    // Solo al hidratar desde localStorage; los cambios del propio formulario
    // no deben forzar un reset.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hydrated]);

  function onSubmit(values: PreferencesValues) {
    update(values);
    form.reset(values);
    toast({ title: "Agua y zona horaria guardadas" });
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle role="heading" aria-level={2}>Agua y zona horaria</CardTitle>
        <CardDescription>
          Se guardan solo en este navegador. Por ahora el resto de la app todavía no usa estos dos valores:
          el registro de agua sigue con {DEFAULT_WATER_GOAL_ML} ml.
        </CardDescription>
      </CardHeader>
      <CardContent>
        {!hydrated ? (
          <div className="grid gap-4 sm:grid-cols-2">
            <Skeleton className="h-16 w-full" />
            <Skeleton className="h-16 w-full" />
          </div>
        ) : (
          <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="waterGoalMl">Objetivo de agua diario (ml)</Label>
                <Input
                  id="waterGoalMl"
                  type="text"
                  inputMode="numeric"
                  pattern="[0-9]*"
                  autoComplete="off"
                  maxLength={5}
                  className="font-mono"
                  aria-invalid={form.formState.errors.waterGoalMl ? true : undefined}
                  {...digitsOnly(form, "waterGoalMl")}
                />
                {form.formState.errors.waterGoalMl ? (
                  <p role="alert" className="text-xs text-danger">
                    {form.formState.errors.waterGoalMl.message}
                  </p>
                ) : (
                  <p className="text-xs text-text-3">Por defecto {DEFAULT_WATER_GOAL_ML} ml.</p>
                )}
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="timezone">Zona horaria</Label>
                <Select
                  value={form.watch("timezone")}
                  onValueChange={(value) => form.setValue("timezone", value, { shouldDirty: true })}
                >
                  <SelectTrigger id="timezone">
                    <SelectValue placeholder="Selecciona una zona horaria" />
                  </SelectTrigger>
                  <SelectContent>
                    {(timezones.includes(preferences.timezone)
                      ? timezones
                      : [preferences.timezone, ...timezones]
                    ).map((tz) => (
                      <SelectItem key={tz} value={tz}>
                        {tz.replace(/_/g, " ")}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>
            <SaveRow label="Guardar agua y zona horaria" dirty={form.formState.isDirty} />
          </form>
        )}
      </CardContent>
    </Card>
  );
}

// ─────────────────────────────────────────
// Pantalla: una pestaña por tarea
// ─────────────────────────────────────────

const TABS = ["modulos", "apariencia", "metas", "conexiones"] as const;
const TAB_LABEL: Record<(typeof TABS)[number], string> = {
  modulos: "Módulos",
  apariencia: "Apariencia",
  metas: "Metas",
  conexiones: "Conexiones",
};

/**
 * Los paneles quedan montados (`forceMount`) para que cambiar de pestaña no
 * borre lo escrito, el token recién creado ni la espera del enlace de Telegram.
 */
function Panel({ value, children }: { value: (typeof TABS)[number]; children: React.ReactNode }) {
  return (
    <TabsContent value={value} forceMount className="space-y-4 data-[state=inactive]:hidden">
      {children}
    </TabsContent>
  );
}

export function SettingsClient() {
  const [tab, setTab] = useUrlTab(TABS, "modulos");

  return (
    <Tabs value={tab} onValueChange={setTab} className="max-w-3xl pb-24 md:pb-8">
      <TabsList className="flex w-full sm:inline-flex sm:w-auto [@media(pointer:coarse)]:h-11">
        {TABS.map((t) => (
          <TabsTrigger
            key={t}
            value={t}
            className="flex-1 px-2 sm:flex-none sm:px-4 [@media(pointer:coarse)]:min-h-9"
          >
            {TAB_LABEL[t]}
          </TabsTrigger>
        ))}
      </TabsList>

      <Panel value="modulos">
        <ModulesSection />
      </Panel>
      <Panel value="apariencia">
        <PaletteSection />
      </Panel>
      <Panel value="metas">
        <NutritionGoalsSection />
        <PreferencesSection />
      </Panel>
      <Panel value="conexiones">
        <AgentSection />
        <TelegramSection />
        <McpSection />
      </Panel>
    </Tabs>
  );
}
