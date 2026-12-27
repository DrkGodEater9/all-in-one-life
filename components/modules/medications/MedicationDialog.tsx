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
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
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
  totalDays,
  type MedColor,
  type MedForm,
  type Moments,
  type Phase,
  type StartAfter,
} from "./schedule";
import { NumInput } from "./NumInput";
import { PhaseEditor, normalizePhase } from "./PhaseEditor";
import { Disclosure } from "./Disclosure";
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
  howToTake: string;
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
  howToTake: "",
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
    howToTake: m.howToTake ?? "",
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
  // Los errores se muestran tras el primer intento de guardar (el del nombre, también al salir del campo).
  const [tried, setTried] = React.useState(false);
  const [nameTouched, setNameTouched] = React.useState(false);
  const [openPhase, setOpenPhase] = React.useState(0);
  const [sections, setSections] = React.useState<Record<string, boolean>>({});
  const nameRef = React.useRef<HTMLInputElement>(null);
  const summaryRef = React.useRef<HTMLDivElement>(null);
  const section = (id: string) => ({
    open: Boolean(sections[id]),
    onToggle: () => setSections((s) => ({ ...s, [id]: !s[id] })),
  });

  React.useEffect(() => {
    if (!open) return;
    setWarningDraft("");
    setTried(false);
    setNameTouched(false);
    setOpenPhase(0);
    setSections({});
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
    if (openPhase === i) setOpenPhase(i + dir);
    else if (openPhase === i + dir) setOpenPhase(i);
  }

  // Solo la última fase puede ser sin fin: si hay otra detrás, hay que acotarla.
  const phases = values.phases.map((p, i) =>
    p.days === null && i < values.phases.length - 1 ? { ...p, days: 7, unit: "days" as const } : p
  );
  const total = totalDays(phases);
  const errors = validateForm(values, phases);
  const addPhase = (p: Phase) => {
    set("phases", [...phases, p]);
    setOpenPhase(phases.length);
  };
  const nameError = (tried || nameTouched) && !values.name.trim() ? "Ponle un nombre al medicamento." : null;
  const phaseError = (i: number) => (tried ? errors.find((x) => x.startsWith(`Fase ${i + 1}:`))?.replace(/^Fase \d+: /, "") : undefined);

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
    setTried(true);
    if (errors.length) {
      const bad = phases.findIndex((_, i) => errors.some((x) => x.startsWith(`Fase ${i + 1}:`)));
      if (bad >= 0) setOpenPhase(bad);
      if (values.perDose !== null && values.perDose <= 0) setSections((s) => ({ ...s, stock: true }));
      // El foco va al campo del nombre o, si no, al resumen de errores.
      window.setTimeout(() => (values.name.trim() ? summaryRef.current : nameRef.current)?.focus(), 0);
      return;
    }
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
        howToTake: values.howToTake.trim(),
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

  const colorName = COLOR_LABEL[values.color];
  const prescription = prescriptions.find((p) => p.id === values.prescriptionId);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl max-sm:h-[100dvh] max-sm:max-h-[100dvh] max-sm:w-full max-sm:rounded-none max-sm:border-0 sm:max-h-[92dvh]">
        <DialogHeader className="max-sm:pt-[max(1rem,env(safe-area-inset-top))]">
          <DialogTitle>{editing ? "Editar medicamento" : asCopy ? "Duplicar medicamento" : "Nuevo medicamento"}</DialogTitle>
        </DialogHeader>
        <form onSubmit={submit} noValidate className="flex min-h-0 flex-1 flex-col">
          <DialogBody className="space-y-5">
            {tried && errors.length > 0 && (
              <div ref={summaryRef} tabIndex={-1} role="alert" className="rounded-md bg-danger/10 px-3 py-2 text-xs text-danger">
                <p className="font-medium">Falta corregir esto para guardar:</p>
                <ul className="mt-1 list-disc pl-4">
                  {errors.map((e) => (
                    <li key={e}>{e}</li>
                  ))}
                </ul>
              </div>
            )}

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5 sm:col-span-2">
                <Label htmlFor="med-name">Nombre</Label>
                <Input
                  ref={nameRef}
                  id="med-name"
                  placeholder="Ej: Amoxicilina"
                  maxLength={120}
                  autoFocus
                  aria-invalid={Boolean(nameError)}
                  aria-describedby={nameError ? "med-name-error" : undefined}
                  className={nameError ? "border-danger" : undefined}
                  value={values.name}
                  onChange={(e) => set("name", e.target.value)}
                  onBlur={(e) => {
                    // No marcar error si el foco se va a Cancelar o a cerrar.
                    if (e.relatedTarget && !(e.relatedTarget as HTMLElement).matches("[data-cancel],[aria-label=Cerrar]")) setNameTouched(true);
                  }}
                />
                {nameError && (
                  <p id="med-name-error" className="text-xs text-danger">
                    {nameError}
                  </p>
                )}
              </div>
              <div className="space-y-1.5 sm:col-span-2">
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
                <Label htmlFor="med-dose">Dosis (opcional)</Label>
                <Input
                  id="med-dose"
                  placeholder="500 mg, 2, 5 ml…"
                  maxLength={100}
                  value={values.dose}
                  onChange={(e) => set("dose", e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="med-unit">Unidad (opcional)</Label>
                <Input
                  id="med-unit"
                  list="med-unit-hints"
                  placeholder={unitHints.join(", ")}
                  maxLength={40}
                  value={values.doseUnit}
                  onChange={(e) => set("doseUnit", e.target.value)}
                />
                <datalist id="med-unit-hints">
                  {[...new Set(["atomizaciones", "gotas", "aplicación", "lavado", ...unitHints])].map((u) => (
                    <option key={u} value={u} />
                  ))}
                </datalist>
              </div>
              {topical && (
                <>
                  <div className="space-y-1.5">
                    <Label htmlFor="med-zone">Zona del cuerpo (opcional)</Label>
                    <Input
                      id="med-zone"
                      placeholder="Cuero cabelludo, rostro, manos…"
                      maxLength={80}
                      value={values.bodyZone}
                      onChange={(e) => set("bodyZone", e.target.value)}
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="med-alt">Intercalar con otro producto (opcional)</Label>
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
                <Label htmlFor="med-how">Cómo se toma (opcional)</Label>
                <Input
                  id="med-how"
                  placeholder="Ej: 3 veces a la semana"
                  maxLength={200}
                  aria-describedby="med-how-help"
                  value={values.howToTake}
                  onChange={(e) => set("howToTake", e.target.value)}
                />
                <p id="med-how-help" className="text-xs text-text-3">
                  Solo para tenerlo presente: no cambia la pauta ni los recordatorios.
                </p>
              </div>
              <div className="space-y-1.5 sm:col-span-2">
                <Label htmlFor="med-instr">Indicaciones (opcional)</Label>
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
              <div>
                <h3 className="text-sm font-medium text-text">Pauta: cuándo tomarlo</h3>
                <p className="text-xs text-text-3">
                  Di cuánto dura cada fase; las fechas se calculan al pulsar “Iniciar ahora” y las siguientes se corren solas.
                </p>
              </div>
              {phases.map((p, i) => (
                <PhaseEditor
                  key={i}
                  phase={p}
                  index={i}
                  total={phases.length}
                  moments={moments}
                  isLast={i === phases.length - 1}
                  open={openPhase === i}
                  error={phaseError(i)}
                  onToggle={() => setOpenPhase((o) => (o === i ? -1 : i))}
                  onChange={(np) => setPhase(i, np)}
                  onMove={(dir) => movePhase(i, dir)}
                  onDuplicate={() => {
                    set("phases", [...phases.slice(0, i + 1), { ...p, days: p.days ?? 7, unit: p.days === null ? "days" : p.unit }, ...phases.slice(i + 1)]);
                    setOpenPhase(i + 1);
                  }}
                  onRemove={() => {
                    set("phases", phases.filter((_, j) => j !== i));
                    setOpenPhase((o) => Math.max(0, o > i || o === phases.length - 1 ? o - 1 : o));
                  }}
                />
              ))}
              <div className="flex flex-wrap items-center justify-between gap-2">
                <DropdownMenu modal={false}>
                  <DropdownMenuTrigger asChild>
                    <Button type="button" variant="outline" size="sm" disabled={values.phases.length >= 30}>
                      <Plus className="h-3.5 w-3.5" />
                      Agregar fase
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="start">
                    <DropdownMenuItem onSelect={() => addPhase(newPhase())}>Fase en blanco</DropdownMenuItem>
                    {PHASE_TEMPLATES.map((t) => (
                      <DropdownMenuItem key={t.name} onSelect={() => addPhase({ ...t.phase })}>
                        {t.name}
                      </DropdownMenuItem>
                    ))}
                  </DropdownMenuContent>
                </DropdownMenu>
                <p className={total !== null && total > 3650 ? "text-xs text-danger" : "text-xs text-text-2"}>
                  {total === null
                    ? "Sin fecha de fin: sigue hasta que lo desactives."
                    : total > 3650
                      ? "La pauta no puede durar más de 3650 días (10 años)."
                      : `Dura ${total} ${total === 1 ? "día" : "días"} en total.`}
                </p>
              </div>
              {total !== null && (
                <label className="flex min-h-10 items-center justify-between gap-3 text-sm text-text-2">
                  <span>Repetir la pauta completa al terminar</span>
                  <Switch checked={values.repeat} onCheckedChange={(v) => set("repeat", v)} />
                </label>
              )}
            </div>

            <div className="space-y-2">
              <h3 className="text-sm font-medium text-text">Más opciones</h3>

              <Disclosure
                title="Inicio automático"
                summary={dependsOn ? `Empieza después de ${dependsOn.name}` : "Lo inicio yo"}
                {...section("start")}
              >
                <p className="text-xs text-text-3">Si este depende de otro medicamento, elige cuál y arranca solo.</p>
                <div className="flex flex-wrap items-center gap-2">
                  <Select
                    value={values.startAfter ? String(values.startAfter.medicationId) : "none"}
                    onValueChange={(v) =>
                      set("startAfter", v === "none" ? null : { medicationId: Number(v), phase: null })
                    }
                  >
                    <SelectTrigger aria-label="Cuándo empieza" className="w-full sm:w-auto sm:min-w-52">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="none">Lo inicio yo</SelectItem>
                      {others
                        .filter((o) => !editing || o.id !== initial?.id)
                        .map((o) => (
                          <SelectItem key={o.id} value={String(o.id)}>
                            Después de {o.name}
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
                      <SelectTrigger aria-label="En qué momento" className="w-full sm:w-auto sm:min-w-48">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="end">cuando termine del todo</SelectItem>
                        {dependsOn.phases.map((p, i) => (
                          <SelectItem key={i} value={String(i)}>
                            cuando llegue a la fase {i + 1}
                            {p.label ? ` (${p.label})` : ""}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  )}
                </div>
              </Disclosure>

              <Disclosure
                title="Recomendaciones y restricciones"
                summary={values.warnings.length ? values.warnings.join(" · ") : "Ninguna"}
                {...section("warnings")}
              >
              <div className="space-y-2">
                <Label htmlFor="med-warning">Se muestran junto a cada toma</Label>
                <div className="flex gap-2">
                  <Input
                    id="med-warning"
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

              </Disclosure>

              <Disclosure
                title="Fórmula y existencias"
                summary={[
                  prescription ? `${prescription.doctor || "Fórmula"} · ${prescription.issuedDate}` : "Sin fórmula",
                  values.quantity !== null ? `entregado ${values.quantity}` : "sin llevar la cuenta",
                ].join(" · ")}
                {...section("stock")}
              >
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

              </Disclosure>

              <Disclosure
                title="Color, notas y pausa"
                summary={[colorName, values.notes.trim() ? "con notas" : null, values.pausedUntil ? `en pausa hasta ${values.pausedUntil}` : null, values.active ? null : "desactivado"]
                  .filter(Boolean)
                  .join(" · ")}
                {...section("other")}
              >
                <div className="space-y-1.5">
                  <Label>Color para reconocerlo</Label>
                  <div className="flex flex-wrap gap-2">
                    {COLORS.map((c) => (
                      <button
                        key={c}
                        type="button"
                        title={COLOR_LABEL[c]}
                        aria-label={COLOR_LABEL[c]}
                        aria-pressed={values.color === c}
                        onClick={() => set("color", c)}
                        className="h-8 w-8 rounded-full border-2 transition-transform aria-pressed:scale-110 aria-pressed:border-text"
                        style={{ backgroundColor: COLOR_HEX[c], borderColor: values.color === c ? undefined : "transparent" }}
                      />
                    ))}
                  </div>
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="med-notes">Notas (opcional)</Label>
                  <Textarea id="med-notes" rows={2} maxLength={2000} value={values.notes} onChange={(e) => set("notes", e.target.value)} />
                </div>
                <label className="flex min-h-10 items-center justify-between gap-3 text-sm text-text-2">
                  <span>Activo (si lo apagas, deja de aparecer en “Hoy”)</span>
                  <Switch checked={values.active} onCheckedChange={(v) => set("active", v)} />
                </label>
                <div className="space-y-1.5">
                  <Label htmlFor="med-pause">Pausar hasta (opcional)</Label>
                  <div className="flex items-center gap-1">
                    <Input id="med-pause" type="date" className="w-auto" value={values.pausedUntil} onChange={(e) => set("pausedUntil", e.target.value)} />
                    {values.pausedUntil && (
                      <Button type="button" variant="ghost" size="icon-sm" aria-label="Quitar pausa" onClick={() => set("pausedUntil", "")}>
                        <X className="h-3.5 w-3.5" />
                      </Button>
                    )}
                  </div>
                  <p className="text-xs text-text-3">Las tomas de esos días no se piden.</p>
                </div>
              </Disclosure>
            </div>
          </DialogBody>
          <DialogFooter>
            <Button type="button" variant="ghost" data-cancel onClick={() => onOpenChange(false)}>
              Cancelar
            </Button>
            <Button type="submit" disabled={saving}>
              {saving ? "Guardando…" : editing ? "Guardar cambios" : asCopy ? "Crear copia" : "Agregar medicamento"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
