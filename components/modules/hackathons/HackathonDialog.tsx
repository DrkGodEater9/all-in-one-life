"use client";

import * as React from "react";
import { api, ApiClientError } from "@/lib/api";
import {
  Button,
  Checkbox,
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
  Textarea,
  toast,
} from "@/components/ui";
import {
  DATES_CONFIDENCE,
  DATES_CONFIDENCE_LABEL,
  HACKATHON_STATUSES,
  HACKATHON_STATUS_LABEL,
  MODALITIES,
  MODALITY_LABEL,
  type DatesConfidence,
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
  | "finalsEndsAt";

const DATE_FIELDS: [DateKey, string][] = [
  ["appliedAt", "Te postulaste el"],
  ["signupOpensAt", "Abre inscripción"],
  ["signupClosesAt", "Cierra inscripción"],
  ["startsAt", "Inicio del evento"],
  ["endsAt", "Fin del evento"],
  ["submissionDueAt", "Entrega del proyecto"],
  ["finalsStartsAt", "Inicio de finales"],
  ["finalsEndsAt", "Fin de finales"],
];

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
  };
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

  React.useEffect(() => {
    if (open) setValues(toForm(initial));
  }, [open, initial]);

  const set = <K extends keyof FormValues>(key: K, value: FormValues[K]) =>
    setValues((v) => ({ ...v, [key]: value }));

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!values.name.trim()) return;
    setSaving(true);
    try {
      const body = {
        name: values.name.trim(),
        organizer: values.organizer.trim(),
        platform: values.platform.trim(),
        modality: values.modality,
        location: values.location.trim(),
        url: values.url.trim(),
        signupUrl: values.signupUrl.trim(),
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
        pending: values.pending
          .split("\n")
          .map((l) => l.trim())
          .filter(Boolean),
        notes: values.notes.trim(),
      };
      if (initial) await api.patch(`/hackathons/${initial.id}`, body);
      else await api.post("/hackathons", body);
      toast({ title: initial ? "Hackatón actualizado" : "Hackatón agregado" });
      onOpenChange(false);
      onSaved();
    } catch (error) {
      toast({
        variant: "destructive",
        title: "No se pudo guardar el hackatón",
        description: error instanceof ApiClientError ? error.message : "Inténtalo de nuevo",
      });
    } finally {
      setSaving(false);
    }
  }

  const field = (id: string, label: string, key: keyof FormValues, props: object = {}) => (
    <div className="space-y-1.5">
      <Label htmlFor={id}>{label}</Label>
      <Input
        id={id}
        value={values[key] as string}
        onChange={(e) => set(key, e.target.value as never)}
        {...props}
      />
    </div>
  );

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{initial ? "Editar hackatón" : "Nuevo hackatón"}</DialogTitle>
        </DialogHeader>
        <form onSubmit={submit}>
          <DialogBody className="space-y-4">
            {field("hk-name", "Nombre", "name", { maxLength: 200, autoFocus: true })}

            <div className="grid gap-4 sm:grid-cols-2">
              {field("hk-org", "Organizador", "organizer", { maxLength: 200 })}
              {field("hk-platform", "Plataforma", "platform", {
                maxLength: 80,
                placeholder: "Devpost, Luma, Kaggle…",
              })}
            </div>

            <div className="grid gap-4 sm:grid-cols-3">
              <div className="space-y-1.5">
                <Label>Estado</Label>
                <Select value={values.status} onValueChange={(v) => set("status", v as HackathonStatus)}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {HACKATHON_STATUSES.map((s) => (
                      <SelectItem key={s} value={s}>
                        {HACKATHON_STATUS_LABEL[s]}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label>Modalidad</Label>
                <Select value={values.modality} onValueChange={(v) => set("modality", v as Modality)}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {MODALITIES.map((m) => (
                      <SelectItem key={m} value={m}>
                        {MODALITY_LABEL[m]}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label>Confianza en las fechas</Label>
                <Select
                  value={values.datesConfidence}
                  onValueChange={(v) => set("datesConfidence", v as DatesConfidence)}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {DATES_CONFIDENCE.map((c) => (
                      <SelectItem key={c} value={c}>
                        {DATES_CONFIDENCE_LABEL[c]}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            <label className="flex items-center gap-2 text-sm text-text">
              <Checkbox
                checked={values.applied}
                onCheckedChange={(c) => set("applied", c === true)}
              />
              Ya me postulé / inscribí
            </label>

            {field("hk-location", "Lugar", "location", { maxLength: 200 })}

            <div className="grid gap-4 sm:grid-cols-2">
              {field("hk-url", "Página del evento", "url", { placeholder: "https://…" })}
              {field("hk-signup", "Enlace de inscripción", "signupUrl", { placeholder: "https://…" })}
            </div>

            <div>
              <p className="mb-2 text-xs text-text-2">Fechas (hora de Bogotá)</p>
              <div className="grid gap-4 sm:grid-cols-2">
                {DATE_FIELDS.map(([key, label]) => (
                  <div key={key} className="space-y-1.5">
                    <Label htmlFor={`hk-${key}`}>{label}</Label>
                    <Input
                      id={`hk-${key}`}
                      type="datetime-local"
                      value={values.dates[key]}
                      onChange={(e) =>
                        setValues((v) => ({ ...v, dates: { ...v.dates, [key]: e.target.value } }))
                      }
                    />
                  </div>
                ))}
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              {field("hk-team", "Tamaño de equipo", "teamSize", { maxLength: 200 })}
              {field("hk-theme", "Temática", "theme", { maxLength: 500 })}
              {field("hk-prizes", "Premios", "prizes", { maxLength: 500 })}
              {field("hk-elig", "Elegibilidad", "eligibility", { maxLength: 500 })}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="hk-answers">Respuestas enviadas</Label>
              <Textarea
                id="hk-answers"
                rows={2}
                maxLength={2000}
                value={values.answersSent}
                onChange={(e) => set("answersSent", e.target.value)}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="hk-pending">Pendientes (uno por línea)</Label>
              <Textarea
                id="hk-pending"
                rows={3}
                value={values.pending}
                onChange={(e) => set("pending", e.target.value)}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="hk-notes">Notas</Label>
              <Textarea
                id="hk-notes"
                rows={3}
                maxLength={5000}
                value={values.notes}
                onChange={(e) => set("notes", e.target.value)}
              />
            </div>
          </DialogBody>
          <DialogFooter>
            <Button type="submit" disabled={saving || !values.name.trim()}>
              {saving ? "Guardando…" : "Guardar"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
