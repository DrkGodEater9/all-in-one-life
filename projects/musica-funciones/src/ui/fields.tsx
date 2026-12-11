import { useId, useState, type ReactNode } from 'react';

interface NumberFieldProps {
  label: string;
  value: number | null;
  onChange: (v: number | null) => void;
  min?: number;
  max?: number;
  step?: number;
  /** Si se permite dejarlo vacío (null = automático / infinito). */
  allowEmpty?: boolean;
  placeholder?: string;
  hint?: string;
}

/**
 * Campo numérico que deja escribir libremente ("-", "0.") y solo confirma valores válidos,
 * recortados al rango permitido.
 */
export function NumberField({
  label,
  value,
  onChange,
  min,
  max,
  step = 1,
  allowEmpty,
  placeholder,
  hint,
}: NumberFieldProps) {
  const id = useId();
  const [draft, setDraft] = useState(value === null ? '' : String(value));
  const [lastValue, setLastValue] = useState(value);
  // Si el valor cambia desde fuera (cargar un proyecto), se actualiza el texto.
  if (lastValue !== value) {
    setLastValue(value);
    setDraft(value === null ? '' : String(value));
  }

  const commit = (text: string) => {
    if (text.trim() === '') {
      if (allowEmpty) onChange(null);
      else setDraft(value === null ? '' : String(value));
      return;
    }
    const n = Number(text);
    if (!Number.isFinite(n)) return;
    const clamped = Math.min(max ?? Infinity, Math.max(min ?? -Infinity, n));
    onChange(clamped);
  };

  return (
    <label className="field" htmlFor={id}>
      <span>{label}</span>
      <input
        id={id}
        type="number"
        inputMode="decimal"
        value={draft}
        min={min}
        max={max}
        step={step}
        placeholder={placeholder}
        title={hint}
        onChange={(e) => {
          setDraft(e.target.value);
          const n = Number(e.target.value);
          if (
            e.target.value !== '' &&
            Number.isFinite(n) &&
            (min === undefined || n >= min) &&
            (max === undefined || n <= max)
          ) {
            setLastValue(n); // evita que el texto en edición ("1.") se reemplace por "1"
            onChange(n);
          }
        }}
        onBlur={(e) => commit(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter') commit(e.currentTarget.value);
        }}
      />
    </label>
  );
}

interface SelectFieldProps<T extends string | number> {
  label: string;
  value: T;
  options: readonly { value: T; label: string }[];
  onChange: (v: T) => void;
}

export function SelectField<T extends string | number>({
  label,
  value,
  options,
  onChange,
}: SelectFieldProps<T>) {
  const id = useId();
  return (
    <label className="field" htmlFor={id}>
      <span>{label}</span>
      <select
        id={id}
        value={String(value)}
        onChange={(e) => {
          const found = options.find((o) => String(o.value) === e.target.value);
          if (found) onChange(found.value);
        }}
      >
        {options.map((o) => (
          <option key={String(o.value)} value={String(o.value)}>
            {o.label}
          </option>
        ))}
      </select>
    </label>
  );
}

interface RangeFieldProps {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  onChange: (v: number) => void;
  format?: (v: number) => string;
  children?: ReactNode;
}

export function RangeField({
  label,
  value,
  min,
  max,
  step,
  onChange,
  format,
  children,
}: RangeFieldProps) {
  const id = useId();
  const text = format ? format(value) : String(value);
  return (
    <div className="field range-field">
      <label htmlFor={id}>
        <span>{label}</span>
        <output htmlFor={id}>{text}</output>
      </label>
      <input
        id={id}
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        aria-valuetext={text}
        onChange={(e) => onChange(Number(e.target.value))}
      />
      {children}
    </div>
  );
}

export function CheckField({
  label,
  checked,
  onChange,
}: {
  label: string;
  checked: boolean;
  onChange: (v: boolean) => void;
}) {
  return (
    <label className="check">
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} />
      <span>{label}</span>
    </label>
  );
}
