"use client";

import * as React from "react";
import { MoreVertical, Pencil, Plus, Trash2 } from "lucide-react";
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
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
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
import { shortDate } from "./format";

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
  // Los errores aparecen al intentar guardar, junto a su campo.
  const [tried, setTried] = React.useState(false);

  React.useEffect(() => {
    if (!open) return;
    setTried(false);
    setDoctor(initial?.doctor ?? "");
    setCenter(initial?.center ?? "");
    setIssuedDate(initial?.issuedDate ?? todayKey());
    setValidDays(String(initial?.validDays ?? 60));
    setControlDate(initial?.controlDate ?? "");
    setNotes(initial?.notes ?? "");
  }, [open, initial]);

  const days = Number(validDays);
  const errors = {
    date: !issuedDate ? "Pon la fecha en que se expidió la fórmula." : null,
    valid: !Number.isInteger(days) || days < 1 || days > 730 ? "La vigencia debe ser entre 1 y 730 días." : null,
    control: controlDate && issuedDate && controlDate < issuedDate ? "El control no puede ser antes de la fecha de la fórmula." : null,
  };
  const invalid = Object.values(errors).some(Boolean);
  const fieldError = (msg: string | null) => (tried && msg ? <p role="alert" className="text-xs text-danger">{msg}</p> : null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setTried(true);
    if (invalid) return;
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
        <form onSubmit={submit} noValidate className="flex min-h-0 flex-1 flex-col">
          <DialogBody className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="rx-doctor">Médico (opcional)</Label>
              <Input id="rx-doctor" maxLength={120} value={doctor} onChange={(e) => setDoctor(e.target.value)} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="rx-center">Centro (opcional)</Label>
              <Input id="rx-center" maxLength={120} value={center} onChange={(e) => setCenter(e.target.value)} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="rx-date">Fecha de la fórmula</Label>
              <Input id="rx-date" type="date" value={issuedDate} onChange={(e) => setIssuedDate(e.target.value)} />
              {fieldError(errors.date)}
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="rx-valid">Vigencia (días)</Label>
              <Input id="rx-valid" type="number" inputMode="numeric" min={1} max={730} value={validDays} onChange={(e) => setValidDays(e.target.value)} />
              {fieldError(errors.valid)}
            </div>
            <div className="space-y-1.5 sm:col-span-2">
              <Label htmlFor="rx-control">Fecha de control (opcional)</Label>
              <Input id="rx-control" type="date" value={controlDate} onChange={(e) => setControlDate(e.target.value)} />
              {fieldError(errors.control)}
            </div>
            <div className="space-y-1.5 sm:col-span-2">
              <Label htmlFor="rx-notes">Notas (opcional)</Label>
              <Textarea id="rx-notes" rows={2} maxLength={1000} value={notes} onChange={(e) => setNotes(e.target.value)} />
            </div>
          </DialogBody>
          <DialogFooter>
            <Button type="button" variant="ghost" onClick={() => onOpenChange(false)}>
              Cancelar
            </Button>
            <Button type="submit" disabled={saving}>
              {saving ? "Guardando…" : initial ? "Guardar cambios" : "Agregar fórmula"}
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
    <section className="space-y-2">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-sm text-text">Fórmulas médicas</h2>
        <Button
          variant="ghost"
          size="sm"
          onClick={() => {
            setEditing(null);
            setOpen(true);
          }}
        >
          <Plus className="h-3.5 w-3.5" />
          Nueva fórmula
        </Button>
      </div>
      {prescriptions.length === 0 ? (
        <p className="rounded-lg border border-dashed border-border p-3 text-xs text-text-3">
          Agrupa tus medicamentos bajo la fórmula del médico y te aviso cuando esté por vencer o se acerque el control.
        </p>
      ) : (
        <ul className="divide-y divide-border rounded-lg border border-border bg-surface">
          {prescriptions.map((p) => {
            const left = diffDays(prescriptionValidUntil(p), today);
            const control = p.controlDate ? diffDays(p.controlDate, today) : null;
            const name = p.doctor || "Fórmula";
            return (
              <li key={p.id} className="min-w-0 space-y-1.5 p-3">
                <div className="flex items-start gap-2">
                  <div className="min-w-0 flex-1">
                    <p className="break-words text-sm text-text">{name}</p>
                    <p className="break-words text-xs text-text-3">
                      {p.center ? `${p.center} · ` : ""}
                      expedida {shortDate(p.issuedDate, today)}
                    </p>
                  </div>
                  <DropdownMenu modal={false}>
                    <DropdownMenuTrigger asChild>
                      <Button variant="ghost" size="icon-sm" aria-label={`Opciones de la fórmula ${name}`}>
                        <MoreVertical className="h-4 w-4" />
                      </Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end">
                      <DropdownMenuItem
                        onSelect={() => {
                          setEditing(p);
                          setOpen(true);
                        }}
                      >
                        <Pencil />
                        Editar
                      </DropdownMenuItem>
                      <DropdownMenuItem className="text-danger [&_svg]:text-danger" onSelect={() => void remove(p)}>
                        <Trash2 />
                        Eliminar
                      </DropdownMenuItem>
                    </DropdownMenuContent>
                  </DropdownMenu>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  <Badge variant={left < 0 ? "danger" : left <= 7 ? "warning" : "neutral"}>
                    {left < 0 ? `Venció hace ${-left} ${left === -1 ? "día" : "días"}` : left === 0 ? "Vence hoy" : `Vence en ${left} ${left === 1 ? "día" : "días"}`}
                  </Badge>
                  {control !== null && (
                    <Badge variant={control < 0 ? "danger" : control <= 7 ? "warning" : "neutral"}>
                      {control < 0
                        ? `Control pasó hace ${-control} ${control === -1 ? "día" : "días"}`
                        : control === 0
                          ? "Control hoy"
                          : `Control en ${control} ${control === 1 ? "día" : "días"}`}
                    </Badge>
                  )}
                </div>
                {p.medications && p.medications.length > 0 && (
                  <ul className="flex flex-wrap gap-x-3 gap-y-1 text-xs text-text-2">
                    {p.medications.map((m) => (
                      <li key={m.id} className="flex min-w-0 items-start gap-1.5">
                        <span className="mt-1 h-2 w-2 shrink-0 rounded-full" style={{ backgroundColor: COLOR_HEX[m.color] }} aria-hidden />
                        <span className="min-w-0 break-words">{m.name}</span>
                      </li>
                    ))}
                  </ul>
                )}
                {p.notes && <p className="whitespace-pre-wrap break-words text-xs text-text-3">{p.notes}</p>}
              </li>
            );
          })}
        </ul>
      )}
      <PrescriptionDialog open={open} initial={editing} onOpenChange={setOpen} onSaved={onChanged} />
    </section>
  );
}
