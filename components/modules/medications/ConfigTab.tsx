"use client";

import * as React from "react";
import {
  AlertTriangle,
  Copy,
  Download,
  Pause,
  Pencil,
  Pill,
  Play,
  Plus,
  Repeat,
  RotateCcw,
  Square,
  Trash2,
  Upload,
} from "lucide-react";
import { api } from "@/lib/api";
import { Badge, Button, EmptyState, Skeleton, Switch, toast } from "@/components/ui";
import {
  COLOR_HEX,
  DEFAULT_MOMENTS,
  FORM_LABEL,
  START_ERROR_LABEL,
  courseState,
  endDate,
  nextDueDate,
  phaseSummary,
  resolveStarts,
  withResolvedStart,
  type CourseState,
} from "./schedule";
import { estimateSupply } from "./alerts";
import { MedicationDialog } from "./MedicationDialog";
import { PrescriptionsPanel } from "./PrescriptionsPanel";
import { SettingsPanel } from "./SettingsPanel";
import { errorText, todayKey, type MedSettings, type Medication, type Prescription } from "./types";
import { timeInZone } from "@/lib/tz";
import { confirmAction } from "@/components/ui/confirm";
import { ErrorState } from "@/components/ui/error-state";

const STATE_LABEL: Record<CourseState, string> = {
  notStarted: "Sin iniciar",
  pending: "Aún no empieza",
  running: "En curso",
  finished: "Terminado",
  paused: "Pausado",
};
const STATE_TONE = {
  notStarted: "neutral",
  pending: "neutral",
  running: "success",
  finished: "neutral",
  paused: "warning",
} as const;

const DEFAULT_SETTINGS: MedSettings = { moments: DEFAULT_MOMENTS, snoozeMinutes: 10, remindersOn: false };

export function ConfigTab({ onChanged }: { onChanged?: () => void }) {
  const [meds, setMeds] = React.useState<Medication[]>([]);
  const [prescriptions, setPrescriptions] = React.useState<Prescription[]>([]);
  const [settings, setSettings] = React.useState<MedSettings>(DEFAULT_SETTINGS);
  const [loading, setLoading] = React.useState(true);
  const [failed, setFailed] = React.useState(false);
  const [dialogOpen, setDialogOpen] = React.useState(false);
  const [editing, setEditing] = React.useState<Medication | null>(null);
  const [asCopy, setAsCopy] = React.useState(false);
  const fileRef = React.useRef<HTMLInputElement>(null);
  const today = todayKey();

  const load = React.useCallback(() => {
    setFailed(false);
    Promise.all([
      api.get<Medication[]>("/medications"),
      api.get<Prescription[]>("/medications/prescriptions"),
      api.get<MedSettings>("/medications/settings"),
    ])
      .then(([m, p, s]) => {
        setMeds(m);
        setPrescriptions(p);
        setSettings(s);
      })
      .catch((e: unknown) => {
        setFailed(true);
        toast({ variant: "destructive", title: "No se pudieron cargar", description: errorText(e) });
      })
      .finally(() => setLoading(false));
  }, []);

  React.useEffect(load, [load]);

  const changed = () => {
    load();
    onChanged?.();
  };

  const starts = React.useMemo(() => resolveStarts(meds), [meds]);

  async function patch(m: Medication, body: Record<string, unknown>, okTitle?: string) {
    try {
      await api.patch(`/medications/${m.id}`, body);
      if (okTitle) toast({ title: okTitle });
      changed();
    } catch (e) {
      toast({ variant: "destructive", title: "No se pudo cambiar", description: errorText(e) });
    }
  }

  /** "Iniciar ahora": día 1 = hoy (Bogotá), desde la hora actual. Quita la dependencia. */
  const startNow = (m: Medication) =>
    patch(
      m,
      { startDate: todayKey(), startTime: timeInZone(), startAfter: null },
      `${m.name}: iniciado hoy`
    );

  const stop = async (m: Medication) => {
    if (!(await confirmAction({ title: `¿Detener «${m.name}»?`, description: 'Vuelve a "Sin iniciar"; el historial se conserva.', confirmLabel: "Detener", tone: "default" }))) return;
    return patch(m, { startDate: null, startTime: null }, `${m.name}: detenido`);
  };

  const restart = async (m: Medication) => {
    if (!(await confirmAction({ title: `¿Reiniciar «${m.name}» desde hoy?`, description: "El día 1 pasa a ser hoy.", confirmLabel: "Reiniciar", tone: "default" }))) return;
    return patch(m, { startDate: todayKey(), startTime: timeInZone(), startAfter: null }, `${m.name}: reiniciado`);
  };

  async function toggleActive(m: Medication, active: boolean) {
    const snapshot = meds;
    setMeds((prev) => prev.map((x) => (x.id === m.id ? { ...x, active } : x)));
    try {
      await api.patch(`/medications/${m.id}`, { active });
      onChanged?.();
    } catch (e) {
      setMeds(snapshot);
      toast({ variant: "destructive", title: "No se pudo cambiar", description: errorText(e) });
    }
  }

  async function remove(m: Medication) {
    if (!(await confirmAction({ title: `¿Eliminar «${m.name}»?`, description: "Se borra también todo su historial de tomas.", confirmLabel: "Eliminar medicamento" }))) return;
    try {
      await api.delete(`/medications/${m.id}`);
      toast({ title: "Medicamento eliminado" });
      changed();
    } catch (e) {
      toast({ variant: "destructive", title: "No se pudo eliminar", description: errorText(e) });
    }
  }

  async function exportJson() {
    try {
      const data = await api.get<unknown>("/medications/export");
      const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = `medicamentos-${today}.json`;
      a.click();
      URL.revokeObjectURL(a.href);
    } catch (e) {
      toast({ variant: "destructive", title: "No se pudo exportar", description: errorText(e) });
    }
  }

  async function importJson(file: File) {
    try {
      const data = JSON.parse(await file.text()) as unknown;
      const r = await api.post<{ medications: number; prescriptions: number }>("/medications/import?reset=1", data);
      toast({
        title: "Importado",
        description: `${r.medications} medicamentos y ${r.prescriptions} fórmulas (quedan sin iniciar).`,
      });
      changed();
    } catch (e) {
      toast({
        variant: "destructive",
        title: "No se pudo importar",
        description: e instanceof SyntaxError ? "El archivo no es un JSON válido." : errorText(e),
      });
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-end gap-2">
        <Button variant="ghost" size="sm" onClick={() => void exportJson()}>
          <Download className="h-4 w-4" />
          Exportar
        </Button>
        <Button variant="ghost" size="sm" onClick={() => fileRef.current?.click()}>
          <Upload className="h-4 w-4" />
          Importar
        </Button>
        <input
          ref={fileRef}
          type="file"
          accept="application/json,.json"
          className="hidden"
          onChange={(e) => {
            const f = e.target.files?.[0];
            e.target.value = "";
            if (f) void importJson(f);
          }}
        />
        <Button
          size="sm"
          onClick={() => {
            setEditing(null);
            setAsCopy(false);
            setDialogOpen(true);
          }}
        >
          <Plus className="h-4 w-4" />
          Nuevo medicamento
        </Button>
      </div>

      {loading ? (
        <div className="grid gap-3 sm:grid-cols-2">
          <Skeleton className="h-40 w-full" />
          <Skeleton className="h-40 w-full" />
        </div>
      ) : failed && meds.length === 0 ? (
        <ErrorState title="No se pudieron cargar tus medicamentos" onRetry={load} />
      ) : meds.length === 0 ? (
        <EmptyState
          icon={Pill}
          title="Aún no hay medicamentos"
          description="Configura cada uno por días (ej: 15 días dos veces al día, luego noche por medio) y dale “Iniciar ahora” cuando empieces."
        />
      ) : (
        <ul className="grid gap-3 sm:grid-cols-2">
          {meds.map((m) => {
            const res = starts.get(m.id);
            const sched = withResolvedStart(m, res);
            const state = courseState(sched, today);
            const end = endDate(sched);
            const next = state === "finished" || !sched.startDate ? null : nextDueDate(sched, today < sched.startDate ? sched.startDate : today, 400, { moments: settings.moments });
            const supply =
              m.quantity != null && sched.startDate
                ? estimateSupply(sched, m.quantity, m.perDose ?? 1, today, { moments: settings.moments })
                : null;
            const rx = prescriptions.find((p) => p.id === m.prescriptionId);
            const waiting = m.startAfter && !sched.startDate;
            return (
              <li key={m.id} className="min-w-0 space-y-3 rounded-lg border border-border bg-surface p-4">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex min-w-0 items-start gap-2.5">
                    <span className="mt-1 h-3 w-3 shrink-0 rounded-full" style={{ backgroundColor: COLOR_HEX[m.color] }} aria-hidden />
                    <div className="min-w-0">
                      <h3 className="break-words text-base text-text">{m.name}</h3>
                      <p className="text-xs text-text-3">
                        {FORM_LABEL[m.form]}
                        {m.dose ? ` · ${m.dose}` : ""}
                        {m.doseUnit ? ` ${m.doseUnit}` : ""}
                        {m.bodyZone ? ` · ${m.bodyZone}` : ""}
                      </p>
                    </div>
                  </div>
                  <div className="flex shrink-0 items-center">
                    <Button
                      variant="ghost"
                      size="icon-sm"
                      aria-label={`Editar ${m.name}`}
                      onClick={() => {
                        setEditing(m);
                        setAsCopy(false);
                        setDialogOpen(true);
                      }}
                    >
                      <Pencil className="h-3.5 w-3.5" />
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon-sm"
                      aria-label={`Duplicar ${m.name}`}
                      onClick={() => {
                        setEditing(m);
                        setAsCopy(true);
                        setDialogOpen(true);
                      }}
                    >
                      <Copy className="h-3.5 w-3.5" />
                    </Button>
                    <Button variant="ghost" size="icon-sm" aria-label={`Eliminar ${m.name}`} onClick={() => void remove(m)}>
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <Badge variant={waiting ? "warning" : STATE_TONE[state]}>{waiting ? "Esperando" : STATE_LABEL[state]}</Badge>
                  {m.repeat && (
                    <Badge variant="neutral">
                      <Repeat className="mr-1 h-3 w-3" />
                      Se repite
                    </Badge>
                  )}
                  {rx && <Badge variant="neutral">{rx.doctor || "Fórmula"}</Badge>}
                </div>

                <ol className="space-y-1 text-xs text-text-2">
                  {m.phases.map((p, i) => (
                    <li key={i} className="flex gap-2">
                      <span className="text-text-3">{i + 1}.</span>
                      <span className="min-w-0">
                        {p.label ? <span className="text-text">{p.label}: </span> : null}
                        {phaseSummary(p, { moments: settings.moments })}
                        {p.dose ? ` · ${p.dose}` : ""}
                      </span>
                    </li>
                  ))}
                </ol>

                <p className="text-xs text-text-3">
                  {m.startAfter && res?.error ? (
                    <span className="text-warning">{START_ERROR_LABEL[res.error]}</span>
                  ) : sched.startDate ? (
                    <>
                      Inició {sched.startDate}
                      {end ? ` · fin ${end}` : ""}
                      {next ? ` · próxima toma ${next === today ? "hoy" : next}` : ""}
                    </>
                  ) : (
                    "Sin fecha: se calcula al iniciar"
                  )}
                  {m.pausedUntil && today <= m.pausedUntil ? ` · en pausa hasta ${m.pausedUntil}` : ""}
                </p>
                {m.instructions ? <p className="text-sm text-text-2">{m.instructions}</p> : null}
                {m.warnings?.length > 0 && (
                  <ul className="flex flex-wrap gap-1.5">
                    {m.warnings.map((w) => (
                      <li key={w} className="flex items-center gap-1 rounded-full bg-warning/10 px-2 py-0.5 text-xs text-warning">
                        <AlertTriangle className="h-3 w-3" />
                        {w}
                      </li>
                    ))}
                  </ul>
                )}
                {supply && (
                  <p className="text-xs text-text-3">
                    Entregado {m.quantity} · gastado ~{Math.round(supply.used * 10) / 10} · quedan ~
                    {Math.max(0, Math.round(supply.remaining * 10) / 10)}
                  </p>
                )}

                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border pt-3">
                  {m.startAfter && !sched.startDate && !m.pausedUntil ? (
                    <Button size="sm" variant="outline" onClick={() => void startNow(m)}>
                      <Play className="h-3.5 w-3.5" />
                      Iniciar ahora
                    </Button>
                  ) : !m.startDate && !sched.startDate ? (
                    <Button size="sm" onClick={() => void startNow(m)} disabled={!m.active}>
                      <Play className="h-3.5 w-3.5" />
                      Iniciar ahora
                    </Button>
                  ) : (
                    <div className="flex items-center gap-1">
                      <Button size="sm" variant="outline" onClick={() => void restart(m)}>
                        <RotateCcw className="h-3.5 w-3.5" />
                        Reiniciar
                      </Button>
                      <Button size="sm" variant="ghost" onClick={() => void stop(m)}>
                        <Square className="h-3.5 w-3.5" />
                        Detener
                      </Button>
                    </div>
                  )}
                  <div className="flex items-center gap-3 text-xs text-text-2">
                    {m.pausedUntil && today <= m.pausedUntil && (
                      <button
                        type="button"
                        className="flex items-center gap-1 text-accent hover:underline"
                        onClick={() => void patch(m, { pausedUntil: null }, "Pausa quitada")}
                      >
                        <Pause className="h-3 w-3" />
                        Quitar pausa
                      </button>
                    )}
                    <label className="flex items-center gap-2">
                      Activo
                      <Switch checked={m.active} onCheckedChange={(v) => void toggleActive(m, v)} aria-label={`Activar ${m.name}`} />
                    </label>
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
      )}

      {!loading && !(failed && meds.length === 0) && <PrescriptionsPanel prescriptions={prescriptions} onChanged={changed} />}
      {!loading && !(failed && meds.length === 0) && <SettingsPanel settings={settings} onChanged={changed} />}

      <MedicationDialog
        open={dialogOpen}
        initial={editing}
        asCopy={asCopy}
        moments={settings.moments}
        others={meds}
        prescriptions={prescriptions}
        onOpenChange={setDialogOpen}
        onSaved={changed}
      />
    </div>
  );
}
