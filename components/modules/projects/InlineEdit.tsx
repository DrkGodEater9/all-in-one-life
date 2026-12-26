"use client";

import { useEffect, useRef, useState, type ChangeEvent, type KeyboardEvent } from "react";
import { Pencil } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

/**
 * Edición inline: se guarda al salir del campo (blur) o con Enter
 * (Cmd/Ctrl+Enter en el modo multilínea) y se cancela con Escape.
 * `onSave` debe lanzar si la petición falla; en ese caso se restaura el valor
 * original y el campo vuelve a modo lectura.
 */
export function InlineEdit({
  value,
  onSave,
  multiline = false,
  wrap = false,
  placeholder = "Sin contenido",
  label,
  displayClassName,
  inputClassName,
  maxLength,
}: {
  value: string;
  onSave: (next: string) => Promise<void>;
  multiline?: boolean;
  /** Una sola línea lógica que se ve completa: Enter guarda, el texto se ajusta. */
  wrap?: boolean;
  placeholder?: string;
  label: string;
  displayClassName?: string;
  inputClassName?: string;
  maxLength?: number;
}) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(value);
  const [saving, setSaving] = useState(false);
  const skipBlur = useRef(false);
  const inFlight = useRef(false);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);

  useEffect(() => {
    if (!editing) setDraft(value);
  }, [value, editing]);

  // Textarea que se expande con el contenido.
  useEffect(() => {
    const el = textareaRef.current;
    if (!editing || !el) return;
    el.style.height = "auto";
    el.style.height = `${el.scrollHeight}px`;
  }, [draft, editing]);

  async function commit() {
    if (inFlight.current) return;
    const next = draft.trim();
    if (next === value.trim()) {
      setEditing(false);
      setDraft(value);
      return;
    }
    inFlight.current = true;
    setSaving(true);
    try {
      await onSave(next);
      setEditing(false);
    } catch {
      setDraft(value);
      setEditing(false);
    } finally {
      inFlight.current = false;
      setSaving(false);
    }
  }

  function cancel() {
    skipBlur.current = true;
    setDraft(value);
    setEditing(false);
  }

  const sharedClass = cn(
    "w-full rounded-md border border-border bg-surface-2 px-3 py-2 text-text",
    "focus-visible:outline-none focus-visible:border-accent focus-visible:ring-1 focus-visible:ring-accent/40",
    "disabled:opacity-60",
    inputClassName
  );

  if (!editing) {
    return (
      <button
        type="button"
        onClick={() => {
          skipBlur.current = false;
          setEditing(true);
        }}
        aria-label={`Editar ${label}`}
        className={cn(
          "group -mx-2 flex w-full items-start gap-2 rounded-md px-2 py-1 text-left transition-colors hover:bg-surface-2 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-accent",
          !value ? "text-text-3" : undefined,
          displayClassName
        )}
      >
        <span className={cn("min-w-0 flex-1 break-words", multiline && "whitespace-pre-wrap")}>
          {value || placeholder}
        </span>
        <Pencil className="hover-reveal mt-1 h-3.5 w-3.5 shrink-0 text-text-3" aria-hidden />
      </button>
    );
  }

  function handleBlur() {
    if (skipBlur.current) {
      skipBlur.current = false;
      return;
    }
    void commit();
  }

  const commonProps = {
    autoFocus: true,
    disabled: saving,
    maxLength,
    value: draft,
    "aria-label": label,
  };

  if (multiline) {
    // Se guarda al salir del conjunto campo + botones, no al pasar entre ellos.
    return (
      <div
        className="space-y-2"
        onBlur={(e) => {
          if (e.currentTarget.contains(e.relatedTarget)) return;
          handleBlur();
        }}
      >
        <textarea
          {...commonProps}
          ref={textareaRef}
          rows={3}
          placeholder={placeholder}
          className={cn(sharedClass, "resize-none text-sm leading-relaxed")}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Escape") {
              e.preventDefault();
              cancel();
            }
            if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) {
              e.preventDefault();
              skipBlur.current = true;
              void commit();
            }
          }}
        />
        <div className="flex justify-end gap-2">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            disabled={saving}
            onMouseDown={(e) => e.preventDefault()}
            onClick={cancel}
          >
            Cancelar
          </Button>
          <Button
            type="button"
            variant="secondary"
            size="sm"
            disabled={saving}
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => {
              skipBlur.current = true;
              void commit();
            }}
          >
            {saving ? "Guardando..." : "Guardar cambios"}
          </Button>
        </div>
      </div>
    );
  }

  const fieldProps = {
    ...commonProps,
    onBlur: handleBlur,
    placeholder,
    onChange: (e: ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
      setDraft(e.target.value.replace(/[\r\n]+/g, " ")),
    onKeyDown: (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        cancel();
      }
      if (e.key === "Enter") {
        e.preventDefault();
        skipBlur.current = true;
        void commit();
      }
    },
  };

  return wrap ? (
    <textarea
      {...fieldProps}
      ref={textareaRef}
      rows={1}
      className={cn(sharedClass, "block resize-none overflow-hidden", displayClassName)}
    />
  ) : (
    <input {...fieldProps} type="text" className={cn(sharedClass, displayClassName)} />
  );
}
