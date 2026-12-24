"use client";

import * as React from "react";
import { FileText, Pencil, Plus, Trash2 } from "lucide-react";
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
  Input,
  Label,
  Textarea,
  toast,
} from "@/components/ui";
import { diffDays } from "./schedule";
import { prescriptionValidUntil } from "./alerts";
import { COLOR_HEX } from "./schedule";
import { errorText, todayKey, type Prescription } from "./types";
import { confirmAction } from "@/components/ui/confirm";

function PrescriptionDialog({
  open,
  initial,
  onOpenChange,
  onSaved,
}: {
  open: boolean;
  initial: Prescription | null;
  onOpenChange: (o: boolean) => void;
  onSaved: () => void;
}) {
  const [doctor, setDoctor] = React.useState("");
  const [center, setCenter] = React.useState("");
  const [issuedDate, setIssuedDate] = React.useState(todayKey());
  const [validDays, setValidDays] = React.useState("60");
  const [controlDate, setControlDate] = React.useState("");
  const [notes, setNotes] = React.useState("");
  const [saving, setSaving] = React.useState(false);

  React.useEffect(() => {
    if (!open) return;
    setDoctor(initial?.doctor ?? "");
    setCenter(initial?.center ?? "");
    setIssuedDate(initial?.issuedDate ?? todayKey());
    setValidDays(String(initial?.validDays ?? 60));
    setControlDate(initial?.controlDate ?? "");
    setNotes(initial?.notes ?? "");
  }, [open, initial]);

  const days = Number(validDays);
  const errors: string[] = [];
  if (!issuedDate) errors.push("Pon la fecha en que se expidió la fórmula.");
  if (!Number.isInteger(days) || days < 1 || days > 730) errors.push("La vigencia debe ser entre 1 y 730 días.");
  if (controlDate && issuedDate && controlDate < issuedDate) errors.push("El control no puede ser antes de la fecha de la fórmula.");

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (errors.length) return;
    setSaving(true);
    try {
      const body = { doctor: doctor.trim(), center: center.trim(), issuedDate, validDays: days, controlDate: controlDate || null, notes: notes.trim() };
      if (initial) await api.patch(`/medications/prescriptions/${initial.id}`, body);
      else await api.post("/medications/prescriptions", body);
      onOpenChange(false);
      onSaved();
    } catch (error) {
      toast({ variant: "destructive", title: "No se pudo guardar la fórmula", description: errorText(error) });
    } finally {
      setSaving(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>{initial ? "Editar fórmula" : "Nueva fórmula"}</DialogTitle>
        </DialogHeader>
        <form onSubmit={submit}>
          <DialogBody className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="rx-doctor">Médico</Label>
              <Input id="rx-doctor" maxLength={120} value={doctor} onChange={(e) => setDoctor(e.target.value)} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="rx-center">Centro</Label>
              <Input id="rx-center" maxLength={120} value={center} onChange={(e) => setCenter(e.target.value)} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="rx-date">Fecha de la fórmula</Label>
              <Input id="rx-date" type="date" value={issuedDate} onChange={(e) => setIssuedDate(e.target.value)} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="rx-valid">Vigencia (días)</Label>
              <Input id="rx-valid" type="number" inputMode="numeric" min={1} max={730} value={validDays} onChange={(e) => setValidDays(e.target.value)} />
            </div>
            <div className="space-y-1.5 sm:col-span-2">
              <Label htmlFor="rx-control">Fecha de control</Label>
              <Input id="rx-control" type="date" value={controlDate} onChange={(e) => setControlDate(e.target.value)} />
            </div>
            <div className="space-y-1.5 sm:col-span-2">
              <Label htmlFor="rx-notes">Notas</Label>
              <Textarea id="rx-notes" rows={2} maxLength={1000} value={notes} onChange={(e) => setNotes(e.target.value)} />
            </div>
            {errors.length > 0 && (
              <ul className="space-y-1 rounded-md bg-danger/10 px-3 py-2 text-xs text-danger sm:col-span-2">
                {errors.map((m) => (
                  <li key={m}>{m}</li>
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

export function PrescriptionsPanel({
  prescriptions,
  onChanged,
}: {
  prescriptions: Prescription[];
  onChanged: () => void;
}) {
  const [open, setOpen] = React.useState(false);
  const [editing, setEditing] = React.useState<Prescription | null>(null);
  const today = todayKey();

  async function remove(p: Prescription) {
    if (!(await confirmAction({ title: "¿Eliminar esta fórmula?", description: "Los medicamentos se quedan, solo pierden la fórmula.", confirmLabel: "Eliminar fórmula" }))) return;
    try {
      await api.delete(`/medications/prescriptions/${p.id}`);
      onChanged();
    } catch (e) {
      toast({ variant: "destructive", title: "No se pudo eliminar", description: errorText(e) });
    }
  }

  return (
    <section className="space-y-3">
      <div className="flex items-center justify-between">
        <h3 className="text-sm text-text">Fórmulas médicas</h3>
        <Button
          variant="outline"
          size="sm"
          onClick={() => {
            setEditing(null);
            setOpen(true);
          }}
        >
          <Plus className="h-3.5 w-3.5" />
          Fórmula
        </Button>
      </div>
      {prescriptions.length === 0 ? (
        <p className="text-xs text-text-3">
          Agrupa tus medicamentos bajo la fórmula del médico y te aviso cuando esté por vencer o se acerque el control.
        </p>
      ) : (
        <ul className="grid gap-2 sm:grid-cols-2">
          {prescriptions.map((p) => {
            const left = diffDays(prescriptionValidUntil(p), today);
            const control = p.controlDate ? diffDays(p.controlDate, today) : null;
            return (
              <li key={p.id} className="min-w-0 space-y-2 rounded-lg border border-border bg-surface p-3">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex min-w-0 items-center gap-2">
                    <FileText className="h-4 w-4 shrink-0 text-text-3" />
                    <div className="min-w-0">
                      <p className="truncate text-sm text-text">{p.doctor || "Fórmula"}</p>
                      <p className="truncate text-xs text-text-3">
                        {p.center ? `${p.center} · ` : ""}
                        {p.issuedDate}
                      </p>
                    </div>
                  </div>
                  <div className="flex shrink-0">
                    <Button
                      variant="ghost"
                      size="icon-sm"
                      aria-label="Editar fórmula"
                      onClick={() => {
                        setEditing(p);
                        setOpen(true);
                      }}
                    >
                      <Pencil className="h-3.5 w-3.5" />
                    </Button>
                    <Button variant="ghost" size="icon-sm" aria-label="Eliminar fórmula" onClick={() => void remove(p)}>
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  <Badge variant={left < 0 ? "danger" : left <= 7 ? "warning" : "neutral"}>
                    {left < 0 ? `Vencida hace ${-left} d` : `Vigente ${left} d más`}
                  </Badge>
                  {control !== null && (
                    <Badge variant={control < 0 ? "danger" : control <= 7 ? "warning" : "neutral"}>
                      {control < 0 ? `Control pasó hace ${-control} d` : control === 0 ? "Control hoy" : `Control en ${control} d`}
                    </Badge>
                  )}
                </div>
                {p.medications && p.medications.length > 0 && (
                  <ul className="flex flex-wrap gap-x-3 gap-y-1 text-xs text-text-2">
                    {p.medications.map((m) => (
                      <li key={m.id} className="flex items-center gap-1.5">
                        <span className="h-2 w-2 rounded-full" style={{ backgroundColor: COLOR_HEX[m.color] }} aria-hidden />
                        {m.name}
                      </li>
                    ))}
                  </ul>
                )}
              </li>
            );
          })}
        </ul>
      )}
      <PrescriptionDialog open={open} initial={editing} onOpenChange={setOpen} onSaved={onChanged} />
    </section>
  );
}
