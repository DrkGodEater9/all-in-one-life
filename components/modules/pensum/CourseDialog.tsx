"use client";

import * as React from "react";
import { Plus, Trash2 } from "lucide-react";
import {
  Button,
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  Input,
  Label,
} from "@/components/ui";
import { cn } from "@/lib/utils";
import {
  COURSE_TYPE_LABEL,
  MAX_GRADE,
  MAX_PERIOD,
  PENSUM_ELECTIVES,
  SLOT_LEVEL,
  electiveFits,
  resolveSlot,
  type PensumSlot,
} from "./catalog";
import {
  COURSE_STATUSES,
  COURSE_STATUS_LABEL,
  DEFAULT_CUTS,
  cutsStatus,
  parseGrade,
  type CourseStatus,
  type TakenCourse,
} from "./utils";

interface Props {
  slot: PensumSlot | null;
  route: string;
  current: TakenCourse | undefined;
  /** Semestre sugerido para lo nuevo (el que estás cursando, si hay). */
  suggestedPeriod: number | null;
  /** Nombre de la electiva que se soltó sobre la casilla, si viene del banco. */
  presetName?: string | null;
  /** Estado con el que abre una materia sin marcar. */
  presetStatus?: CourseStatus;
  onClose: () => void;
  onSave: (key: string, course: TakenCourse) => void;
  onRemove: (key: string) => void;
}

interface CutDraft {
  weight: string;
  grade: string;
}

const toDraft = (c: { weight: number; grade: number | null }): CutDraft => ({
  weight: String(c.weight),
  grade: c.grade === null ? "" : String(c.grade),
});

/** Marcar una materia: si ya la viste, la ves o quieres verla; semestre, nota y cortes. */
export function CourseDialog({
  slot,
  route,
  current,
  suggestedPeriod,
  presetName,
  presetStatus,
  onClose,
  onSave,
  onRemove,
}: Props) {
  const [status, setStatus] = React.useState<CourseStatus>("vista");
  const [period, setPeriod] = React.useState("");
  const [grade, setGrade] = React.useState("");
  const [name, setName] = React.useState("");
  const [cuts, setCuts] = React.useState<CutDraft[]>([]);
  const [submitted, setSubmitted] = React.useState(false);

  React.useEffect(() => {
    if (!slot) return;
    setStatus(current?.status ?? presetStatus ?? (presetName ? "planeada" : "vista"));
    setPeriod(String(current?.period ?? suggestedPeriod ?? SLOT_LEVEL.get(slot.key) ?? 1));
    setGrade(current?.grade != null ? String(current.grade) : "");
    setName(current?.name ?? presetName ?? "");
    setCuts((current?.cuts.length ? current.cuts : DEFAULT_CUTS).map(toDraft));
    setSubmitted(false);
  }, [slot, current, suggestedPeriod, presetName, presetStatus]);

  if (!slot) return null;
  const { name: title, code } = resolveSlot(slot, route);

  const periodNum = Number(period);
  const periodOk = Number.isInteger(periodNum) && periodNum >= 1 && periodNum <= MAX_PERIOD;
  const gradeNum = parseGrade(grade);
  const gradeOk = status !== "vista" || gradeNum !== null;

  const parsedCuts = cuts.map((c) => ({ weight: Number(c.weight), grade: parseGrade(c.grade) }));
  const cutsOk = cuts.every(
    (c, i) =>
      Number.isFinite(parsedCuts[i].weight) &&
      parsedCuts[i].weight >= 0 &&
      parsedCuts[i].weight <= 100 &&
      (c.grade.trim() === "" || parsedCuts[i].grade !== null)
  );
  const weightSum = parsedCuts.reduce((s, c) => s + (Number.isFinite(c.weight) ? c.weight : 0), 0);
  const cs = cutsStatus(parsedCuts);
  // Si los cortes están completos, su nota sirve de definitiva.
  const fromCuts = cs.complete && Math.abs(weightSum - 100) < 0.01 ? cs.earned : null;
  const hasCutGrades = parsedCuts.some((c) => c.grade !== null);

  const setCut = (i: number, patch: Partial<CutDraft>) =>
    setCuts((list) => list.map((c, j) => (j === i ? { ...c, ...patch } : c)));

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitted(true);
    if (!periodOk || !gradeOk || (status === "cursando" && !cutsOk)) {
      // Al primer campo con error, una vez pintado.
      const form = e.currentTarget as HTMLFormElement;
      requestAnimationFrame(() => form.querySelector<HTMLInputElement>('input[aria-invalid="true"]')?.focus());
      return;
    }
    onSave(slot.key, {
      status,
      period: periodNum,
      grade: status === "vista" ? gradeNum : null,
      // Los cortes son solo para lo que estás viendo, y si tienen alguna nota.
      cuts: status === "cursando" && hasCutGrades ? parsedCuts : [],
      ...(slot.kind === "free" && name.trim() ? { name: name.trim() } : {}),
    });
  };

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-md">
        <form onSubmit={submit} noValidate className="contents">
          <DialogHeader>
            <DialogTitle>{title}</DialogTitle>
            <DialogDescription>
              {slot.credits} créditos · {COURSE_TYPE_LABEL[slot.type]}
              {code ? ` · Código ${code}` : ""} · Nivel {SLOT_LEVEL.get(slot.key)}
            </DialogDescription>
          </DialogHeader>
          <DialogBody className="space-y-4">
            <div role="radiogroup" aria-label="Estado" className="grid grid-cols-3 gap-1 rounded-md border border-border bg-surface p-1">
              {COURSE_STATUSES.map((s) => (
                <button
                  key={s}
                  type="button"
                  role="radio"
                  aria-checked={status === s}
                  onClick={() => setStatus(s)}
                  className={cn(
                    "rounded px-2 py-1.5 text-xs transition-colors [@media(pointer:coarse)]:min-h-11",
                    status === s ? "bg-accent text-on-accent" : "text-text-2 hover:bg-surface-2"
                  )}
                >
                  {COURSE_STATUS_LABEL[s]}
                </button>
              ))}
            </div>

            {slot.kind === "free" && (
              <div className="space-y-1.5">
                <Label htmlFor="pensum-name">¿Cuál materia? (opcional)</Label>
                <Input
                  id="pensum-name"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  list="pensum-name-options"
                  placeholder="Elige o escribe el nombre"
                  maxLength={120}
                />
                <datalist id="pensum-name-options">
                  {PENSUM_ELECTIVES.filter((x) => electiveFits(x, slot.key)).map((x) => (
                    <option key={`${x.group}-${x.name}`} value={x.name} />
                  ))}
                </datalist>
              </div>
            )}

            <div className={cn("grid gap-3", status === "vista" ? "grid-cols-2" : "grid-cols-1")}>
              <div className="space-y-1.5">
                <Label htmlFor="pensum-period">
                  {status === "planeada"
                    ? "Semestre en que la verás"
                    : status === "cursando"
                      ? "Semestre que cursas"
                      : "Semestre cursado"}
                </Label>
                <Input
                  id="pensum-period"
                  type="number"
                  inputMode="numeric"
                  min={1}
                  max={MAX_PERIOD}
                  value={period}
                  onChange={(e) => setPeriod(e.target.value)}
                  aria-invalid={!periodOk}
                  aria-describedby={!periodOk ? "pensum-period-error" : undefined}
                />
                {!periodOk && (
                  <p id="pensum-period-error" className="text-xs text-danger">
                    El semestre va de 1 a {MAX_PERIOD}.
                  </p>
                )}
              </div>
              {status === "vista" && (
                <div className="space-y-1.5">
                  <Label htmlFor="pensum-grade">Nota definitiva</Label>
                  <Input
                    id="pensum-grade"
                    inputMode="decimal"
                    value={grade}
                    onChange={(e) => setGrade(e.target.value)}
                    placeholder="0.0–5.0"
                    aria-invalid={!gradeOk && (submitted || grade.trim() !== "")}
                    aria-describedby={!gradeOk ? "pensum-grade-error" : undefined}
                  />
                  {!gradeOk && (submitted || grade.trim() !== "") && (
                    <p id="pensum-grade-error" className="text-xs text-danger">
                      Pon la nota, de 0.0 a 5.0.
                    </p>
                  )}
                </div>
              )}
            </div>
            {status === "vista" && fromCuts !== null && gradeNum === null && (
              <button
                type="button"
                className="min-h-8 text-xs text-accent hover:underline"
                onClick={() => setGrade(fromCuts.toFixed(1))}
              >
                Usar la de los cortes: {fromCuts.toFixed(2)}
              </button>
            )}

            {status === "cursando" && (
              <fieldset className="space-y-2">
                <legend className="mb-1 text-sm text-text">Notas por corte (opcional)</legend>
                {!cutsOk && (
                  <p role="alert" className="text-xs text-danger">
                    Revisa los cortes: notas de 0.0 a 5.0 y pesos de 0 a 100.
                  </p>
                )}
                <div className="grid grid-cols-[2.5rem_1fr_1fr_auto] gap-2 text-xs text-text-2">
                  <span />
                  <span>Peso %</span>
                  <span>Nota</span>
                  <span className="w-9" />
                </div>
                {cuts.map((c, i) => (
                  <div key={i} className="grid grid-cols-[2.5rem_1fr_1fr_auto] items-center gap-2">
                    <span className="text-sm text-text-2">{i + 1}°</span>
                    <Input
                      aria-label={`Peso del corte ${i + 1}`}
                      type="number"
                      min={0}
                      max={100}
                      value={c.weight}
                      onChange={(e) => setCut(i, { weight: e.target.value })}
                      aria-invalid={!(parsedCuts[i].weight >= 0 && parsedCuts[i].weight <= 100)}
                      className="font-mono"
                    />
                    <Input
                      aria-label={`Nota del corte ${i + 1}`}
                      inputMode="decimal"
                      placeholder="—"
                      value={c.grade}
                      onChange={(e) => setCut(i, { grade: e.target.value })}
                      aria-invalid={c.grade.trim() !== "" && parsedCuts[i].grade === null}
                      className="font-mono"
                    />
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      aria-label={`Quitar corte ${i + 1}`}
                      onClick={() => setCuts((list) => list.filter((_, j) => j !== i))}
                      disabled={cuts.length === 1}
                    >
                      <Trash2 />
                    </Button>
                  </div>
                ))}
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => setCuts((list) => [...list, { weight: "0", grade: "" }])}
                    disabled={cuts.length >= 10}
                  >
                    <Plus /> Agregar corte
                  </Button>
                  {hasCutGrades && (
                    <p className="text-xs text-text-2">
                      Llevas <span className="font-mono text-text">{cs.earned.toFixed(2)}</span>
                      {cs.neededToPass !== null &&
                        (cs.neededToPass <= 0
                          ? " · ya pasaste"
                          : cs.neededToPass > MAX_GRADE
                            ? " · no alcanza para 3.0"
                            : ` · necesitas ${cs.neededToPass.toFixed(2)} en lo que falta`)}
                    </p>
                  )}
                </div>
                {Math.abs(weightSum - 100) > 0.01 && (
                  <p className="text-xs text-warning">Los pesos suman {weightSum}%, no 100%.</p>
                )}
              </fieldset>
            )}
          </DialogBody>
          <DialogFooter>
            {current && (
              <Button type="button" variant="danger" className="sm:mr-auto" onClick={() => onRemove(slot.key)}>
                Quitar marca
              </Button>
            )}
            <Button type="button" variant="outline" onClick={onClose}>
              Cancelar
            </Button>
            <Button type="submit">Guardar materia</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
