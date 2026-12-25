import * as React from "react";
import { Label } from "@/components/ui";

/** Alto y ancho de las hojas de detalle: en celular ocupan casi toda la pantalla. */
export const DETAIL_DIALOG =
  "max-sm:h-[calc(100dvh-1rem-env(safe-area-inset-top)-env(safe-area-inset-bottom))] max-sm:w-[calc(100%-1rem)]";

/** El <form> debe poder encogerse para que el cuerpo del diálogo haga scroll y el pie no se corte. */
export const DIALOG_FORM = "flex min-h-0 flex-col";

/** Atributos que enlazan un control con su error o ayuda. */
export function fieldProps(id: string, error?: string, hasHint = false) {
  return {
    id,
    "aria-invalid": error ? true : undefined,
    "aria-describedby": error || hasHint ? `${id}-help` : undefined,
  };
}

export interface FieldProps {
  id: string;
  label: string;
  optional?: boolean;
  error?: string;
  hint?: React.ReactNode;
  children: React.ReactNode;
}

/** Etiqueta arriba, control y, justo debajo, el error (o la ayuda). */
export function Field({ id, label, optional, error, hint, children }: FieldProps) {
  return (
    <div className="min-w-0 space-y-1.5">
      <Label htmlFor={id}>
        {label}
        {optional ? <span className="font-normal text-text-3"> (opcional)</span> : null}
      </Label>
      {children}
      {error ? (
        <p id={`${id}-help`} role="alert" className="text-xs text-danger">
          {error}
        </p>
      ) : hint ? (
        <p id={`${id}-help`} className="text-xs text-text-3">
          {hint}
        </p>
      ) : null}
    </div>
  );
}
