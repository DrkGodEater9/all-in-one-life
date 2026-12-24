"use client";

import * as React from "react";
import { Plus, X } from "lucide-react";
import { api } from "@/lib/api";
import {
  Button,
  Dialog,
  DialogBody,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  Input,
  Label,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Switch,
  Textarea,
  toast,
} from "@/components/ui";
import {
  COLORS,
  COLOR_HEX,
  COLOR_LABEL,
  DOSE_UNIT_HINT,
  FORMS,
  FORM_LABEL,
  PHASE_TEMPLATES,
  TOPICAL_FORMS,
  phaseFreq,
  phaseSummary,
  totalDays,
  type MedColor,
  type MedForm,
  type Moments,
  type Phase,
  type StartAfter,
} from "./schedule";
import { NumInput } from "./NumInput";
import { PhaseEditor, normalizePhase } from "./PhaseEditor";
import { errorText, type Medication, type Prescription } from "./types";

interface FormValues {
  name: string;
  dose: string;
  doseUnit: string;
  form: MedForm;
  color: MedColor;
  repeat: boolean;
  active: boolean;
  instructions: string;
  notes: string;
  bodyZone: string;
  alternateWith: string;
  warnings: string[];
  prescriptionId: number | null;
  quantity: number | null;
  perDose: number | null;
  pausedUntil: string;
  startAfter: StartAfter | null;
  phases: Phase[];
}

const newPhase = (): Phase => ({ days: 7, every: 1, times: ["08:00"], dose: null, label: null, unit: "days" });

const emptyValues = (): FormValues => ({
  name: "",
  dose: "",
  doseUnit: "",
  form: "pastilla",
  color: "blue",
  repeat: false,
  active: true,
  instructions: "",
  notes: "",
  bodyZone: "",
  alternateWith: "",
  warnings: [],
  prescriptionId: null,
  quantity: null,
  perDose: null,
  pausedUntil: "",
  startAfter: null,
  phases: [newPhase()],
});

function fromMedication(m: Medication): FormValues {
  return {
    name: m.name,
    dose: m.dose ?? "",
    doseUnit: m.doseUnit ?? "",
    form: m.form,
    color: m.color,
    repeat: m.repeat,
    active: m.active,
    instructions: m.instructions ?? "",
    notes: m.notes ?? "",
    bodyZone: m.bodyZone ?? "",
    alternateWith: m.alternateWith ?? "",
    warnings: m.warnings ?? [],
    prescriptionId: m.prescriptionId,
    quantity: m.quantity,
    perDose: m.perDose,
    pausedUntil: m.pausedUntil ?? "",
    startAfter: m.startAfter,
    phases: m.phases.length ? m.phases : [newPhase()],
  };
}

/** Problemas que impiden guardar, en español y específicos. */
export function validateForm(v: FormValues, phases: Phase[]): string[] {
  const errors: string[] = [];
  if (!v.name.trim()) errors.push("Ponle un nombre al medicamento.");
  phases.forEach((p, i) => {
    const n = `Fase ${i + 1}`;
    const f = phaseFreq(p);
    if (f.kind === "weekdays" && f.days.length === 0) errors.push(`${n}: elige al menos un día de la semana.`);
    if (p.unit === "control" && !p.controlDate) errors.push(`${n}: falta la fecha del control.`);
    if (p.slots?.some((s) => s.kind === "after" && s.hours <= 0)) errors.push(`${n}: las horas después de otra toma deben ser más de 0.`);
  });
  const total = totalDays(phases);
  if (total !== null && total > 3650) errors.push("La pauta no puede durar más de 3650 días (10 años).");
  if (v.perDose !== null && v.perDose <= 0) errors.push("La cantidad por toma debe ser mayor que 0.");
  return errors;
}

export function MedicationDialog({
  open,
  initial,
  asCopy,
  moments,
  others,
  prescriptions,
  onOpenChange,
  onSaved,
}: {
  open: boolean;
  initial: Medication | null;
  /** Crear uno nuevo a partir de `initial` (duplicar). */
  asCopy?: boolean;
  moments: Moments;
  others: Medication[];
  prescriptions: Prescription[];
  onOpenChange: (open: boolean) => void;
  onSaved: () => void;
}) {
  const [values, setValues] = React.useState<FormValues>(emptyValues);
  const [saving, setSaving] = React.useState(false);
  const [warningDraft, setWarningDraft] = React.useState("");
  const editing = Boolean(initial && !asCopy);

  React.useEffect(() => {
    if (!open) return;
    setWarningDraft("");
    if (!initial) return setValues(emptyValues());
    const v = fromMedication(initial);
    setValues(asCopy ? { ...v, name: `${v.name} (copia)`, pausedUntil: "", startAfter: null } : v);
  }, [open, initial, asCopy]);

  const set = <K extends keyof FormValues>(key: K, value: FormValues[K]) =>
    setValues((v) => ({ ...v, [key]: value }));

  const setPhase = (i: number, p: Phase) => set("phases", values.phases.map((x, j) => (j === i ? p : x)));

  function movePhase(i: number, dir: -1 | 1) {
    const next = [...values.phases];
    [next[i], next[i + dir]] = [next[i + dir], next[i]];
    set("phases", next);
  }

  // Solo la última fase puede ser sin fin: si hay otra detrás, hay que acotarla.
  const phases = values.phases.map((p, i) =>
    p.days === null && i < values.phases.length - 1 ? { ...p, days: 7, unit: "days" as const } : p
  );
  const total = totalDays(phases);
  const errors = validateForm(values, phases);
  const addPhase = (p: Phase) => set("phases", [...phases, p]);

  const dependsOn = values.startAfter ? others.find((o) => o.id === values.startAfter!.medicationId) : null;
  const unitHints = DOSE_UNIT_HINT[values.form];
  const topical = TOPICAL_FORMS.includes(values.form);

  function addWarning() {
    const w = warningDraft.trim();
    if (!w || values.warnings.includes(w) || values.warnings.length >= 20) return;
    set("warnings", [...values.warnings, w]);
    setWarningDraft("");
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (errors.length) return;
    setSaving(true);
    try {
      const body = {
        name: values.name.trim(),
        dose: values.dose.trim(),
        doseUnit: values.doseUnit.trim(),
        form: values.form,
        color: values.color,
        // "Repetir" no tiene sentido si la última fase no termina nunca.
        repeat: total === null ? false : values.repeat,
        active: values.active,
        instructions: values.instructions.trim(),
        notes: values.notes.trim(),
        bodyZone: values.bodyZone.trim(),
        alternateWith: values.alternateWith.trim(),
        warnings: values.warnings,
        prescriptionId: values.prescriptionId,
        quantity: values.quantity,
        perDose: values.perDose,
        pausedUntil: values.pausedUntil || null,
        startAfter: values.startAfter,
        phases: phases.map((p) => normalizePhase(p, moments)),
      };
      if (editing && initial) await api.patch(`/medications/${initial.id}`, body);
      else await api.post("/medications", body);
      toast({ title: editing ? "Medicamento actualizado" : "Medicamento agregado" });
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
      <DialogContent className="max-h-[92dvh] max-w-2xl">
        <DialogHeader>
          <DialogTitle>{editing ? "Editar medicamento" : asCopy ? "Duplicar medicamento" : "Nuevo medicamento"}</DialogTitle>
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
                <Label>Tipo de uso</Label>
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
              <div className="space-y-1.5">
                <Label htmlFor="med-dose">Dosis general</Label>
                <Input
                  id="med-dose"
                  placeholder="500 mg, 2, 5 ml…"
                  maxLength={100}
                  value={values.dose}
                  onChange={(e) => set("dose", e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="med-unit">Unidad de la dosis</Label>
                <Input
                  id="med-unit"
                  list="med-unit-hints"
                  placeholder={unitHints.join(", ")}
                  maxLength={40}
                  value={values.doseUnit}
                  onChange={(e) => set("doseUnit", e.target.value)}
                />
                <datalist id="med-unit-hints">
                  {["atomizaciones", "gotas", "aplicación", "lavado", ...unitHints].map((u) => (
                    <option key={u} value={u} />
                  ))}
                </datalist>
              </div>
              {topical && (
                <>
                  <div className="space-y-1.5">
                    <Label htmlFor="med-zone">Zona del cuerpo</Label>
                    <Input
                      id="med-zone"
                      placeholder="Cuero cabelludo, rostro, manos…"
                      maxLength={80}
                      value={values.bodyZone}
                      onChange={(e) => set("bodyZone", e.target.value)}
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="med-alt">Intercalar con otro producto</Label>
                    <Input
                      id="med-alt"
                      placeholder="Ej: Dove (los días que este no toca)"
                      maxLength={80}
                      value={values.alternateWith}
                      onChange={(e) => set("alternateWith", e.target.value)}
                    />
                  </div>
                </>
              )}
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
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-sm text-text">Pauta por fases</h3>
                <div className="flex items-center gap-2">
                  <Select
                    value=""
                    onValueChange={(i) => {
                      const t = PHASE_TEMPLATES[Number(i)];
                      if (t) addPhase({ ...t.phase });
                    }}
                  >
                    <SelectTrigger className="h-8 w-auto text-xs">
                      <SelectValue placeholder="Plantilla…" />
                    </SelectTrigger>
                    <SelectContent>
                      {PHASE_TEMPLATES.map((t, i) => (
                        <SelectItem key={t.name} value={String(i)}>
                          {t.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <Button type="button" variant="outline" size="sm" disabled={values.phases.length >= 30} onClick={() => addPhase(newPhase())}>
                    <Plus className="h-3.5 w-3.5" />
                    Fase
                  </Button>
                </div>
              </div>
              <p className="text-xs text-text-3">
                Solo dices cuánto dura cada fase; las fechas se calculan solas cuando le das “Iniciar ahora”. Si cambias
                una fase, las siguientes se corren automáticamente.
              </p>
              {phases.map((p, i) => (
                <PhaseEditor
                  key={i}
                  phase={p}
                  index={i}
                  total={phases.length}
                  moments={moments}
                  isLast={i === phases.length - 1}
                  onChange={(np) => setPhase(i, np)}
                  onMove={(dir) => movePhase(i, dir)}
                  onDuplicate={() =>
                    set("phases", [...phases.slice(0, i + 1), { ...p, days: p.days ?? 7, unit: p.days === null ? "days" : p.unit }, ...phases.slice(i + 1)])
                  }
                  onRemove={() => set("phases", phases.filter((_, j) => j !== i))}
                />
              ))}
              <div className="rounded-md bg-surface-2/60 px-3 py-2 text-xs text-text-2">
                {total === null
                  ? "Sin fecha de fin: la última fase continúa hasta que lo desactives."
                  : total > 3650
                    ? "La pauta no puede durar más de 3650 días (10 años)."
                    : `Dura ${total} ${total === 1 ? "día" : "días"} en total.`}
                <ol className="mt-1 space-y-0.5 text-text-3">
                  {phases.map((p, i) => (
                    <li key={i}>
                      {i + 1}. {phaseSummary(normalizePhase(p, moments), { moments })}
                    </li>
                  ))}
                </ol>
              </div>
              {total !== null && (
                <label className="flex items-center justify-between gap-3 text-sm text-text-2">
                  <span>Repetir la pauta completa al terminar</span>
                  <Switch checked={values.repeat} onCheckedChange={(v) => set("repeat", v)} />
                </label>
              )}
            </div>

            <div className="space-y-2 rounded-lg border border-border p-3">
              <Label>Inicio automático (opcional)</Label>
              <p className="text-xs text-text-3">
                Normalmente lo inicias tú con “Iniciar ahora”. Si este depende de otro medicamento, elige cuál y arranca solo.
              </p>
              <div className="flex flex-wrap items-center gap-2">
                <Select
                  value={values.startAfter ? String(values.startAfter.medicationId) : "none"}
                  onValueChange={(v) =>
                    set("startAfter", v === "none" ? null : { medicationId: Number(v), phase: null })
                  }
                >
                  <SelectTrigger className="w-auto min-w-52">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="none">Lo inicio yo</SelectItem>
                    {others
                      .filter((o) => !editing || o.id !== initial?.id)
                      .map((o) => (
                        <SelectItem key={o.id} value={String(o.id)}>
                          Cuando otro: {o.name}
                        </SelectItem>
                      ))}
                  </SelectContent>
                </Select>
                {values.startAfter && dependsOn && (
                  <Select
                    value={values.startAfter.phase === null ? "end" : String(values.startAfter.phase)}
                    onValueChange={(v) =>
                      set("startAfter", { medicationId: values.startAfter!.medicationId, phase: v === "end" ? null : Number(v) })
                    }
                  >
                    <SelectTrigger className="w-auto min-w-48">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="end">termine del todo</SelectItem>
                      {dependsOn.phases.map((p, i) => (
                        <SelectItem key={i} value={String(i)}>
                          llegue a la fase {i + 1}
                          {p.label ? ` (${p.label})` : ""}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
              </div>
            </div>

            <div className="space-y-2">
              <Label>Recomendaciones y restricciones</Label>
              <div className="flex gap-2">
                <Input
                  placeholder="Ej: prohibido licor, no geles antibacteriales"
                  maxLength={200}
                  value={warningDraft}
                  onChange={(e) => setWarningDraft(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      addWarning();
                    }
                  }}
                />
                <Button type="button" variant="outline" onClick={addWarning} disabled={!warningDraft.trim()}>
                  Agregar
                </Button>
              </div>
              {values.warnings.length > 0 && (
                <ul className="flex flex-wrap gap-1.5">
                  {values.warnings.map((w) => (
                    <li key={w} className="flex items-center gap-1 rounded-full bg-warning/10 py-1 pl-3 pr-1 text-xs text-warning">
                      {w}
                      <button
                        type="button"
                        aria-label={`Quitar ${w}`}
                        className="tap-target rounded-full p-0.5 hover:bg-warning/20"
                        onClick={() => set("warnings", values.warnings.filter((x) => x !== w))}
                      >
                        <X className="h-3 w-3" />
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5 sm:col-span-2">
                <Label>Fórmula médica</Label>
                <Select
                  value={values.prescriptionId ? String(values.prescriptionId) : "none"}
                  onValueChange={(v) => set("prescriptionId", v === "none" ? null : Number(v))}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="none">Sin fórmula</SelectItem>
                    {prescriptions.map((p) => (
                      <SelectItem key={p.id} value={String(p.id)}>
                        {p.doctor || "Fórmula"} · {p.issuedDate}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label>Cantidad entregada</Label>
                <NumInput
                  min={0}
                  max={100000}
                  step={0.5}
                  value={values.quantity ?? 0}
                  aria-label="Cantidad entregada"
                  onCommit={(n) => set("quantity", n === 0 ? null : n)}
                />
                <p className="text-xs text-text-3">0 = no llevar la cuenta.</p>
              </div>
              <div className="space-y-1.5">
                <Label>Gasto por toma</Label>
                <NumInput
                  min={0.1}
                  max={10000}
                  step={0.5}
                  value={values.perDose ?? 1}
                  aria-label="Gasto por toma"
                  onCommit={(n) => set("perDose", n)}
                />
                <p className="text-xs text-text-3">En las mismas unidades (ml, g, pastillas…).</p>
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="med-notes">Notas</Label>
              <Textarea id="med-notes" rows={2} maxLength={2000} value={values.notes} onChange={(e) => set("notes", e.target.value)} />
            </div>

            <div className="space-y-3">
              <label className="flex items-center justify-between gap-3 text-sm text-text-2">
                <span>Activo (si lo apagas, deja de aparecer en “Hoy”)</span>
                <Switch checked={values.active} onCheckedChange={(v) => set("active", v)} />
              </label>
              <div className="flex flex-wrap items-center justify-between gap-2 text-sm text-text-2">
                <span>Pausar hasta (las tomas de esos días no se piden)</span>
                <div className="flex items-center gap-1">
                  <Input type="date" className="w-auto" value={values.pausedUntil} onChange={(e) => set("pausedUntil", e.target.value)} />
                  {values.pausedUntil && (
                    <Button type="button" variant="ghost" size="icon-sm" aria-label="Quitar pausa" onClick={() => set("pausedUntil", "")}>
                      <X className="h-3.5 w-3.5" />
                    </Button>
                  )}
                </div>
              </div>
            </div>

            {errors.length > 0 && (
              <ul className="space-y-1 rounded-md bg-danger/10 px-3 py-2 text-xs text-danger">
                {errors.map((e) => (
                  <li key={e}>{e}</li>
                ))}
              </ul>
            )}
          </DialogBody>
          <DialogFooter>
            <Button type="submit" disabled={saving || errors.length > 0}>
              {saving ? "Guardando…" : "Guardar"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
