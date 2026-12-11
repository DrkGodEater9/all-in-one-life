"use client";

import * as React from "react";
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
import { COURSE_TYPE_LABEL, MAX_PERIOD, SLOT_LEVEL, resolveSlot, type PensumSlot } from "./catalog";
import { parseGrade, type TakenCourse } from "./utils";

interface Props {
  slot: PensumSlot | null;
  route: string;
  current: TakenCourse | undefined;
  onClose: () => void;
  onSave: (key: string, course: TakenCourse) => void;
  onRemove: (key: string) => void;
}

/** Marcar una materia como vista: semestre en que la cursaste, nota y (si aplica) cuál. */
export function CourseDialog({ slot, route, current, onClose, onSave, onRemove }: Props) {
  const [period, setPeriod] = React.useState("");
  const [grade, setGrade] = React.useState("");
  const [name, setName] = React.useState("");

  React.useEffect(() => {
    if (!slot) return;
    setPeriod(String(current?.period ?? SLOT_LEVEL.get(slot.key) ?? 1));
    setGrade(current?.grade != null ? String(current.grade) : "");
    setName(current?.name ?? "");
  }, [slot, current]);

  if (!slot) return null;
  const { name: title, code } = resolveSlot(slot, route);

  const periodNum = Number(period);
  const periodOk = Number.isInteger(periodNum) && periodNum >= 1 && periodNum <= MAX_PERIOD;
  const gradeNum = parseGrade(grade);
  const gradeOk = grade.trim() === "" || gradeNum !== null;

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!periodOk || !gradeOk) return;
    onSave(slot.key, {
      period: periodNum,
      grade: gradeNum,
      ...(slot.kind === "free" && name.trim() ? { name: name.trim() } : {}),
    });
  };

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-md">
        <form onSubmit={submit} className="contents">
          <DialogHeader>
            <DialogTitle>{title}</DialogTitle>
            <DialogDescription>
              {slot.credits} créditos · {COURSE_TYPE_LABEL[slot.type]}
              {code ? ` · Código ${code}` : ""} · Nivel {SLOT_LEVEL.get(slot.key)}
            </DialogDescription>
          </DialogHeader>
          <DialogBody className="space-y-4">
            {slot.kind === "free" && (
              <div className="space-y-1.5">
                <Label htmlFor="pensum-name">¿Cuál viste?</Label>
                <Input
                  id="pensum-name"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Nombre de la materia (opcional)"
                  maxLength={120}
                />
              </div>
            )}
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="pensum-period">Semestre en que la viste</Label>
                <Input
                  id="pensum-period"
                  type="number"
                  inputMode="numeric"
                  min={1}
                  max={MAX_PERIOD}
                  value={period}
                  onChange={(e) => setPeriod(e.target.value)}
                  aria-invalid={!periodOk}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="pensum-grade">Nota (0.0–5.0)</Label>
                <Input
                  id="pensum-grade"
                  inputMode="decimal"
                  value={grade}
                  onChange={(e) => setGrade(e.target.value)}
                  placeholder="En curso"
                  aria-invalid={!gradeOk}
                  autoFocus
                />
              </div>
            </div>
            <p className="text-xs text-text-3">
              Deja la nota vacía si la estás viendo ahora: cuenta como “en curso” y puedes
              simularla en la calculadora.
            </p>
            {!gradeOk && <p className="text-xs text-danger">La nota va de 0.0 a 5.0.</p>}
            {!periodOk && (
              <p className="text-xs text-danger">El semestre va de 1 a {MAX_PERIOD}.</p>
            )}
          </DialogBody>
          <DialogFooter>
            {current && (
              <Button
                type="button"
                variant="danger"
                className="sm:mr-auto"
                onClick={() => onRemove(slot.key)}
              >
                Desmarcar
              </Button>
            )}
            <Button type="button" variant="outline" onClick={onClose}>
              Cancelar
            </Button>
            <Button type="submit" disabled={!periodOk || !gradeOk}>
              Guardar
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
