"use client";

import * as React from "react";
import {
  AlertTriangle,
  ChevronDown,
  Copy,
  Download,
  MoreVertical,
  Pause,
  Pencil,
  Pill,
  Play,
  Plus,
  Power,
  Repeat,
  RotateCcw,
  Square,
  Trash2,
  Upload,
} from "lucide-react";
import { api } from "@/lib/api";
import { cn } from "@/lib/utils";
import {
  Badge,
  Button,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
  EmptyState,
  Skeleton,
  toast,
} from "@/components/ui";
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
} from "./schedule";
import { estimateSupply } from "./alerts";
import { MedicationDialog } from "./MedicationDialog";
import { PrescriptionsPanel } from "./PrescriptionsPanel";
import { SettingsPanel } from "./SettingsPanel";
import { relativeDay, shortDate } from "./format";
import { errorText, todayKey, type MedSettings, type Medication, type Prescription } from "./types";
import { timeInZone } from "@/lib/tz";
import { confirmAction } from "@/components/ui/confirm";
import { ErrorState } from "@/components/ui/error-state";

const DEFAULT_SETTINGS: MedSettings = { moments: DEFAULT_MOMENTS, snoozeMinutes: 10, remindersOn: false };

const GROUPS = [
  { id: "current", label: "En curso" },
  { id: "toStart", label: "Sin iniciar" },
  { id: "off", label: "Terminados y desactivados" },
] as const;

export function ConfigTab({ onChanged, openSettings = false }: { onChanged?: () => void; openSettings?: boolean }) {
  const [meds, setMeds] = React.useState<Medication[]>([]);
  const [prescriptions, setPrescriptions] = React.useState<Prescription[]>([]);
  const [settings, setSettings] = React.useState<MedSettings>(DEFAULT_SETTINGS);
  const [loading, setLoading] = React.useState(true);
  const [failed, setFailed] = React.useState(false);
  const [dialogOpen, setDialogOpen] = React.useState(false);
  const [editing, setEditing] = React.useState<Medication | null>(null);
  const [asCopy, setAsCopy] = React.useState(false);
  const [expanded, setExpanded] = React.useState<number | null>(null);
  const fileRef = React.useRef<HTMLInputElement>(null);
  const loaded = React.useRef(false);
  const today = todayKey();

  const load = React.useCallback(() => {
    setFailed(false);
    Promise.all([
      api.get<Medication[]>("/medications"),
      api.get<Prescription[]>("/medications/prescriptions"),
      api.get<MedSettings>("/medications/settings"),
    ])
      .then(([m, p, s]) => {
        loaded.current = true;
        setMeds(m);
        setPrescriptions(p);
        setSettings(s);
      })
      .catch((e: unknown) => {
        setFailed(true);
        // Sin nada en pantalla basta el estado de error; el aviso es para cuando falla una recarga.
        if (loaded.current) toast({ variant: "destructive", title: "No se pudieron cargar", description: errorText(e) });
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
      toast({ title: `${m.name}: ${active ? "activado" : "desactivado"}` });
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

  function openDialog(m: Medication | null, copy = false) {
    setEditing(m);
    setAsCopy(copy);
    setDialogOpen(true);
  }

  const rows = meds.map((m) => {
    const res = starts.get(m.id);
    const sched = withResolvedStart(m, res);
    const state = courseState(sched, today);
    const group = !m.active || state === "finished" ? "off" : !sched.startDate ? "toStart" : "current";
    return { m, res, sched, state, group };
  });

  function renderMed({ m, res, sched, state }: (typeof rows)[number]) {
    const end = endDate(sched);
    const next = state === "finished" || !sched.startDate ? null : nextDueDate(sched, today < sched.startDate ? sched.startDate : today, 400, { moments: settings.moments });
    const supply =
      m.quantity != null && sched.startDate
        ? estimateSupply(sched, m.quantity, m.perDose ?? 1, today, { moments: settings.moments })
        : null;
    const remaining = supply ? Math.max(0, Math.round(supply.remaining * 10) / 10) : null;
    const rx = prescriptions.find((p) => p.id === m.prescriptionId);
    const waiting = m.startAfter && !sched.startDate;
    const paused = Boolean(m.pausedUntil && today <= m.pausedUntil);
    const action = waiting && !m.pausedUntil ? "waiting" : !m.startDate && !sched.startDate ? "start" : "started";
    const open = expanded === m.id;

    // Solo lo que el grupo no dice ya.
    const badge = !m.active
      ? { tone: "neutral" as const, text: "Desactivado" }
      : waiting
        ? { tone: "warning" as const, text: "Esperando" }
        : paused
          ? { tone: "warning" as const, text: `En pausa hasta ${shortDate(m.pausedUntil!, today)}` }
          : state === "finished"
            ? { tone: "neutral" as const, text: "Terminado" }
            : state === "pending"
              ? { tone: "neutral" as const, text: "Aún no empieza" }
              : null;

    const when = m.startAfter && res?.error ? (
      <span className="text-warning">{START_ERROR_LABEL[res.error]}</span>
    ) : !sched.startDate ? (
      "Sin fecha: se calcula al iniciar"
    ) : (
      [next ? `Próxima toma ${relativeDay(next, today)}` : null, end ? `${state === "finished" ? "Terminó" : "Termina"} ${relativeDay(end, today)}` : null]
        .filter(Boolean)
        .join(" · ") || `Inició ${relativeDay(sched.startDate, today)}`
    );

    return (
      <li key={m.id} className="min-w-0">
        <div className="flex items-start gap-2 p-3">
          <span className="mt-1.5 h-3 w-3 shrink-0 rounded-full" style={{ backgroundColor: COLOR_HEX[m.color] }} aria-hidden />
          <button
            type="button"
            className="min-w-0 flex-1 rounded-sm text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/60"
            aria-expanded={open}
            onClick={() => setExpanded(open ? null : m.id)}
          >
            <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
              <span className="break-words text-base text-text">{m.name}</span>
              {badge && <Badge variant={badge.tone}>{badge.text}</Badge>}
            </span>
            <span className="block break-words text-xs text-text-3">
              {[FORM_LABEL[m.form], [m.dose, m.doseUnit].filter(Boolean).join(" "), m.bodyZone].filter(Boolean).join(" · ")}
            </span>
            <span className="block break-words text-sm text-text-2">
              {when}
              {remaining !== null ? ` · quedan ~${remaining}` : ""}
            </span>
            <span className="mt-1 flex items-center gap-1 text-xs text-accent">
              {open ? "Ocultar pauta" : "Ver pauta"}
              <ChevronDown className={cn("h-3.5 w-3.5 transition-transform", open && "rotate-180")} aria-hidden />
            </span>
          </button>

          <DropdownMenu modal={false}>
            <DropdownMenuTrigger asChild>
              <Button variant="ghost" size="icon-sm" aria-label={`Opciones de ${m.name}`}>
                <MoreVertical className="h-4 w-4" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem onSelect={() => openDialog(m)}>
                <Pencil />
                Editar
              </DropdownMenuItem>
              <DropdownMenuItem onSelect={() => openDialog(m, true)}>
                <Copy />
                Duplicar
              </DropdownMenuItem>
              {action === "started" && (
                <>
                  <DropdownMenuItem onSelect={() => void restart(m)}>
                    <RotateCcw />
                    Reiniciar desde hoy
                  </DropdownMenuItem>
                  <DropdownMenuItem onSelect={() => void stop(m)}>
                    <Square />
                    Detener
                  </DropdownMenuItem>
                </>
              )}
              {paused && (
                <DropdownMenuItem onSelect={() => void patch(m, { pausedUntil: null }, "Pausa quitada")}>
                  <Pause />
                  Quitar pausa
                </DropdownMenuItem>
              )}
              <DropdownMenuItem onSelect={() => void toggleActive(m, !m.active)}>
                <Power />
                {m.active ? "Desactivar (no sale en Hoy)" : "Activar"}
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem className="text-danger [&_svg]:text-danger" onSelect={() => void remove(m)}>
                <Trash2 />
                Eliminar
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>

        {(!m.active && action !== "waiting") ? (
          <div className="px-3 pb-3 pl-8">
            <Button size="sm" variant="outline" onClick={() => void toggleActive(m, true)}>
              <Power className="h-3.5 w-3.5" />
              Activar
            </Button>
          </div>
        ) : action !== "started" ? (
          <div className="px-3 pb-3 pl-8">
            <Button size="sm" variant="outline" onClick={() => void startNow(m)}>
              <Play className="h-3.5 w-3.5" />
              Iniciar ahora
            </Button>
          </div>
        ) : null}

        {open && (
          <div className="space-y-3 border-t border-border bg-surface-2/40 p-3 pl-8 text-sm text-text-2">
            <ol className="space-y-1">
              {m.phases.map((p, i) => (
                <li key={i} className="flex gap-2">
                  <span className="text-text-3">{i + 1}.</span>
                  <span className="min-w-0 break-words">
                    {p.label ? <span className="text-text">{p.label}: </span> : null}
                    {phaseSummary(p, { moments: settings.moments })}
                    {p.dose ? ` · ${p.dose}` : ""}
                  </span>
                </li>
              ))}
            </ol>
            {m.repeat && (
              <p className="flex items-center gap-1.5">
                <Repeat className="h-3.5 w-3.5" aria-hidden />
                La pauta se repite al terminar
              </p>
            )}
            {m.howToTake && <p className="break-words">Cómo se toma: {m.howToTake}</p>}
            {m.instructions && <p className="break-words">{m.instructions}</p>}
            {m.warnings?.length > 0 && (
              <ul className="space-y-0.5 text-warning">
                {m.warnings.map((w) => (
                  <li key={w} className="flex items-start gap-1.5">
                    <AlertTriangle className="mt-1 h-3 w-3 shrink-0" aria-hidden />
                    <span className="min-w-0 break-words">{w}</span>
                  </li>
                ))}
              </ul>
            )}
            <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-3 gap-y-1 text-xs">
              {sched.startDate && (
                <>
                  <dt className="text-text-3">Inicio</dt>
                  <dd>{shortDate(sched.startDate, today)}</dd>
                </>
              )}
              {supply && (
                <>
                  <dt className="text-text-3">Existencias</dt>
                  <dd>
                    Entregado {m.quantity} · gastado ~{Math.round(supply.used * 10) / 10} · quedan ~{remaining}
                  </dd>
                </>
              )}
              {rx && (
                <>
                  <dt className="text-text-3">Fórmula</dt>
                  <dd className="break-words">
                    {rx.doctor || "Sin médico"} · {shortDate(rx.issuedDate, today)}
                  </dd>
                </>
              )}
              {m.alternateWith && (
                <>
                  <dt className="text-text-3">Se intercala con</dt>
                  <dd className="break-words">{m.alternateWith}</dd>
                </>
              )}
              {m.notes && (
                <>
                  <dt className="text-text-3">Notas</dt>
                  <dd className="whitespace-pre-wrap break-words">{m.notes}</dd>
                </>
              )}
            </dl>
            <Button size="sm" variant="outline" onClick={() => openDialog(m)}>
              <Pencil className="h-3.5 w-3.5" />
              Editar medicamento
            </Button>
          </div>
        )}
      </li>
    );
  }

  const blocked = failed && meds.length === 0;
  const empty = !loading && !blocked && meds.length === 0;

  return (
    <div className="space-y-4">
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
      {!empty && !blocked && (
        <div className="flex items-center justify-end gap-2">
          <Button className="h-11 flex-1 sm:h-9 sm:flex-none" onClick={() => openDialog(null)}>
            <Plus className="h-4 w-4" />
            Nuevo medicamento
          </Button>
          <DropdownMenu modal={false}>
            <DropdownMenuTrigger asChild>
              <Button variant="outline" size="icon" aria-label="Importar o exportar">
                <MoreVertical className="h-4 w-4" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem onSelect={() => void exportJson()}>
                <Download />
                Exportar a un archivo
              </DropdownMenuItem>
              <DropdownMenuItem onSelect={() => fileRef.current?.click()}>
                <Upload />
                Importar desde un archivo
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      )}

      {loading ? (
        <div className="space-y-2" aria-busy="true">
          <Skeleton className="h-20 w-full" />
          <Skeleton className="h-20 w-full" />
          <Skeleton className="h-20 w-full" />
        </div>
      ) : blocked ? (
        <ErrorState title="No se pudieron cargar tus medicamentos" onRetry={load} />
      ) : (
        <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_22rem]">
          <div className="min-w-0 space-y-4">
            {empty ? (
              <EmptyState
                icon={Pill}
                title="Aún no hay medicamentos"
                description="Agrega cada uno con su pauta (ej: 15 días dos veces al día, luego noche por medio) y pulsa “Iniciar ahora” cuando empieces."
                action={
                  <div className="flex flex-wrap justify-center gap-2">
                    <Button size="sm" onClick={() => openDialog(null)}>
                      <Plus className="h-4 w-4" />
                      Nuevo medicamento
                    </Button>
                    <Button size="sm" variant="ghost" onClick={() => fileRef.current?.click()}>
                      <Upload className="h-4 w-4" />
                      Importar desde un archivo
                    </Button>
                  </div>
                }
              />
            ) : (
              GROUPS.map((g) => {
                const items = rows.filter((r) => r.group === g.id);
                if (!items.length) return null;
                return (
                  <section key={g.id} className="space-y-2">
                    <h2 className="text-sm text-text">
                      {g.label} <span className="text-text-3">({items.length})</span>
                    </h2>
                    <ul className="divide-y divide-border overflow-hidden rounded-lg border border-border bg-surface">
                      {items.map(renderMed)}
                    </ul>
                  </section>
                );
              })
            )}
          </div>
          <div className="min-w-0 space-y-4">
            <PrescriptionsPanel prescriptions={prescriptions} onChanged={changed} />
            <SettingsPanel settings={settings} onChanged={changed} defaultOpen={openSettings} />
          </div>
        </div>
      )}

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
