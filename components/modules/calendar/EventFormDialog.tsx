"use client";

import * as React from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Bell, Check, ChevronDown, Plus, X } from "lucide-react";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "@/components/ui/use-toast";
import { api } from "@/lib/api";
import { cn } from "@/lib/utils";

import {
  CATEGORY_LIST,
  EVENT_CATEGORIES,
  FREQUENCY_LABEL,
  RECURRENCE_FREQUENCIES,
  REMINDER_PRESETS,
  reminderText,
  type RemindType,
} from "./constants";
import type { CreateEventResponse, EditableEvent } from "./types";

const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;
/** Mismo tope que valida la API al crear. */
const MAX_REMINDERS = 10;
const INTERVAL_UNIT = { daily: "días", weekly: "semanas", monthly: "meses" } as const;

const formSchema = z
  .object({
    title: z.string().trim().min(1, "El título es obligatorio").max(200),
    date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Fecha inválida"),
    time: z.string().regex(TIME_RE, "Hora inválida (HH:mm)"),
    category: z.enum(EVENT_CATEGORIES),
    location: z.string().max(200).optional(),
    meetingLink: z.string().max(500).optional(),
    notes: z.string().max(1000).optional(),
    recurring: z.boolean(),
    frequency: z.enum(RECURRENCE_FREQUENCIES),
    intervalN: z.string().regex(/^\d{1,2}$/, "Intervalo inválido"),
    endsOn: z.string().optional(),
  })
  .superRefine((values, ctx) => {
    if (values.meetingLink && values.meetingLink.trim()) {
      try {
        new URL(values.meetingLink.trim());
      } catch {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["meetingLink"],
          message: "El link debe ser una URL válida",
        });
      }
    }
    if (values.recurring) {
      const n = Number(values.intervalN);
      if (!Number.isInteger(n) || n < 1 || n > 52) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["intervalN"],
          message: "Entre 1 y 52",
        });
      }
      if (values.endsOn && values.endsOn < values.date) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["endsOn"],
          message: "La fecha fin no puede ser anterior al inicio",
        });
      }
    }
  });

type FormValues = z.infer<typeof formSchema>;

interface ReminderDraft {
  /** Presente solo si ya existe en la base (modo edición). */
  id?: number;
  remindType: RemindType;
  remindTime: string;
  daysBefore: number;
}

interface EventFormDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** `null` = crear. */
  event: EditableEvent | null;
  defaultDate: string;
  onSaved: () => void;
}

/** Error junto a su campo; `id` para enlazarlo con `aria-describedby`. */
function FieldError({ id, message }: { id: string; message?: string }) {
  return message ? (
    <p id={id} role="alert" className="text-xs text-danger">
      {message}
    </p>
  ) : null;
}

function invalid(id: string, message?: string) {
  return message ? { "aria-invalid": true, "aria-describedby": id } : {};
}

function emptyValues(date: string): FormValues {
  return {
    title: "",
    date,
    time: "09:00",
    category: "personal",
    location: "",
    meetingLink: "",
    notes: "",
    recurring: false,
    frequency: "weekly",
    intervalN: "1",
    endsOn: "",
  };
}

export function EventFormDialog({
  open,
  onOpenChange,
  event,
  defaultDate,
  onSaved,
}: EventFormDialogProps) {
  const isEdit = event !== null;
  const [reminders, setReminders] = React.useState<ReminderDraft[]>([]);
  const [removedReminderIds, setRemovedReminderIds] = React.useState<number[]>([]);
  const [customTime, setCustomTime] = React.useState("08:00");
  const [customDaysBefore, setCustomDaysBefore] = React.useState("0");
  const [customOpen, setCustomOpen] = React.useState(false);
  const [customError, setCustomError] = React.useState("");
  const [detailsOpen, setDetailsOpen] = React.useState(false);

  const {
    register,
    handleSubmit,
    reset,
    setValue,
    watch,
    formState: { errors, isSubmitting },
  } = useForm<FormValues>({
    resolver: zodResolver(formSchema),
    defaultValues: emptyValues(defaultDate),
  });

  // Rellena el formulario cada vez que se abre (crear o editar).
  React.useEffect(() => {
    if (!open) return;
    if (event) {
      reset({
        title: event.title,
        date: event.date,
        time: event.time,
        category: event.category,
        location: event.location ?? "",
        meetingLink: event.meetingLink ?? "",
        notes: event.notes ?? "",
        recurring: false,
        frequency: "weekly",
        intervalN: "1",
        endsOn: "",
      });
      setReminders(event.reminders.map((r) => ({ ...r })));
    } else {
      reset(emptyValues(defaultDate));
      setReminders([]);
    }
    setRemovedReminderIds([]);
    setCustomOpen(false);
    setCustomError("");
    setDetailsOpen(Boolean(event?.location || event?.meetingLink || event?.notes));
  }, [open, event, defaultDate, reset]);

  const recurring = watch("recurring");
  const category = watch("category");
  const frequency = watch("frequency");
  const showDetails = detailsOpen || Boolean(errors.location || errors.meetingLink || errors.notes);
  const full = reminders.length >= MAX_REMINDERS;

  function addReminder(draft: ReminderDraft) {
    setReminders((current) => {
      const exists = current.some(
        (r) => r.remindType === draft.remindType && r.remindTime === draft.remindTime && r.daysBefore === draft.daysBefore
      );
      return exists ? current : [...current, draft];
    });
  }

  function removeReminder(index: number) {
    setReminders((current) => {
      const target = current[index];
      if (target?.id) setRemovedReminderIds((ids) => [...ids, target.id as number]);
      return current.filter((_, i) => i !== index);
    });
  }

  function addCustomReminder() {
    const days = customDaysBefore === "" ? Number.NaN : Number(customDaysBefore);
    if (!TIME_RE.test(customTime) || !Number.isInteger(days) || days < 0 || days > 365) {
      setCustomError("Elige una hora y entre 0 y 365 días antes.");
      return;
    }
    setCustomError("");
    addReminder({ remindType: "custom", remindTime: customTime, daysBefore: days });
  }

  const onSubmit = handleSubmit(async (values) => {
    const payload = {
      title: values.title.trim(),
      date: values.date,
      time: values.time,
      category: values.category,
      location: values.location?.trim() || null,
      meetingLink: values.meetingLink?.trim() || null,
      notes: values.notes?.trim() || null,
    };

    try {
      if (isEdit && event) {
        await api.put(`/calendar/events/${event.id}`, payload);

        await Promise.all(removedReminderIds.map((id) => api.delete(`/calendar/reminders/${id}`)));
        await Promise.all(
          reminders
            .filter((r) => !r.id)
            .map((r) =>
              api.post(`/calendar/events/${event.id}/reminders`, {
                remindType: r.remindType,
                remindTime: r.remindTime,
                daysBefore: r.daysBefore,
              })
            )
        );

        toast({ title: "Evento actualizado" });
      } else {
        const result = await api.post<CreateEventResponse>("/calendar/events", {
          ...payload,
          recurrence: values.recurring
            ? {
                frequency: values.frequency,
                intervalN: Number(values.intervalN),
                endsOn: values.endsOn || null,
              }
            : null,
          reminders: reminders.map((r) => ({
            remindType: r.remindType,
            remindTime: r.remindTime,
            daysBefore: r.daysBefore,
          })),
        });

        toast({
          title: "Evento creado",
          description:
            result.occurrences > 1 ? `Se agendaron ${result.occurrences} eventos de la serie.` : undefined,
        });
      }

      onOpenChange(false);
      onSaved();
    } catch (error) {
      toast({
        variant: "destructive",
        title: isEdit ? "No se pudo actualizar" : "No se pudo crear el evento",
        description: error instanceof Error ? error.message : undefined,
      });
    }
  });

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg" {...(event?.recurrenceId ? {} : { "aria-describedby": undefined })}>
        <DialogHeader>
          <DialogTitle>{isEdit ? "Editar evento" : "Nuevo evento"}</DialogTitle>
          {event?.recurrenceId ? (
            <DialogDescription>
              Se repite: los cambios aplican solo a este día. Para cambiar la repetición, elimina la serie
              y créala de nuevo.
            </DialogDescription>
          ) : null}
        </DialogHeader>

        {/* Columna flexible: el cuerpo se desplaza y los botones quedan siempre a mano. */}
        <form onSubmit={onSubmit} noValidate className="flex min-h-0 flex-1 flex-col">
          <DialogBody className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="event-title">Título</Label>
              <Input
                id="event-title"
                placeholder="Cita con el cardiólogo"
                {...invalid("event-title-error", errors.title?.message)}
                {...register("title")}
              />
              <FieldError id="event-title-error" message={errors.title?.message} />
            </div>

            <div className="grid grid-cols-[minmax(0,3fr)_minmax(0,2fr)] gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="event-date">Fecha</Label>
                <Input
                  id="event-date"
                  type="date"
                  {...invalid("event-date-error", errors.date?.message)}
                  {...register("date")}
                />
                <FieldError id="event-date-error" message={errors.date?.message} />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="event-time">Hora</Label>
                <Input
                  id="event-time"
                  type="time"
                  {...invalid("event-time-error", errors.time?.message)}
                  {...register("time")}
                />
                <FieldError id="event-time-error" message={errors.time?.message} />
              </div>
            </div>

            {isEdit ? null : (
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-3">
                  <Label htmlFor="event-recurring" className="cursor-pointer">
                    Repetir evento
                  </Label>
                  <Switch
                    id="event-recurring"
                    checked={recurring}
                    onCheckedChange={(checked) => setValue("recurring", checked)}
                  />
                </div>

                {recurring ? (
                  <div className="grid grid-cols-2 gap-3 rounded-md border border-border p-3">
                    <div className="space-y-1.5">
                      <Label htmlFor="event-frequency">Frecuencia</Label>
                      <Select
                        value={frequency}
                        onValueChange={(value) => setValue("frequency", value as FormValues["frequency"])}
                      >
                        <SelectTrigger id="event-frequency">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          {RECURRENCE_FREQUENCIES.map((f) => (
                            <SelectItem key={f} value={f}>
                              {FREQUENCY_LABEL[f]}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>

                    <div className="space-y-1.5">
                      <Label htmlFor="event-interval">Cada</Label>
                      <div className="flex items-center gap-2">
                        <Input
                          id="event-interval"
                          type="text"
                          inputMode="numeric"
                          pattern="[0-9]*"
                          maxLength={2}
                          className="w-16"
                          {...invalid("event-interval-error", errors.intervalN?.message)}
                          {...register("intervalN", {
                            onChange: (e) => {
                              e.target.value = e.target.value.replace(/\D/g, "");
                            },
                          })}
                        />
                        <span className="text-sm text-text-2">{INTERVAL_UNIT[frequency]}</span>
                      </div>
                      <FieldError id="event-interval-error" message={errors.intervalN?.message} />
                    </div>

                    <div className="col-span-2 space-y-1.5">
                      <Label htmlFor="event-ends">Hasta (opcional)</Label>
                      <Input
                        id="event-ends"
                        type="date"
                        {...invalid("event-ends-error", errors.endsOn?.message)}
                        {...register("endsOn")}
                      />
                      <FieldError id="event-ends-error" message={errors.endsOn?.message} />
                      <p className="text-xs text-text-3">Sin fecha, se repite durante 2 años (el máximo).</p>
                    </div>
                  </div>
                ) : null}
              </div>
            )}

            <div className="space-y-1.5">
              <Label id="event-category">Categoría</Label>
              <div role="group" aria-labelledby="event-category" className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                {CATEGORY_LIST.map((meta) => {
                  const active = category === meta.value;
                  return (
                    <button
                      key={meta.value}
                      type="button"
                      onClick={() => setValue("category", meta.value, { shouldDirty: true })}
                      aria-pressed={active}
                      className={cn(
                        "flex min-h-10 items-center justify-center gap-1.5 rounded-md border px-2 text-xs transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/60",
                        active
                          ? cn(meta.bg, meta.border, meta.text, "font-medium")
                          : "border-border bg-surface-2 text-text-2 hover:text-text"
                      )}
                    >
                      {active ? (
                        <Check className="h-3.5 w-3.5" aria-hidden />
                      ) : (
                        <span className={cn("h-2 w-2 rounded-full", meta.dot)} aria-hidden />
                      )}
                      {meta.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="space-y-2">
              <Label id="event-reminders" className="flex items-center gap-1.5">
                <Bell className="h-3.5 w-3.5" aria-hidden />
                Recordatorios (opcional)
              </Label>

              <div role="group" aria-labelledby="event-reminders" className="flex flex-wrap gap-2">
                {REMINDER_PRESETS.map((preset) => {
                  const index = reminders.findIndex(
                    (r) =>
                      r.remindType === preset.remindType &&
                      r.remindTime === preset.remindTime &&
                      r.daysBefore === preset.daysBefore
                  );
                  const active = index >= 0;
                  return (
                    <Button
                      key={preset.key}
                      type="button"
                      variant={active ? "secondary" : "outline"}
                      size="sm"
                      aria-pressed={active}
                      disabled={!active && full}
                      onClick={() =>
                        active
                          ? removeReminder(index)
                          : addReminder({
                              remindType: preset.remindType,
                              remindTime: preset.remindTime,
                              daysBefore: preset.daysBefore,
                            })
                      }
                    >
                      {active ? <Check /> : <Plus />}
                      {preset.label}
                    </Button>
                  );
                })}
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  aria-expanded={customOpen}
                  onClick={() => setCustomOpen((v) => !v)}
                >
                  Otro horario
                </Button>
              </div>

              {customOpen ? (
                <div className="space-y-1.5 rounded-md border border-border p-3">
                  <div className="flex flex-wrap items-end gap-2">
                    <div className="space-y-1.5">
                      <Label htmlFor="reminder-days" className="text-xs text-text-2">
                        Días antes
                      </Label>
                      <Input
                        id="reminder-days"
                        type="text"
                        inputMode="numeric"
                        pattern="[0-9]*"
                        maxLength={3}
                        className="w-24"
                        value={customDaysBefore}
                        onChange={(e) => {
                          setCustomDaysBefore(e.target.value.replace(/\D/g, ""));
                          setCustomError("");
                        }}
                        {...invalid("reminder-error", customError)}
                      />
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor="reminder-time" className="text-xs text-text-2">
                        Hora del aviso
                      </Label>
                      <Input
                        id="reminder-time"
                        type="time"
                        className="w-32"
                        value={customTime}
                        onChange={(e) => {
                          setCustomTime(e.target.value);
                          setCustomError("");
                        }}
                        {...invalid("reminder-error", customError)}
                      />
                    </div>
                    <Button type="button" variant="outline" size="sm" disabled={full} onClick={addCustomReminder}>
                      Añadir recordatorio
                    </Button>
                  </div>
                  <FieldError id="reminder-error" message={customError} />
                </div>
              ) : null}

              {reminders.length > 0 ? (
                <ul className="flex flex-wrap gap-2" aria-label="Recordatorios añadidos">
                  {reminders.map((reminder, index) => (
                    <li
                      key={reminder.id ?? `new-${index}`}
                      className="flex min-h-8 items-center gap-2 rounded-sm border border-border bg-surface-2 py-1 pl-2 pr-1 text-xs text-text-2"
                    >
                      <span>{reminderText(reminder)}</span>
                      <button
                        type="button"
                        onClick={() => removeReminder(index)}
                        aria-label={`Quitar recordatorio ${reminderText(reminder)}`}
                        className="tap-target flex h-6 w-6 items-center justify-center rounded-sm text-text-3 transition-colors hover:text-danger"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-xs text-text-3">No se te avisará de este evento.</p>
              )}
              {full ? <p className="text-xs text-text-3">Máximo {MAX_REMINDERS} recordatorios.</p> : null}
            </div>

            <div className="border-t border-border pt-2">
              <button
                type="button"
                onClick={() => setDetailsOpen(!showDetails)}
                aria-expanded={showDetails}
                aria-controls="event-details"
                className="flex min-h-10 w-full items-center justify-between gap-2 rounded-sm text-left text-sm text-text focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/60"
              >
                <span>
                  Lugar, link y notas <span className="text-text-3">(opcional)</span>
                </span>
                <ChevronDown className={cn("h-4 w-4 shrink-0", showDetails && "rotate-180")} aria-hidden />
              </button>

              <div id="event-details" hidden={!showDetails} className="space-y-4 pt-2">
                <div className="space-y-1.5">
                  <Label htmlFor="event-location">Lugar (opcional)</Label>
                  <Input id="event-location" placeholder="Clínica del Country" {...register("location")} />
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="event-link">Link de reunión (opcional)</Label>
                  <Input
                    id="event-link"
                    type="url"
                    placeholder="https://meet.google.com/..."
                    {...invalid("event-link-error", errors.meetingLink?.message)}
                    {...register("meetingLink")}
                  />
                  <FieldError id="event-link-error" message={errors.meetingLink?.message} />
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="event-notes">Notas (opcional)</Label>
                  <Textarea id="event-notes" rows={3} {...register("notes")} />
                </div>
              </div>
            </div>
          </DialogBody>

          <DialogFooter>
            <Button type="button" variant="ghost" onClick={() => onOpenChange(false)}>
              Cancelar
            </Button>
            <Button type="submit" disabled={isSubmitting}>
              {isSubmitting ? "Guardando…" : isEdit ? "Guardar cambios" : "Crear evento"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export default EventFormDialog;
