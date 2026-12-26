"use client";

import * as React from "react";
import { ChevronDown, Plus, Trash2 } from "lucide-react";
import { Button, Card, CardContent, CardDescription, CardHeader, CardTitle, Input, Label } from "@/components/ui";
import { cn } from "@/lib/utils";
import { MAX_GRADE, PASSING_GRADE, resolveSlot } from "./catalog";
import {
  formatAvg,
  gradedCredits,
  parseGrade,
  requiredAverage,
  summarize,
  cutsStatus,
  takenRows,
  weightedAverage,
  type PensumProgress,
} from "./utils";

function Result({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <div className="rounded-md border border-border bg-surface-2 p-3">
      <p className="text-xs text-text-2">{label}</p>
      <p className="mt-0.5 font-mono text-2xl tabular-nums text-text">{value}</p>
      {hint && <p className="mt-0.5 text-xs text-text-3">{hint}</p>}
    </div>
  );
}

/** Algo escrito que no es una nota válida. */
const badGrade = (text: string) => text.trim() !== "" && parseGrade(text) === null;

function FieldError({ id, children }: { id?: string; children: React.ReactNode }) {
  return (
    <p id={id} className="text-xs text-danger">
      {children}
    </p>
  );
}

const GRADE_ERROR = "La nota va de 0.0 a 5.0.";

/** Materias en curso con una nota estimada → promedio del semestre y acumulado proyectados. */
function SemesterSimulator({ progress, onGoToMalla }: { progress: PensumProgress; onGoToMalla: () => void }) {
  const inProgress = takenRows(progress).filter((r) => r.course.status === "cursando");
  const [guess, setGuess] = React.useState<Record<string, string>>({});

  if (inProgress.length === 0) {
    return (
      <div className="space-y-3">
        <p className="text-sm text-text-2">
          No tienes materias en curso. Márcalas en la malla como “La estoy viendo” y aquí simulas cómo
          te quedaría el semestre.
        </p>
        <Button type="button" variant="outline" onClick={onGoToMalla}>
          Ir a la malla
        </Button>
      </div>
    );
  }

  const period = Math.max(...inProgress.map((r) => r.course.period));
  const simulated: PensumProgress = {
    ...progress,
    courses: Object.fromEntries(
      Object.entries(progress.courses).map(([k, c]) => [
        k,
        c.status === "cursando" ? { ...c, status: "vista" as const, grade: parseGrade(guess[k] ?? "") } : c,
      ])
    ),
  };
  const sim = summarize(simulated);
  const simPeriod = sim.periods.find((p) => p.period === period);

  return (
    <div className="space-y-3">
      <ul className="divide-y divide-border rounded-md border border-border">
        {inProgress.map(({ slot, course }) => (
          <li key={slot.key} className="flex items-center gap-3 px-3 py-2">
            <div className="min-w-0 flex-1">
              <p className="text-sm text-text">
                {course.name ?? resolveSlot(slot, progress.route).name}
              </p>
              <p className="text-xs text-text-3">
                Sem. {course.period} · {slot.credits} cr
                {cutsStatus(course.cuts).partialAverage !== null &&
                  ` · vas en ${cutsStatus(course.cuts).partialAverage!.toFixed(1)}`}
              </p>
              {badGrade(guess[slot.key] ?? "") && <FieldError>{GRADE_ERROR}</FieldError>}
            </div>
            <Input
              aria-label={`Nota estimada de ${course.name ?? resolveSlot(slot, progress.route).name}`}
              aria-invalid={badGrade(guess[slot.key] ?? "")}
              inputMode="decimal"
              placeholder="Nota"
              className="w-20 text-right font-mono"
              value={guess[slot.key] ?? ""}
              onChange={(e) => setGuess((g) => ({ ...g, [slot.key]: e.target.value }))}
            />
          </li>
        ))}
      </ul>
      <div className="grid gap-3 sm:grid-cols-2">
        <Result
          label={`Promedio del semestre ${period} (proyectado)`}
          value={formatAvg(simPeriod?.average ?? null)}
        />
        <Result label="Promedio acumulado (proyectado)" value={formatAvg(sim.average)} />
      </div>
    </div>
  );
}

/** ¿Qué promedio necesito en los próximos créditos para llegar a X de acumulado? */
function TargetCalculator({ progress }: { progress: PensumProgress }) {
  const summary = summarize(progress);
  const credits = gradedCredits(progress);
  const [target, setTarget] = React.useState("4.0");
  const [pending, setPending] = React.useState(String(summary.inProgressCredits || 17));

  const t = parseGrade(target);
  const p = Number(pending);
  const needed =
    t !== null && Number.isFinite(p) && p > 0
      ? requiredAverage({ average: summary.average, credits }, p, t)
      : null;

  let verdict = "";
  if (needed !== null) {
    if (needed <= 0) verdict = "Ya lo tienes asegurado, aunque saques 0.0.";
    else if (needed > MAX_GRADE) verdict = "No alcanza con esos créditos, ni sacando 5.0 en todo.";
    else verdict = `Necesitas promediar ${needed.toFixed(2)} en esos ${p} créditos.`;
  }

  return (
    <div className="space-y-3">
      <div className="grid grid-cols-2 gap-3">
        <div className="space-y-1.5">
          <Label htmlFor="calc-target">Meta acumulada</Label>
          <Input
            id="calc-target"
            inputMode="decimal"
            value={target}
            onChange={(e) => setTarget(e.target.value)}
            aria-invalid={t === null}
            className="font-mono"
          />
          {t === null && <FieldError>Escribe un promedio de 0.0 a 5.0.</FieldError>}
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="calc-pending">Créditos por ver</Label>
          <Input
            id="calc-pending"
            type="number"
            min={1}
            value={pending}
            onChange={(e) => setPending(e.target.value)}
            aria-invalid={!(p > 0)}
            className="font-mono"
          />
          {!(p > 0) && <FieldError>Escribe al menos 1 crédito.</FieldError>}
        </div>
      </div>
      <p className="text-xs text-text-3">
        {credits > 0
          ? `Hoy tu acumulado es ${formatAvg(summary.average)} con ${credits} créditos calificados.`
          : "Todavía no tienes créditos calificados."}
      </p>
      {verdict && (
        <p
          className={cn(
            "rounded-md border px-3 py-2 text-sm",
            needed !== null && needed > MAX_GRADE
              ? "border-danger/30 bg-danger/10 text-danger"
              : "border-border bg-surface-2 text-text"
          )}
        >
          {verdict}
        </p>
      )}
    </div>
  );
}

interface FreeRow {
  id: number;
  credits: string;
  grade: string;
}

/** Calculadora suelta: materias y notas cualesquiera, sin tocar lo guardado. */
function FreeCalculator() {
  const nextId = React.useRef(3);
  const [rows, setRows] = React.useState<FreeRow[]>([
    { id: 1, credits: "3", grade: "" },
    { id: 2, credits: "3", grade: "" },
  ]);
  const set = (id: number, patch: Partial<FreeRow>) =>
    setRows((rs) => rs.map((r) => (r.id === id ? { ...r, ...patch } : r)));

  const valid = rows
    .map((r) => ({ credits: Number(r.credits), grade: parseGrade(r.grade) }))
    .filter((r): r is { credits: number; grade: number } => r.credits > 0 && r.grade !== null);
  const avg = weightedAverage(valid);

  return (
    <div className="space-y-3">
      <div className="space-y-2">
        <div className="grid grid-cols-[1fr_1fr_auto] gap-2 text-xs text-text-2">
          <span>Créditos</span>
          <span>Nota</span>
          <span className="w-9" />
        </div>
        {rows.map((r) => (
          <div key={r.id} className="grid grid-cols-[1fr_1fr_auto] gap-2">
            <Input
              aria-label="Créditos"
              type="number"
              min={1}
              value={r.credits}
              onChange={(e) => set(r.id, { credits: e.target.value })}
              className="font-mono"
            />
            <Input
              aria-label="Nota"
              inputMode="decimal"
              placeholder="0.0–5.0"
              value={r.grade}
              onChange={(e) => set(r.id, { grade: e.target.value })}
              aria-invalid={badGrade(r.grade)}
              className="font-mono"
            />
            <Button
              type="button"
              variant="ghost"
              size="icon"
              aria-label="Quitar fila"
              onClick={() => setRows((rs) => rs.filter((x) => x.id !== r.id))}
              disabled={rows.length === 1}
            >
              <Trash2 />
            </Button>
          </div>
        ))}
      </div>
      {rows.some((r) => badGrade(r.grade)) && <FieldError>{GRADE_ERROR}</FieldError>}
      <Button
        type="button"
        variant="outline"
        size="sm"
        onClick={() => setRows((rs) => [...rs, { id: nextId.current++, credits: "3", grade: "" }])}
      >
        <Plus /> Agregar materia
      </Button>
      <Result
        label="Promedio ponderado"
        value={formatAvg(avg)}
        hint={`${valid.reduce((s, r) => s + r.credits, 0)} créditos con nota`}
      />
    </div>
  );
}

/** Nota de una materia por cortes (35 / 35 / 30 por defecto). */
function CutsCalculator() {
  const [cuts, setCuts] = React.useState([
    { weight: "35", grade: "" },
    { weight: "35", grade: "" },
    { weight: "30", grade: "" },
  ]);
  const set = (i: number, patch: Partial<(typeof cuts)[number]>) =>
    setCuts((cs) => cs.map((c, j) => (j === i ? { ...c, ...patch } : c)));

  const parsed = cuts.map((c) => ({ w: Number(c.weight) / 100, g: parseGrade(c.grade) }));
  const totalWeight = parsed.reduce((s, c) => s + (Number.isFinite(c.w) ? c.w : 0), 0);
  const earned = parsed.reduce((s, c) => s + (c.g !== null ? c.g * c.w : 0), 0);
  const missing = parsed.filter((c) => c.g === null).reduce((s, c) => s + c.w, 0);
  const needed = missing > 0 ? (PASSING_GRADE - earned) / missing : null;

  return (
    <div className="space-y-3">
      <div className="space-y-2">
        <div className="grid grid-cols-[auto_1fr_1fr] gap-2 text-xs text-text-2">
          <span className="w-14">Corte</span>
          <span>Peso %</span>
          <span>Nota</span>
        </div>
        {cuts.map((c, i) => (
          <div key={i} className="grid grid-cols-[auto_1fr_1fr] items-center gap-2">
            <span className="w-14 text-sm text-text-2">{i + 1}°</span>
            <Input
              aria-label={`Peso del corte ${i + 1}`}
              type="number"
              min={0}
              max={100}
              value={c.weight}
              onChange={(e) => set(i, { weight: e.target.value })}
              className="font-mono"
            />
            <Input
              aria-label={`Nota del corte ${i + 1}`}
              inputMode="decimal"
              placeholder="—"
              value={c.grade}
              onChange={(e) => set(i, { grade: e.target.value })}
              aria-invalid={badGrade(c.grade)}
              className="font-mono"
            />
          </div>
        ))}
      </div>
      {cuts.some((c) => badGrade(c.grade)) && <FieldError>{GRADE_ERROR}</FieldError>}
      {Math.abs(totalWeight - 1) > 0.001 && (
        <p className="text-xs text-warning">Los pesos suman {Math.round(totalWeight * 100)}%, no 100%.</p>
      )}
      <div className="grid gap-3 sm:grid-cols-2">
        <Result label="Llevas (acumulado de la materia)" value={earned.toFixed(2)} />
        <Result
          label="Necesitas en lo que falta para 3.0"
          value={needed === null ? "—" : needed <= 0 ? "Ya pasaste" : needed > MAX_GRADE ? "No alcanza" : needed.toFixed(2)}
        />
      </div>
    </div>
  );
}

function CalcCard({ title, description, children }: { title: string; description: string; children: React.ReactNode }) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>{title}</CardTitle>
        <CardDescription>{description}</CardDescription>
      </CardHeader>
      <CardContent>{children}</CardContent>
    </Card>
  );
}

export function PensumCalculators({ progress, onGoToMalla }: { progress: PensumProgress; onGoToMalla: () => void }) {
  return (
    <div className="space-y-4">
      {/* Las que usan tu progreso, a la vista. */}
      <div className="grid items-start gap-4 lg:grid-cols-[3fr_2fr]">
        <CalcCard title="Simular el semestre" description="Ponle una nota estimada a lo que estás viendo.">
          <SemesterSimulator progress={progress} onGoToMalla={onGoToMalla} />
        </CalcCard>
        <CalcCard title="Promedio que necesitas" description="Para llegar al acumulado que quieres.">
          <TargetCalculator progress={progress} />
        </CalcCard>
      </div>
      {/* Las sueltas, plegadas: no leen ni guardan nada. */}
      <details className="group rounded-lg border border-border bg-surface px-3">
        <summary className="flex min-h-11 cursor-pointer items-center gap-2 text-sm font-medium text-text">
          <span className="flex-1">Calculadoras sueltas (no se guardan)</span>
          <ChevronDown aria-hidden className="h-4 w-4 text-text-3 transition-transform group-open:rotate-180" />
        </summary>
        <div className="grid items-start gap-4 pb-3 lg:grid-cols-2">
          <CalcCard title="Promedio ponderado" description="Créditos y notas cualesquiera.">
            <FreeCalculator />
          </CalcCard>
          <CalcCard title="Nota de una materia por cortes" description="Cuánto llevas y cuánto te falta para pasar.">
            <CutsCalculator />
          </CalcCard>
        </div>
      </details>
    </div>
  );
}
