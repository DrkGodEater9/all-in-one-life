"use client";

import * as React from "react";
import { ArrowDown, ArrowUp, ChevronDown, Copy, MoreVertical, Plus, Trash2, X } from "lucide-react";
import {
  Button,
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
} from "@/components/ui";
import { cn } from "@/lib/utils";
import {
  MAX_PER_WEEK,
  MOMENT_LABEL,
  PER_WEEK_DAYS,
  WEEKDAYS,
  phaseFreq,
  phaseSummary,
  resolveSlots,
  type Freq,
  type MomentId,
  type Moments,
  type Phase,
  type Slot,
} from "./schedule";
import { NumInput } from "./NumInput";

const EVERY_PRESETS = [1, 2, 3, 7];
type FreqMode = "1" | "2" | "3" | "7" | "custom" | "weekdays" | "perWeek";

function freqMode(f: Freq): FreqMode {
  if (f.kind === "weekdays") return "weekdays";
  if (f.kind === "perWeek") return "perWeek";
  return EVERY_PRESETS.includes(f.every) ? (String(f.every) as FreqMode) : "custom";
}

/** Las horas de la fase como lista de tomas editables (las fijas viejas pasan a "hora fija"). */
export function phaseSlots(p: Phase): Slot[] {
  if (p.slots?.length) return p.slots;
  return p.times.map((time) => ({ kind: "fixed", time }));
}

/** Guarda `slots` solo si hace falta (alguna no es hora fija); `times` siempre es la resolución actual. */
export function normalizePhase(p: Phase, moments: Moments): Phase {
  const slots = phaseSlots(p);
  const allFixed = slots.every((s) => s.kind === "fixed");
  const times = resolveSlots(slots, moments);
  const freq = phaseFreq(p);
  return {
    days: p.days,
    every: freq.kind === "interval" ? freq.every : 1,
    times,
    dose: p.dose?.trim() || null,
    label: p.label?.trim() || null,
    freq: freq.kind === "interval" && !p.freq ? null : freq,
    slots: allFixed ? null : slots,
    unit: p.unit ?? "days",
    controlDate: p.unit === "control" ? (p.controlDate ?? null) : null,
  };
}

const SLOT_KIND_LABEL: Record<Slot["kind"], string> = {
  fixed: "Hora fija",
  moment: "Momento del día",
  after: "Horas después de otra toma",
  perDay: "Veces al día",
};

function SlotRow({
  slot,
  index,
  total,
  moments,
  onChange,
  onRemove,
}: {
  slot: Slot;
  index: number;
  total: number;
  moments: Moments;
  onChange: (s: Slot) => void;
  onRemove: () => void;
}) {
  const changeKind = (kind: Slot["kind"]) => {
    if (kind === "fixed") onChange({ kind, time: "08:00" });
    else if (kind === "moment") onChange({ kind, moment: "breakfast" });
    else if (kind === "after") onChange({ kind, hours: 8, ref: Math.max(0, index - 1) });
    else onChange({ kind, count: 3 });
  };
  return (
    <div className="flex items-start gap-1 rounded-md border border-border bg-surface p-2">
      <div className="flex min-w-0 flex-1 flex-wrap items-center gap-2">
      <Select value={slot.kind} onValueChange={(v) => changeKind(v as Slot["kind"])}>
        <SelectTrigger className="h-10 min-w-32 flex-1 sm:w-auto sm:min-w-40 sm:flex-none">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {(Object.keys(SLOT_KIND_LABEL) as Slot["kind"][]).map((k) => (
            <SelectItem key={k} value={k} disabled={k === "after" && index === 0}>
              {SLOT_KIND_LABEL[k]}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>

      {slot.kind === "fixed" && (
        <input
          type="time"
          value={slot.time}
          aria-label={`Hora ${index + 1}`}
          className="h-10 rounded-md border border-border bg-transparent px-2 text-base text-text focus-visible:border-accent focus-visible:outline-none sm:text-sm"
          onChange={(e) => e.target.value && onChange({ kind: "fixed", time: e.target.value })}
        />
      )}
      {slot.kind === "moment" && (
        <Select value={slot.moment} onValueChange={(v) => onChange({ kind: "moment", moment: v as MomentId })}>
          <SelectTrigger className="h-9 w-auto min-w-44">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {(Object.keys(MOMENT_LABEL) as MomentId[]).map((m) => (
              <SelectItem key={m} value={m}>
                {MOMENT_LABEL[m]} ({moments[m]})
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      )}
      {slot.kind === "after" && (
        <span className="flex flex-wrap items-center gap-2 text-sm text-text-2">
          <NumInput
            className="w-20"
            min={0.5}
            max={23}
            step={0.5}
            value={slot.hours}
            aria-label="Horas después"
            onCommit={(n) => onChange({ ...slot, hours: n })}
          />
          h después de la toma
          <Select value={String(slot.ref)} onValueChange={(v) => onChange({ ...slot, ref: Number(v) })}>
            <SelectTrigger className="h-9 w-20">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {Array.from({ length: index }, (_, i) => (
                <SelectItem key={i} value={String(i)}>
                  {i + 1}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </span>
      )}
      {slot.kind === "perDay" && (
        <span className="flex items-center gap-2 text-sm text-text-2">
          <NumInput
            className="w-20"
            min={2}
            max={12}
            value={slot.count}
            aria-label="Veces al día"
            onCommit={(n) => onChange({ kind: "perDay", count: n })}
          />
          veces entre {moments.wake} y {moments.bed}
        </span>
      )}
      </div>

      <Button
        type="button"
        variant="ghost"
        size="icon-sm"
        className="mt-0.5 shrink-0"
        aria-label="Quitar hora"
        disabled={total === 1}
        onClick={onRemove}
      >
        <X className="h-3.5 w-3.5" />
      </Button>
    </div>
  );
}

export function PhaseEditor({
  phase,
  index,
  total,
  moments,
  isLast,
  open,
  error,
  onToggle,
  onChange,
  onMove,
  onDuplicate,
  onRemove,
}: {
  phase: Phase;
  index: number;
  total: number;
  moments: Moments;
  isLast: boolean;
  open: boolean;
  /** Problema de esta fase que impide guardar. */
  error?: string;
  onToggle: () => void;
  onChange: (p: Phase) => void;
  onMove: (dir: -1 | 1) => void;
  onDuplicate: () => void;
  onRemove: () => void;
}) {
  const slots = phaseSlots(phase);
  const rest = slots.length === 0;
  const freq = phaseFreq(phase);
  const mode = freqMode(freq);
  const unit = phase.unit ?? "days";
  const set = (patch: Partial<Phase>) => onChange({ ...phase, ...patch });
  const setSlots = (next: Slot[]) => set({ slots: next, times: resolveSlots(next, moments) });
  const resolved = resolveSlots(slots, moments);

  const setMode = (m: FreqMode) => {
    if (m === "weekdays") set({ freq: { kind: "weekdays", days: [1, 3, 5] } });
    else if (m === "perWeek") set({ freq: { kind: "perWeek", n: 3 } });
    else {
      const every = m === "custom" ? 4 : Number(m);
      set({ every, freq: null });
    }
  };

  const durationValue =
    phase.days === null ? 0 : unit === "weeks" ? Math.max(1, Math.round(phase.days / 7)) : phase.days;
  const setUnit = (u: string) => {
    if (u === "never") set({ days: null, unit: "days", controlDate: null });
    else if (u === "weeks") set({ unit: "weeks", days: Math.max(1, Math.round((phase.days ?? 7) / 7)) * 7, controlDate: null });
    else if (u === "control") set({ unit: "control", days: phase.days ?? 30 });
    else set({ unit: "days", days: phase.days ?? 7, controlDate: null });
  };

  const weekdays = freq.kind === "weekdays" ? freq.days : [];
  const adjacentDays = weekdays.some((d) => weekdays.includes(d === 7 ? 1 : d + 1)) && weekdays.length < 7;

  return (
    <div className={cn("rounded-lg border bg-surface-2/40", error ? "border-danger" : "border-border")}>
      <div className="flex items-center gap-1 pr-1">
        <button
          type="button"
          className="flex min-h-11 min-w-0 flex-1 items-center gap-2 rounded-lg p-3 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/60"
          aria-expanded={open}
          onClick={onToggle}
        >
          <ChevronDown className={cn("h-4 w-4 shrink-0 text-text-3 transition-transform", !open && "-rotate-90")} aria-hidden />
          <span className="min-w-0">
            <span className="block break-words text-sm text-text">
              Fase {index + 1}
              {phase.label ? ` · ${phase.label}` : ""}
            </span>
            <span className="block break-words text-xs text-text-3">{phaseSummary(normalizePhase(phase, moments), { moments })}</span>
            {error && <span className="block text-xs text-danger">{error}</span>}
          </span>
        </button>
        <DropdownMenu modal={false}>
          <DropdownMenuTrigger asChild>
            <Button type="button" variant="ghost" size="icon-sm" aria-label={`Opciones de la fase ${index + 1}`}>
              <MoreVertical className="h-4 w-4" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuItem disabled={index === 0} onSelect={() => onMove(-1)}>
              <ArrowUp />
              Subir fase
            </DropdownMenuItem>
            <DropdownMenuItem disabled={index === total - 1} onSelect={() => onMove(1)}>
              <ArrowDown />
              Bajar fase
            </DropdownMenuItem>
            <DropdownMenuItem onSelect={onDuplicate}>
              <Copy />
              Duplicar fase
            </DropdownMenuItem>
            <DropdownMenuItem disabled={total === 1} onSelect={onRemove}>
              <Trash2 />
              Quitar fase
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>

      {open && (
        <div className="space-y-3 border-t border-border p-3">
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="space-y-1.5 sm:col-span-2">
            <Label>Duración</Label>
            <div className="flex items-center gap-2">
              {unit !== "control" && phase.days !== null && (
                <NumInput
                  className="w-20 shrink-0"
                  min={1}
                  max={unit === "weeks" ? 520 : 3650}
                  value={durationValue}
                  aria-label="Duración"
                  onCommit={(n) => set({ days: unit === "weeks" ? n * 7 : n })}
                />
              )}
              <Select value={phase.days === null ? "never" : unit} onValueChange={setUnit}>
                <SelectTrigger className="min-w-0 flex-1">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="days">días</SelectItem>
                  <SelectItem value="weeks">semanas</SelectItem>
                  <SelectItem value="control">hasta el control</SelectItem>
                  {isLast && <SelectItem value="never">sin fin</SelectItem>}
                </SelectContent>
              </Select>
            </div>
          </div>
          {unit === "control" && phase.days !== null && (
            <div className="space-y-1.5 sm:col-span-2">
              <Label>Fecha del control</Label>
              <Input
                type="date"
                value={phase.controlDate ?? ""}
                onChange={(e) => set({ controlDate: e.target.value || null })}
              />
              <p className="text-xs text-text-3">
                La fase dura hasta el día anterior al control y se ajusta sola según cuándo empiece.
              </p>
            </div>
          )}
        </div>

        <div className="space-y-1.5">
          <Label>Frecuencia</Label>
          <div className="flex flex-wrap items-center gap-2">
            <Select value={mode} onValueChange={(v) => setMode(v as FreqMode)}>
              <SelectTrigger className="w-full sm:w-auto sm:min-w-56">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="1">Todos los días</SelectItem>
                <SelectItem value="2">Un día sí, uno no</SelectItem>
                <SelectItem value="3">Cada 3 días</SelectItem>
                <SelectItem value="7">Cada semana</SelectItem>
                <SelectItem value="custom">Cada cierto número de días…</SelectItem>
                <SelectItem value="weekdays">Días de la semana</SelectItem>
                <SelectItem value="perWeek">Veces por semana, sin días seguidos</SelectItem>
              </SelectContent>
            </Select>
            {mode === "custom" && freq.kind === "interval" && (
              <span className="flex items-center gap-2 text-sm text-text-2">
                cada
                <NumInput
                  min={1}
                  max={365}
                  className="w-20"
                  value={freq.every}
                  aria-label="Cada cuántos días"
                  onCommit={(n) => set({ every: n, freq: null })}
                />
                días
              </span>
            )}
            {mode === "perWeek" && freq.kind === "perWeek" && (
              <span className="flex items-center gap-2 text-sm text-text-2">
                <Select value={String(freq.n)} onValueChange={(v) => set({ freq: { kind: "perWeek", n: Number(v) } })}>
                  <SelectTrigger className="h-9 w-20">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {Array.from({ length: MAX_PER_WEEK }, (_, i) => i + 1).map((n) => (
                      <SelectItem key={n} value={String(n)}>
                        {n}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                {freq.n === 1 ? "vez" : "veces"} por semana
              </span>
            )}
          </div>
          {mode === "perWeek" && freq.kind === "perWeek" && (
            <p className="text-xs text-text-3">
              Quedan los {(PER_WEEK_DAYS[freq.n] ?? []).map((d) => WEEKDAYS[d - 1].label).join(", ")}, siempre con un día
              libre entre toma y toma (máximo {MAX_PER_WEEK} por semana). Si quieres otros días, usa “Días de la semana”.
            </p>
          )}
          {mode === "weekdays" && (
            <div className="space-y-1.5">
              <div className="grid max-w-xs grid-cols-7 gap-1">
                {WEEKDAYS.map((d) => {
                  const on = weekdays.includes(d.n);
                  return (
                    <button
                      key={d.n}
                      type="button"
                      title={d.label}
                      aria-label={d.label}
                      aria-pressed={on}
                      onClick={() => {
                        const next = on ? weekdays.filter((x) => x !== d.n) : [...weekdays, d.n];
                        set({ freq: { kind: "weekdays", days: next.sort((a, b) => a - b) } });
                      }}
                      className={cn(
                        "h-10 rounded-md border text-sm transition-colors",
                        on ? "border-accent bg-accent text-accent-fg" : "border-border text-text-2 hover:border-accent/40"
                      )}
                    >
                      {d.short}
                    </button>
                  );
                })}
              </div>
              {weekdays.length === 0 && <p className="text-xs text-danger">Elige al menos un día.</p>}
              {adjacentDays && (
                <p className="text-xs text-text-3">Ojo: hay días seguidos. Si no quieres eso, deja un día libre entre cada uno.</p>
              )}
            </div>
          )}
        </div>

        <div className="space-y-1.5">
          <div className="flex items-center justify-between">
            <Label>Horas de toma</Label>
            <label className="flex items-center gap-2 text-xs text-text-2">
              <Switch
                checked={rest}
                onCheckedChange={(v) => setSlots(v ? [] : [{ kind: "fixed", time: "08:00" }])}
                aria-label="Descanso"
              />
              Descanso (no tomar)
            </label>
          </div>
          {!rest && (
            <div className="space-y-2">
              {slots.map((s, i) => (
                <SlotRow
                  key={i}
                  slot={s}
                  index={i}
                  total={slots.length}
                  moments={moments}
                  onChange={(ns) => setSlots(slots.map((x, j) => (j === i ? ns : x)))}
                  onRemove={() => {
                    // Las tomas que dependían de la quitada se convierten en hora fija.
                    const next = slots
                      .filter((_, j) => j !== i)
                      .map((x) => {
                        if (x.kind !== "after") return x;
                        if (x.ref === i) return { kind: "fixed", time: resolveSlots([x], moments)[0] ?? "08:00" } as Slot;
                        return x.ref > i ? { ...x, ref: x.ref - 1 } : x;
                      });
                    setSlots(next);
                  }}
                />
              ))}
              <div className="flex flex-wrap items-center gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={slots.length >= 12}
                  onClick={() => setSlots([...slots, { kind: "fixed", time: "20:00" }])}
                >
                  <Plus className="h-3.5 w-3.5" />
                  Agregar hora
                </Button>
                {resolved.length > 0 && (
                  <span className="text-xs text-text-3">Quedará a las {resolved.join(", ")}</span>
                )}
              </div>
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

        <div className="space-y-1.5">
          <Label>Nombre (opcional)</Label>
          <Input
            placeholder="Ataque, mantenimiento…"
            maxLength={60}
            value={phase.label ?? ""}
            onChange={(e) => set({ label: e.target.value })}
          />
        </div>
        </div>
      )}
    </div>
  );
}
