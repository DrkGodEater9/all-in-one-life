"use client";

import * as React from "react";
import { Input } from "@/components/ui";

/** Número editable: deja borrar y escribir libremente; ajusta al salir. */
export function NumInput({
  value,
  min,
  max,
  step = 1,
  onCommit,
  ...rest
}: {
  value: number;
  min: number;
  max: number;
  step?: number;
  onCommit: (n: number) => void;
} & Omit<React.ComponentProps<typeof Input>, "value" | "onChange" | "min" | "max" | "step">) {
  const [text, setText] = React.useState(String(value));
  React.useEffect(() => setText(String(value)), [value]);
  const parse = (v: string) => (step < 1 ? Number(v) : Math.floor(Number(v)));
  return (
    <Input
      {...rest}
      type="number"
      inputMode={step < 1 ? "decimal" : "numeric"}
      min={min}
      max={max}
      // Con decimales usamos "any": el navegador valida (valor - min) múltiplo de step,
      // y con min=0.1 y step=0.5 solo dejaba 0.6, 1.1… (el 1 no se podía guardar).
      step={step < 1 ? "any" : step}
      value={text}
      onChange={(e) => {
        setText(e.target.value);
        const n = parse(e.target.value);
        if (e.target.value !== "" && Number.isFinite(n) && n >= min && n <= max) onCommit(n);
      }}
      onBlur={() => {
        const n = parse(text);
        const clamped = Number.isFinite(n) && text !== "" ? Math.min(max, Math.max(min, n)) : value;
        setText(String(clamped));
        onCommit(clamped);
      }}
    />
  );
}
