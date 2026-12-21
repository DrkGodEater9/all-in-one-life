"use client";

import * as React from "react";
import {
  ArrowDown,
  ArrowUp,
  Copy,
  Pencil,
  Pill,
  Plus,
  Repeat,
  Trash2,
  X,
} from "lucide-react";
import { api } from "@/lib/api";
import {
  Badge,
  Button,
  Dialog,
  DialogBody,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  EmptyState,
  Input,
  Label,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Skeleton,
  Switch,
  Textarea,
  toast,
} from "@/components/ui";
import {
  COLORS,
  COLOR_HEX,
  COLOR_LABEL,
  FORMS,
  FORM_LABEL,
  courseState,
  endDate,
  nextDueDate,
  phaseSummary,
  totalDays,
  type MedColor,
  type MedForm,
  type Phase,
} from "./schedule";
import { errorText, todayKey, type Medication } from "./types";

// ── Formulario ────────────────────────────────────────────────────────────

interface FormValues {
  name: string;
  dose: string;
  form: MedForm;
  color: MedColor;
  startDate: string;
  repeat: boolean;
  active: boolean;
  instructions: string;
  notes: string;
  phases: Phase[];
}

const newPhase = (): Phase => ({ days: 7, every: 1, times: ["08:00"], dose: null, label: null });

const emptyValues = (): FormValues => ({
  name: "",
  dose: "",
  form: "pastilla",
  color: "blue",
  startDate: todayKey(),
  repeat: false,
  active: true,
  instructions: "",
  notes: "",
  phases: [newPhase()],
});

const EVERY_PRESETS = [1, 2, 3, 7];

/** Número editable: deja borrar y escribir libremente; ajusta al salir. */
function NumInput({
  value,
  min,
  max,
  onCommit,
  ...rest
}: {
  value: number;
  min: number;
  max: number;
  onCommit: (n: number) => void;
} & Omit<React.ComponentProps<typeof Input>, "value" | "onChange" | "min" | "max">) {
  const [text, setText] = React.useState(String(value));
  React.useEffect(() => setText(String(value)), [value]);
  return (
    <Input
      {...rest}
      type="number"
      inputMode="numeric"
      min={min}
      max={max}
      value={text}
      onChange={(e) => {
        setText(e.target.value);
        const n = Math.floor(Number(e.target.value));
        if (e.target.value !== "" && Number.isFinite(n) && n >= min && n <= max) onCommit(n);
      }}
      onBlur={() => {
        const n = Math.floor(Number(text));
        const clamped = Number.isFinite(n) && text !== "" ? Math.min(max, Math.max(min, n)) : value;
        setText(String(clamped));
        onCommit(clamped);
      }}
    />
  );
}

function PhaseEditor({
  phase,
  index,
  total,
  onChange,
  onMove,
  onDuplicate,
  onRemove,
}: {
  phase: Phase;
  index: number;
  total: number;
  onChange: (p: Phase) => void;
  onMove: (dir: -1 | 1) => void;
  onDuplicate: () => void;
  onRemove: () => void;
}) {
  const rest = phase.times.length === 0;
  const customEvery = !EVERY_PRESETS.includes(phase.every);
  const set = (patch: Partial<Phase>) => onChange({ ...phase, ...patch });

  return (
    <div className="space-y-3 rounded-lg border border-border bg-surface-2/40 p-3">
      <div className="flex items-center justify-between gap-2">
        <span className="text-sm text-text">Fase {index + 1}</span>
        <div className="flex items-center">
          <Button type="button" variant="ghost" size="icon-sm" aria-label="Subir fase" disabled={index === 0} onClick={() => onMove(-1)}>
            <ArrowUp className="h-3.5 w-3.5" />
          </Button>
          <Button type="button" variant="ghost" size="icon-sm" aria-label="Bajar fase" disabled={index === total - 1} onClick={() => onMove(1)}>
            <ArrowDown className="h-3.5 w-3.5" />
          </Button>
          <Button type="button" variant="ghost" size="icon-sm" aria-label="Duplicar fase" onClick={onDuplicate}>
            <Copy className="h-3.5 w-3.5" />
          </Button>
          <Button type="button" variant="ghost" size="icon-sm" aria-label="Quitar fase" disabled={total === 1} onClick={onRemove}>
            <Trash2 className="h-3.5 w-3.5" />
          </Button>
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label>Nombre (opcional)</Label>
          <Input
            placeholder="Ataque, mantenimiento…"
            maxLength={60}
            value={phase.label ?? ""}
            onChange={(e) => set({ label: e.target.value })}
          />
        </div>
        <div className="space-y-1.5">
          <Label>Duración (días)</Label>
          <div className="flex items-center gap-2">
            {phase.days === null ? (
              <Input disabled value="" placeholder="Hasta que lo desactives" />
            ) : (
              <NumInput
                min={1}
                max={3650}
                value={phase.days}
                aria-label="Duración en días"
                onCommit={(n) => set({ days: n })}
              />
            )}
            <label className="flex shrink-0 items-center gap-2 text-xs text-text-2">
              <Switch
                checked={phase.days === null}
                onCheckedChange={(v) => set({ days: v ? null : 7 })}
                aria-label="Sin fin"
              />
              Sin fin
            </label>
          </div>
        </div>
      </div>

      <div className="space-y-1.5">
        <Label>Frecuencia</Label>
        <div className="flex flex-wrap items-center gap-2">
          <Select
            value={customEvery ? "custom" : String(phase.every)}
            onValueChange={(v) => set({ every: v === "custom" ? 4 : Number(v) })}
          >
            <SelectTrigger className="w-auto min-w-44">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="1">Todos los días</SelectItem>
              <SelectItem value="2">Un día sí, uno no</SelectItem>
              <SelectItem value="3">Cada 3 días</SelectItem>
              <SelectItem value="7">Cada semana</SelectItem>
              <SelectItem value="custom">Otro…</SelectItem>
            </SelectContent>
          </Select>
          {customEvery && (
            <span className="flex items-center gap-2 text-sm text-text-2">
              cada
              <NumInput
                min={1}
                max={365}
                className="w-20"
                value={phase.every}
                aria-label="Cada cuántos días"
                onCommit={(n) => set({ every: n })}
              />
              días
            </span>
          )}
        </div>
      </div>

      <div className="space-y-1.5">
        <div className="flex items-center justify-between">
          <Label>Horas de toma</Label>
          <label className="flex items-center gap-2 text-xs text-text-2">
            <Switch
              checked={rest}
              onCheckedChange={(v) => set({ times: v ? [] : ["08:00"] })}
              aria-label="Descanso"
            />
            Descanso (no tomar)
          </label>
        </div>
        {!rest && (
          <div className="flex flex-wrap items-center gap-2">
            {phase.times.map((t, i) => (
              <span key={i} className="flex items-center gap-1 rounded-md border border-border bg-surface pl-2">
                <input
                  type="time"
                  value={t}
                  aria-label={`Hora ${i + 1}`}
                  className="bg-transparent py-1 text-sm text-text outline-none"
                  onChange={(e) =>
                    e.target.value &&
                    set({ times: phase.times.map((x, j) => (j === i ? e.target.value : x)) })
                  }
                />
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-sm"
                  aria-label="Quitar hora"
                  disabled={phase.times.length === 1}
                  onClick={() => set({ times: phase.times.filter((_, j) => j !== i) })}
                >
                  <X className="h-3.5 w-3.5" />
                </Button>
              </span>
            ))}
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={phase.times.length >= 12}
              onClick={() => set({ times: [...phase.times, "20:00"] })}
            >
              <Plus className="h-3.5 w-3.5" />
              Hora
            </Button>
          </div>
        )}
      </div>

      {!rest && (
        <div className="space-y-1.5">
          <Label>Dosis en esta fase (opcional)</Label>
          <Input
            placeholder="Si es distinta a la general, ej: 2 pastillas"
            maxLength={100}
            value={phase.dose ?? ""}
            onChange={(e) => set({ dose: e.target.value })}
          />
        </div>
      )}
    </div>
  );
}

function MedicationDialog({
  open,
  initial,
  onOpenChange,
  onSaved,
}: {
  open: boolean;
  initial: Medication | null;
  onOpenChange: (open: boolean) => void;
  onSaved: () => void;
}) {
  const [values, setValues] = React.useState<FormValues>(emptyValues);
  const [saving, setSaving] = React.useState(false);

  React.useEffect(() => {
    if (!open) return;
    setValues(
      initial
        ? {
            name: initial.name,
            dose: initial.dose ?? "",
            form: initial.form,
            color: initial.color,
            startDate: initial.startDate,
            repeat: initial.repeat,
            active: initial.active,
            instructions: initial.instructions ?? "",
            notes: initial.notes ?? "",
            phases: initial.phases.length ? initial.phases : [newPhase()],
          }
        : emptyValues()
    );
  }, [open, initial]);

  const set = <K extends keyof FormValues>(key: K, value: FormValues[K]) =>
    setValues((v) => ({ ...v, [key]: value }));

  const setPhase = (i: number, p: Phase) =>
    set("phases", values.phases.map((x, j) => (j === i ? p : x)));

  function movePhase(i: number, dir: -1 | 1) {
    const next = [...values.phases];
    [next[i], next[i + dir]] = [next[i + dir], next[i]];
    set("phases", next);
  }

  // Solo la última fase puede ser sin fin: si hay otra detrás, hay que acotarla.
  const phases = values.phases.map((p, i) =>
    p.days === null && i < values.phases.length - 1 ? { ...p, days: 7 } : p
  );
  const end = endDate({ ...values, phases });
  const total = totalDays(phases);
  const valid = Boolean(values.name.trim() && values.startDate && phases.length > 0);
  const totalOver = total !== null && total > 3650;

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!valid) return;
    setSaving(true);
    try {
      const body = {
        name: values.name.trim(),
        dose: values.dose.trim(),
        form: values.form,
        color: values.color,
        startDate: values.startDate,
        // "Repetir" no tiene sentido si la última fase no termina nunca.
        repeat: total === null ? false : values.repeat,
        active: values.active,
        instructions: values.instructions.trim(),
        notes: values.notes.trim(),
        phases: phases.map((p) => ({
          days: p.days,
          every: p.every,
          times: [...new Set(p.times)].sort(),
          dose: p.dose?.trim() || null,
          label: p.label?.trim() || null,
        })),
      };
      if (initial) await api.patch(`/medications/${initial.id}`, body);
      else await api.post("/medications", body);
      toast({ title: initial ? "Medicamento actualizado" : "Medicamento agregado" });
      onOpenChange(false);
      onSaved();
    } catch (error) {
      toast({ variant: "destructive", title: "No se pudo guardar", description: errorText(error) });
    } finally {
      setSaving(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle>{initial ? "Editar medicamento" : "Nuevo medicamento"}</DialogTitle>
        </DialogHeader>
        <form onSubmit={submit}>
          <DialogBody className="space-y-5">
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5 sm:col-span-2">
                <Label htmlFor="med-name">Nombre</Label>
                <Input
                  id="med-name"
                  placeholder="Ej: Amoxicilina"
                  maxLength={120}
                  autoFocus
                  value={values.name}
                  onChange={(e) => set("name", e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="med-dose">Dosis general</Label>
                <Input
                  id="med-dose"
                  placeholder="500 mg, 1 pastilla, 5 ml…"
                  maxLength={100}
                  value={values.dose}
                  onChange={(e) => set("dose", e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label>Presentación</Label>
                <Select value={values.form} onValueChange={(v) => set("form", v as MedForm)}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {FORMS.map((f) => (
                      <SelectItem key={f} value={f}>
                        {FORM_LABEL[f]}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="med-start">Día de inicio (día 1)</Label>
                <Input
                  id="med-start"
                  type="date"
                  value={values.startDate}
                  onChange={(e) => set("startDate", e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label>Color</Label>
                <div className="flex flex-wrap gap-2 pt-1">
                  {COLORS.map((c) => (
                    <button
                      key={c}
                      type="button"
                      title={COLOR_LABEL[c]}
                      aria-label={COLOR_LABEL[c]}
                      aria-pressed={values.color === c}
                      onClick={() => set("color", c)}
                      className="h-6 w-6 rounded-full border-2 transition-transform aria-pressed:scale-110 aria-pressed:border-text"
                      style={{ backgroundColor: COLOR_HEX[c], borderColor: values.color === c ? undefined : "transparent" }}
                    />
                  ))}
                </div>
              </div>
              <div className="space-y-1.5 sm:col-span-2">
                <Label htmlFor="med-instr">Indicaciones</Label>
                <Input
                  id="med-instr"
                  placeholder="Con comida, en ayunas, para qué es…"
                  maxLength={500}
                  value={values.instructions}
                  onChange={(e) => set("instructions", e.target.value)}
                />
              </div>
            </div>

            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-sm text-text">Pauta por fases</h3>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={values.phases.length >= 30}
                  onClick={() => set("phases", [...phases.map((p) => (p.days === null ? { ...p, days: 7 } : p)), newPhase()])}
                >
                  <Plus className="h-3.5 w-3.5" />
                  Agregar fase
                </Button>
              </div>
              <p className="text-xs text-text-3">
                Las fases van una tras otra desde el día de inicio. Ej: 3 días a las 08:00 y 20:00 → 10 días a las
                08:00 → 20 días un día sí y uno no.
              </p>
              {phases.map((p, i) => (
                <PhaseEditor
                  key={i}
                  phase={p}
                  index={i}
                  total={phases.length}
                  onChange={(np) => setPhase(i, np)}
                  onMove={(dir) => movePhase(i, dir)}
                  onDuplicate={() =>
                    set("phases", [
                      ...phases.slice(0, i + 1),
                      { ...p, days: p.days ?? 7 },
                      ...phases.slice(i + 1),
                    ])
                  }
                  onRemove={() => set("phases", phases.filter((_, j) => j !== i))}
                />
              ))}
              <div className="rounded-md bg-surface-2/60 px-3 py-2 text-xs text-text-2">
                {total === null
                  ? "Sin fecha de fin: la última fase continúa hasta que lo desactives."
                  : totalOver
                    ? "La pauta no puede durar más de 3650 días (10 años)."
                    : `Dura ${total} ${total === 1 ? "día" : "días"}${
                        end && !values.repeat ? ` · termina el ${end}` : ""
                      }.`}
              </div>
              {total !== null && (
                <label className="flex items-center justify-between gap-3 text-sm text-text-2">
                  <span>Repetir la pauta completa al terminar</span>
                  <Switch checked={values.repeat} onCheckedChange={(v) => set("repeat", v)} />
                </label>
              )}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="med-notes">Notas</Label>
              <Textarea
                id="med-notes"
                rows={2}
                maxLength={2000}
                value={values.notes}
                onChange={(e) => set("notes", e.target.value)}
              />
            </div>

            <label className="flex items-center justify-between gap-3 text-sm text-text-2">
              <span>Activo (si lo apagas, deja de aparecer en “Hoy”)</span>
              <Switch checked={values.active} onCheckedChange={(v) => set("active", v)} />
            </label>
          </DialogBody>
          <DialogFooter>
            <Button type="submit" disabled={saving || !valid || totalOver}>
              {saving ? "Guardando…" : "Guardar"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

// ── Lista ─────────────────────────────────────────────────────────────────

const STATE_LABEL = {
  pending: "Aún no empieza",
  running: "En curso",
  finished: "Terminado",
  paused: "Pausado",
} as const;
const STATE_TONE = {
  pending: "neutral",
  running: "success",
  finished: "neutral",
  paused: "warning",
} as const;

export function ConfigTab({ onChanged }: { onChanged?: () => void }) {
  const [meds, setMeds] = React.useState<Medication[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [dialogOpen, setDialogOpen] = React.useState(false);
  const [editing, setEditing] = React.useState<Medication | null>(null);
  const today = todayKey();

  const load = React.useCallback(() => {
    api
      .get<Medication[]>("/medications")
      .then(setMeds)
      .catch((e: unknown) =>
        toast({ variant: "destructive", title: "No se pudieron cargar", description: errorText(e) })
      )
      .finally(() => setLoading(false));
  }, []);

  React.useEffect(load, [load]);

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
    if (!window.confirm(`¿Eliminar "${m.name}" y todo su historial de tomas?`)) return;
    try {
      await api.delete(`/medications/${m.id}`);
      toast({ title: "Medicamento eliminado" });
      load();
      onChanged?.();
    } catch (e) {
      toast({ variant: "destructive", title: "No se pudo eliminar", description: errorText(e) });
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex justify-end">
        <Button
          size="sm"
          onClick={() => {
            setEditing(null);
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
      ) : meds.length === 0 ? (
        <EmptyState
          icon={Pill}
          title="Aún no hay medicamentos"
          description="Agrega uno con su día de inicio y las fases de la pauta (ej: 3 días diarios, luego un día sí y uno no)."
        />
      ) : (
        <ul className="grid gap-3 sm:grid-cols-2">
          {meds.map((m) => {
            const state = courseState(m, today);
            const end = endDate(m);
            const next = state === "finished" ? null : nextDueDate(m, today < m.startDate ? m.startDate : today);
            return (
              <li key={m.id} className="min-w-0 space-y-3 rounded-lg border border-border bg-surface p-4">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex min-w-0 items-start gap-2.5">
                    <span
                      className="mt-1 h-3 w-3 shrink-0 rounded-full"
                      style={{ backgroundColor: COLOR_HEX[m.color] }}
                      aria-hidden
                    />
                    <div className="min-w-0">
                      <h3 className="truncate text-base text-text">{m.name}</h3>
                      <p className="truncate text-xs text-text-3">
                        {FORM_LABEL[m.form]}
                        {m.dose ? ` · ${m.dose}` : ""}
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
                        setDialogOpen(true);
                      }}
                    >
                      <Pencil className="h-3.5 w-3.5" />
                    </Button>
                    <Button variant="ghost" size="icon-sm" aria-label={`Eliminar ${m.name}`} onClick={() => void remove(m)}>
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <Badge variant={STATE_TONE[state]}>{STATE_LABEL[state]}</Badge>
                  {m.repeat && (
                    <Badge variant="neutral">
                      <Repeat className="mr-1 h-3 w-3" />
                      Se repite
                    </Badge>
                  )}
                </div>

                <ol className="space-y-1 text-xs text-text-2">
                  {m.phases.map((p, i) => (
                    <li key={i} className="flex gap-2">
                      <span className="text-text-3">{i + 1}.</span>
                      <span className="min-w-0">
                        {p.label ? <span className="text-text">{p.label}: </span> : null}
                        {phaseSummary(p)}
                        {p.dose ? ` · ${p.dose}` : ""}
                      </span>
                    </li>
                  ))}
                </ol>

                <p className="text-xs text-text-3">
                  Inicio {m.startDate}
                  {end ? ` · fin ${end}` : ""}
                  {next && state !== "paused" ? ` · próxima toma ${next === today ? "hoy" : next}` : ""}
                </p>
                {m.instructions ? <p className="text-sm text-text-2">{m.instructions}</p> : null}

                <label className="flex items-center justify-between gap-3 border-t border-border pt-3 text-xs text-text-2">
                  Activo
                  <Switch checked={m.active} onCheckedChange={(v) => void toggleActive(m, v)} aria-label={`Activar ${m.name}`} />
                </label>
              </li>
            );
          })}
        </ul>
      )}

      <MedicationDialog
        open={dialogOpen}
        initial={editing}
        onOpenChange={setDialogOpen}
        onSaved={() => {
          load();
          onChanged?.();
        }}
      />
    </div>
  );
}
