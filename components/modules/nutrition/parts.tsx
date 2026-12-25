/** Piezas compartidas entre las pantallas de Nutrición. */
import { formatNumber } from "@/lib/utils";
import { MEAL_LABELS, MEAL_TYPES, type Macros, type MealType } from "./types";

/** Comida sugerida según la hora, para no tener que elegirla cada vez. */
export function guessMealType(): MealType {
  const h = new Date().getHours();
  if (h < 11) return "breakfast";
  if (h < 16) return "lunch";
  if (h < 21) return "dinner";
  return "snack";
}

/** Botones de opción en fila: todas las opciones a la vista, una elegida. */
export function Segmented<T extends string>({
  label,
  options,
  value,
  onChange,
}: {
  label: string;
  options: ReadonlyArray<{ value: T; label: string }>;
  value: T | null;
  onChange: (value: T) => void;
}) {
  return (
    <div
      role="group"
      aria-label={label}
      className="grid auto-cols-fr grid-flow-col gap-1 rounded-md border border-border bg-surface p-1"
    >
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          aria-pressed={value === o.value}
          onClick={() => onChange(o.value)}
          className={
            "min-h-8 rounded-sm px-1 py-1.5 text-xs font-medium transition-colors [@media(pointer:coarse)]:min-h-10 " +
            (value === o.value ? "bg-surface-2 text-text" : "text-text-2 hover:text-text")
          }
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

export const MEAL_OPTIONS = MEAL_TYPES.map((t) => ({ value: t, label: MEAL_LABELS[t] }));

/** Calorías grandes y los tres macros debajo, con su nombre completo. */
export function MacroSummary({ totals }: { totals: Macros }) {
  const macros = [
    { label: "Proteína", value: totals.proteinG, color: "text-green" },
    { label: "Carbos", value: totals.carbsG, color: "text-yellow" },
    { label: "Grasa", value: totals.fatG, color: "text-accent" },
  ];
  return (
    <div className="rounded-md border border-border p-3">
      <p className="flex items-baseline justify-center gap-1.5">
        <span className="font-mono text-2xl text-text">{formatNumber(Math.round(totals.kcal))}</span>
        <span className="text-xs text-text-3">kcal</span>
      </p>
      <dl className="mt-2 grid grid-cols-3 gap-2 text-center">
        {macros.map((m) => (
          <div key={m.label} className="flex flex-col-reverse">
            <dt className="text-[11px] text-text-3">{m.label} (g)</dt>
            <dd className={`font-mono text-sm ${m.color}`}>{formatNumber(Math.round(m.value))}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}
