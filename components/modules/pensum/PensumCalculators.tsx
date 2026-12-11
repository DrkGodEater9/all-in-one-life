"use client";

import * as React from "react";
import { Plus, Trash2 } from "lucide-react";
import { Button, Card, CardContent, CardDescription, CardHeader, CardTitle, Input, Label } from "@/components/ui";
import { cn } from "@/lib/utils";
import { MAX_GRADE, PASSING_GRADE, resolveSlot } from "./catalog";
import {
  formatAvg,
  gradedCredits,
  parseGrade,
  requiredAverage,
  summarize,
  takenRows,
  weightedAverage,
  type PensumProgress,
} from "./utils";

const gradeTone = (n: number | null) =>
  n === null ? "text-text-3" : n >= PASSING_GRADE ? "text-success" : "text-danger";

function Result({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <div className="rounded-md border border-border bg-surface-2 p-3">
      <p className="text-xs text-text-2">{label}</p>
      <p className="mt-0.5 font-mono text-2xl tabular-nums text-text">{value}</p>
      {hint && <p className="mt-0.5 text-xs text-text-3">{hint}</p>}
    </div>
  );
}

/** Materias en curso con una nota estimada → promedio del semestre y acumulado proyectados. */
function SemesterSimulator({ progress }: { progress: PensumProgress }) {
  const inProgress = takenRows(progress).filter((r) => r.course.status === "cursando");
  const [guess, setGuess] = React.useState<Record<string, string>>({});

  if (inProgress.length === 0) {
    return (
      <p className="text-sm text-text-2">
        No tienes materias “en curso”. Márcalas en la malla dejando la nota vacía y aquí puedes
        simular cómo te quedaría el semestre.
      </p>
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
              <p className="truncate text-sm text-text">
                {course.name ?? resolveSlot(slot, progress.route).name}
              </p>
              <p className="text-xs text-text-3">
                Sem. {course.period} · {slot.credits} cr
              </p>
            </div>
            <Input
              aria-label={`Nota estimada de ${resolveSlot(slot, progress.route).name}`}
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
          <Label htmlFor="calc-target">Acumulado que quieres</Label>
          <Input
            id="calc-target"
            inputMode="decimal"
            value={target}
            onChange={(e) => setTarget(e.target.value)}
            className="font-mono"
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="calc-pending">Créditos que vas a ver</Label>
          <Input
            id="calc-pending"
            type="number"
            min={1}
            value={pending}
            onChange={(e) => setPending(e.target.value)}
            className="font-mono"
          />
        </div>
      </div>
      <p className="text-xs text-text-3">
        Acumulado actual {formatAvg(summary.average)} con {credits} créditos calificados.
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
              className="font-mono"
            />
          </div>
        ))}
      </div>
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

export function PensumCalculators({ progress }: { progress: PensumProgress }) {
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <Card>
        <CardHeader>
          <CardTitle>Simular el semestre</CardTitle>
          <CardDescription>Ponle una nota estimada a lo que estás viendo.</CardDescription>
        </CardHeader>
        <CardContent>
          <SemesterSimulator progress={progress} />
        </CardContent>
      </Card>
      <Card>
        <CardHeader>
          <CardTitle>Nota que necesitas</CardTitle>
          <CardDescription>Para llegar a un promedio acumulado.</CardDescription>
        </CardHeader>
        <CardContent>
          <TargetCalculator progress={progress} />
        </CardContent>
      </Card>
      <Card>
        <CardHeader>
          <CardTitle>Promedio ponderado libre</CardTitle>
          <CardDescription>Créditos y notas cualesquiera; no se guarda.</CardDescription>
        </CardHeader>
        <CardContent>
          <FreeCalculator />
        </CardContent>
      </Card>
      <Card>
        <CardHeader>
          <CardTitle>Nota de una materia por cortes</CardTitle>
          <CardDescription>Cuánto llevas y cuánto te falta para pasar.</CardDescription>
        </CardHeader>
        <CardContent>
          <CutsCalculator />
        </CardContent>
      </Card>
    </div>
  );
}

export { gradeTone };
