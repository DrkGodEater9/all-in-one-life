"use client";

import * as React from "react";
import { ChevronDown } from "lucide-react";
import { api, ApiClientError } from "@/lib/api";
import {
  Button,
  Checkbox,
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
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
  Textarea,
  toast,
} from "@/components/ui";
import { cn } from "@/lib/utils";
import {
  DATES_CONFIDENCE,
  DATES_CONFIDENCE_LABEL,
  HACKATHON_RESULTS,
  HACKATHON_RESULT_LABEL,
  HACKATHON_STATUSES,
  HACKATHON_STATUS_LABEL,
  MODALITIES,
  MODALITY_LABEL,
  type DatesConfidence,
  type HackathonResult,
  type HackathonStatus,
  type Modality,
} from "./constants";
import type { Hackathon } from "./types";
import { fromLocalInput, toLocalInput } from "./utils";

type DateKey =
  | "appliedAt"
  | "signupOpensAt"
  | "signupClosesAt"
  | "startsAt"
  | "endsAt"
  | "submissionDueAt"
  | "finalsStartsAt"
  | "finalsEndsAt"
  | "resultsAt";

const DATE_FIELDS: [DateKey, string][] = [
  ["appliedAt", "Te inscribiste el"],
  ["signupOpensAt", "Abre inscripción"],
  ["signupClosesAt", "Cierra inscripción"],
  ["startsAt", "Inicio del evento"],
  ["endsAt", "Fin del evento"],
  ["submissionDueAt", "Entrega del proyecto"],
  ["finalsStartsAt", "Inicio de finales"],
  ["finalsEndsAt", "Fin de finales"],
  ["resultsAt", "Fecha de resultados"],
];

/** El Select no admite valor vacío: "none" es "todavía sin registrar". */
const NO_RESULT = "none";

interface FormValues {
  name: string;
  organizer: string;
  platform: string;
  modality: Modality;
  location: string;
  url: string;
  signupUrl: string;
  status: HackathonStatus;
  applied: boolean;
  datesConfidence: DatesConfidence;
  dates: Record<DateKey, string>;
  teamSize: string;
  theme: string;
  prizes: string;
  eligibility: string;
  answersSent: string;
  pending: string;
  notes: string;
  result: HackathonResult | typeof NO_RESULT;
  projectUrl: string;
  repoUrl: string;
  demoUrl: string;
  teammates: string;
  learnings: string;
}

function toForm(h: Hackathon | null): FormValues {
  const dates = Object.fromEntries(
    DATE_FIELDS.map(([k]) => [k, toLocalInput(h?.[k] ?? null)])
  ) as Record<DateKey, string>;
  return {
    name: h?.name ?? "",
    organizer: h?.organizer ?? "",
    platform: h?.platform ?? "",
    modality: h?.modality ?? "online",
    location: h?.location ?? "",
    url: h?.url ?? "",
    signupUrl: h?.signupUrl ?? "",
    status: h?.status ?? "aun_no_abre",
    applied: h?.applied ?? false,
    datesConfidence: h?.datesConfidence ?? "confirmada",
    dates,
    teamSize: h?.teamSize ?? "",
    theme: h?.theme ?? "",
    prizes: h?.prizes ?? "",
    eligibility: h?.eligibility ?? "",
    answersSent: h?.answersSent ?? "",
    pending: (h?.pending ?? []).join("\n"),
    notes: h?.notes ?? "",
    result: h?.result ?? NO_RESULT,
    projectUrl: h?.projectUrl ?? "",
    repoUrl: h?.repoUrl ?? "",
    demoUrl: h?.demoUrl ?? "",
    teammates: h?.teammates ?? "",
    learnings: h?.learnings ?? "",
  };
}

type ErrorKey = "name" | "url" | "signupUrl" | "pending" | "projectUrl" | "repoUrl" | "demoUrl";

const WORK_URLS: ErrorKey[] = ["projectUrl", "repoUrl", "demoUrl"];

const ERROR_FIELD: Record<ErrorKey, string> = {
  name: "hk-name",
  url: "hk-url",
  signupUrl: "hk-signup",
  pending: "hk-pending",
  projectUrl: "hk-project",
  repoUrl: "hk-repo",
  demoUrl: "hk-demo",
};

/** "devpost.com/x" → "https://devpost.com/x"; lo demás se deja como está. */
function withScheme(value: string): string {
  const v = value.trim();
  return /^[\w-]+(\.[\w-]+)*\.[a-z]{2,}([/?#]\S*)?$/i.test(v) ? `https://${v}` : v;
}

function urlError(value: string): string | undefined {
  const v = withScheme(value);
  if (!v) return undefined;
  try {
    new URL(v);
    return undefined;
  } catch {
    return "Escribe un enlace completo, como https://ejemplo.com";
  }
}

const splitLines = (value: string) =>
  value
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean);

function validate(v: FormValues): Partial<Record<ErrorKey, string>> {
  const lines = splitLines(v.pending);
  const errors: Partial<Record<ErrorKey, string>> = {
    name: v.name.trim() ? undefined : "Escribe el nombre del hackatón",
    url: urlError(v.url),
    signupUrl: urlError(v.signupUrl),
    projectUrl: urlError(v.projectUrl),
    repoUrl: urlError(v.repoUrl),
    demoUrl: urlError(v.demoUrl),
    pending:
      lines.length > 50
        ? `Máximo 50 pendientes (hay ${lines.length})`
        : lines.some((l) => l.length > 300)
          ? "Cada pendiente admite hasta 300 caracteres"
          : undefined,
  };
  return errors;
}

const hasFinals = (v: FormValues) => Boolean(v.dates.finalsStartsAt || v.dates.finalsEndsAt);

const hasExtras = (v: FormValues) =>
  [v.signupUrl, v.teamSize, v.theme, v.prizes, v.eligibility, v.answersSent, v.notes].some(Boolean);

const hasWork = (v: FormValues) =>
  v.status === "finalizado" ||
  [v.projectUrl, v.repoUrl, v.demoUrl, v.teammates, v.learnings].some(Boolean);

function Field({
  id,
  label,
  error,
  children,
}: {
  id: string;
  label: React.ReactNode;
  error?: string;
  children: React.ReactNode;
}) {
  return (
    <div className="min-w-0 space-y-1.5">
      <Label htmlFor={id}>{label}</Label>
      {children}
      {error ? (
        <p id={`${id}-error`} className="text-xs text-danger">
          {error}
        </p>
      ) : null}
    </div>
  );
}

/** Bloque plegable para lo que casi nunca se llena. */
function Section({
  title,
  open,
  onToggle,
  children,
}: {
  title: string;
  open: boolean;
  onToggle: () => void;
  children: React.ReactNode;
}) {
  return (
    <div>
      <Button type="button" variant="ghost" size="sm" onClick={onToggle} aria-expanded={open}>
        <ChevronDown className={cn("transition-transform", open && "rotate-180")} />
        {title}
      </Button>
      {open ? <div className="mt-3 space-y-4">{children}</div> : null}
    </div>
  );
}

export function HackathonDialog({
  open,
  initial,
  onOpenChange,
  onSaved,
}: {
  open: boolean;
  initial: Hackathon | null;
  onOpenChange: (open: boolean) => void;
  onSaved: () => void;
}) {
  const [values, setValues] = React.useState<FormValues>(toForm(null));
  const [saving, setSaving] = React.useState(false);
  const [errors, setErrors] = React.useState<Partial<Record<ErrorKey, string>>>({});
  const [saveError, setSaveError] = React.useState<string | null>(null);
  const [showFinals, setShowFinals] = React.useState(false);
  const [showExtras, setShowExtras] = React.useState(false);
  const [showWork, setShowWork] = React.useState(false);

  React.useEffect(() => {
    if (!open) return;
    const next = toForm(initial);
    setValues(next);
    setErrors({});
    setSaveError(null);
    setShowFinals(hasFinals(next));
    setShowExtras(hasExtras(next));
    setShowWork(hasWork(next));
  }, [open, initial]);

  const set = <K extends keyof FormValues>(key: K, value: FormValues[K]) => {
    setValues((v) => ({ ...v, [key]: value }));
    setErrors((e) => (e[key as ErrorKey] ? { ...e, [key]: undefined } : e));
  };

  const check = (key: ErrorKey) => setErrors((e) => ({ ...e, [key]: validate(values)[key] }));

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const found = validate(values);
    setErrors(found);
    const first = (Object.keys(ERROR_FIELD) as ErrorKey[]).find((k) => found[k]);
    if (first) {
      if (first === "signupUrl") setShowExtras(true);
      if (WORK_URLS.includes(first)) setShowWork(true);
      // Espera a que la sección plegada exista antes de enfocar.
      setTimeout(() => document.getElementById(ERROR_FIELD[first])?.focus(), 0);
      return;
    }
    setSaving(true);
    setSaveError(null);
    try {
      const body = {
        name: values.name.trim(),
        organizer: values.organizer.trim(),
        platform: values.platform.trim(),
        modality: values.modality,
        location: values.location.trim(),
        url: withScheme(values.url),
        signupUrl: withScheme(values.signupUrl),
        status: values.status,
        applied: values.applied,
        datesConfidence: values.datesConfidence,
        ...Object.fromEntries(
          DATE_FIELDS.map(([k]) => [k, fromLocalInput(values.dates[k])])
        ),
        teamSize: values.teamSize.trim(),
        theme: values.theme.trim(),
        prizes: values.prizes.trim(),
        eligibility: values.eligibility.trim(),
        answersSent: values.answersSent.trim(),
        pending: splitLines(values.pending),
        notes: values.notes.trim(),
        result: values.result === NO_RESULT ? null : values.result,
        projectUrl: withScheme(values.projectUrl),
        repoUrl: withScheme(values.repoUrl),
        demoUrl: withScheme(values.demoUrl),
        teammates: values.teammates.trim(),
        learnings: values.learnings.trim(),
      };
      if (initial) await api.patch(`/hackathons/${initial.id}`, body);
      else await api.post("/hackathons", body);
      toast({ title: initial ? "Hackatón actualizado" : "Hackatón agregado" });
      onOpenChange(false);
      onSaved();
    } catch (error) {
      const message = error instanceof ApiClientError ? error.message : "Inténtalo de nuevo";
      setSaveError(message);
      toast({ variant: "destructive", title: "No se pudo guardar el hackatón", description: message });
    } finally {
      setSaving(false);
    }
  }

  const invalid = (key: ErrorKey) => ({
    "aria-invalid": errors[key] ? true : undefined,
    "aria-describedby": errors[key] ? `${ERROR_FIELD[key]}-error` : undefined,
    onBlur: () => check(key),
  });

  const field = (id: string, label: string, key: keyof FormValues, props: object = {}) => (
    <Field id={id} label={label} error={errors[key as ErrorKey]}>
      <Input
        id={id}
        value={values[key] as string}
        onChange={(e) => set(key, e.target.value as never)}
        {...props}
      />
    </Field>
  );

  const dateField = (key: DateKey) => {
    const label = DATE_FIELDS.find(([k]) => k === key)![1];
    return (
      <Field key={key} id={`hk-${key}`} label={label}>
        <Input
          id={`hk-${key}`}
          type="datetime-local"
          value={values.dates[key]}
          onChange={(e) => setValues((v) => ({ ...v, dates: { ...v.dates, [key]: e.target.value } }))}
        />
      </Field>
    );
  };

  const select = <T extends string>(
    id: string,
    label: string,
    value: T,
    onChange: (v: T) => void,
    options: readonly T[],
    labels: Record<T, string>
  ) => (
    <Field id={id} label={label}>
      <Select value={value} onValueChange={(v) => onChange(v as T)}>
        <SelectTrigger id={id}>
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {options.map((o) => (
            <SelectItem key={o} value={o}>
              {labels[o]}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </Field>
  );

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>{initial ? "Editar hackatón" : "Nuevo hackatón"}</DialogTitle>
          <DialogDescription>Solo el nombre es obligatorio. Lo demás puedes completarlo después.</DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} noValidate className="flex min-h-0 flex-1 flex-col">
          <DialogBody className="relative space-y-6">
            <div className="space-y-4">
              {field("hk-name", "Nombre (obligatorio)", "name", {
                maxLength: 200,
                autoFocus: true,
                required: true,
                ...invalid("name"),
              })}
              {field("hk-url", "Página del evento", "url", {
                type: "url",
                inputMode: "url",
                maxLength: 500,
                placeholder: "https://…",
                ...invalid("url"),
              })}
              <div className="grid gap-4 sm:grid-cols-2">
                {field("hk-org", "Organizador", "organizer", { maxLength: 200 })}
                {field("hk-platform", "Plataforma", "platform", {
                  maxLength: 80,
                  placeholder: "Devpost, Luma, Kaggle…",
                })}
                {select("hk-status", "Estado", values.status, (v) => {
                  set("status", v);
                  if (v === "finalizado") setShowWork(true);
                }, HACKATHON_STATUSES, HACKATHON_STATUS_LABEL)}
                {select("hk-modality", "Modalidad", values.modality, (v) => set("modality", v), MODALITIES, MODALITY_LABEL)}
                {values.status === "finalizado"
                  ? select<FormValues["result"]>(
                      "hk-result",
                      "Resultado",
                      values.result,
                      (v) => set("result", v),
                      [NO_RESULT, ...HACKATHON_RESULTS],
                      { [NO_RESULT]: "Sin registrar", ...HACKATHON_RESULT_LABEL }
                    )
                  : null}
              </div>
              {field("hk-location", "Lugar", "location", { maxLength: 200 })}
              <label className="flex min-h-10 items-center gap-2 text-sm text-text">
                <Checkbox checked={values.applied} onCheckedChange={(c) => set("applied", c === true)} />
                Ya me inscribí
              </label>
              {values.applied || values.dates.appliedAt ? (
                <div className="sm:max-w-xs">{dateField("appliedAt")}</div>
              ) : null}
            </div>

            <fieldset className="space-y-4">
              <legend className="mb-1 text-sm font-medium text-text">Fechas</legend>
              <p className="text-xs text-text-2">En hora de Bogotá. Deja vacías las que no conozcas.</p>
              <div className="grid gap-4 sm:grid-cols-2">
                {(["signupOpensAt", "signupClosesAt", "startsAt", "endsAt", "submissionDueAt", "resultsAt"] as const).map(dateField)}
                {select(
                  "hk-confidence",
                  "¿Qué tan seguras son?",
                  values.datesConfidence,
                  (v) => set("datesConfidence", v),
                  DATES_CONFIDENCE,
                  DATES_CONFIDENCE_LABEL
                )}
              </div>
              <Section title="Fechas de la final" open={showFinals} onToggle={() => setShowFinals((v) => !v)}>
                <div className="grid gap-4 sm:grid-cols-2">
                  {(["finalsStartsAt", "finalsEndsAt"] as const).map(dateField)}
                </div>
              </Section>
            </fieldset>

            <Field id="hk-pending" label="Pendientes (uno por línea)" error={errors.pending}>
              <Textarea
                id="hk-pending"
                rows={3}
                value={values.pending}
                onChange={(e) => set("pending", e.target.value)}
                {...invalid("pending")}
              />
            </Field>

            <Section title="Lo que hice (opcional)" open={showWork} onToggle={() => setShowWork((v) => !v)}>
              {(
                [
                  ["projectUrl", "Enlace al proyecto"],
                  ["repoUrl", "Enlace al repositorio"],
                  ["demoUrl", "Enlace a la demo"],
                ] as const
              ).map(([key, label]) => (
                <React.Fragment key={key}>
                  {field(ERROR_FIELD[key], label, key, {
                    type: "url",
                    inputMode: "url",
                    maxLength: 500,
                    placeholder: "https://…",
                    ...invalid(key),
                  })}
                </React.Fragment>
              ))}
              {field("hk-teammates", "Con quién participé", "teammates", { maxLength: 500 })}
              <Field id="hk-learnings" label="Qué aprendí">
                <Textarea
                  id="hk-learnings"
                  rows={3}
                  maxLength={5000}
                  value={values.learnings}
                  onChange={(e) => set("learnings", e.target.value)}
                />
              </Field>
            </Section>

            <Section title="Más detalles (opcional)" open={showExtras} onToggle={() => setShowExtras((v) => !v)}>
              {field("hk-signup", "Enlace de inscripción", "signupUrl", {
                type: "url",
                inputMode: "url",
                maxLength: 500,
                placeholder: "https://…",
                ...invalid("signupUrl"),
              })}
              <div className="grid gap-4 sm:grid-cols-2">
                {field("hk-team", "Tamaño de equipo", "teamSize", { maxLength: 200 })}
                {field("hk-theme", "Temática", "theme", { maxLength: 500 })}
                {field("hk-prizes", "Premios", "prizes", { maxLength: 500 })}
                {field("hk-elig", "Quién puede participar", "eligibility", { maxLength: 500 })}
              </div>
              <Field id="hk-answers" label="Respuestas enviadas">
                <Textarea
                  id="hk-answers"
                  rows={2}
                  maxLength={2000}
                  value={values.answersSent}
                  onChange={(e) => set("answersSent", e.target.value)}
                />
              </Field>
              <Field id="hk-notes" label="Notas">
                <Textarea
                  id="hk-notes"
                  rows={3}
                  maxLength={5000}
                  value={values.notes}
                  onChange={(e) => set("notes", e.target.value)}
                />
              </Field>
            </Section>
          </DialogBody>
          {saveError ? (
            <p role="alert" className="px-5 py-2 text-xs text-danger">
              No se pudo guardar: {saveError}. Lo que escribiste sigue aquí.
            </p>
          ) : null}
          <DialogFooter>
            <Button type="button" variant="ghost" onClick={() => onOpenChange(false)}>
              Cancelar
            </Button>
            <Button type="submit" disabled={saving}>
              {saving ? "Guardando…" : initial ? "Guardar cambios" : "Agregar hackatón"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
