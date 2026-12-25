"use client";

import { useId, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";

export interface ConceptDraft {
  term: string;
  definition: string;
  topic: string;
}

export interface ConceptValues {
  term: string;
  definition: string;
  topic: string | null;
}

export const EMPTY_DRAFT: ConceptDraft = { term: "", definition: "", topic: "" };

interface Props {
  open: boolean;
  editing: boolean;
  draft: ConceptDraft;
  topics: string[];
  onChange: (draft: ConceptDraft) => void;
  /** X, Esc o toque fuera: se cierra conservando lo escrito. */
  onClose: () => void;
  /** Botón "Cancelar": descarta lo escrito. */
  onCancel: () => void;
  /** Debe lanzar si no se pudo guardar, para dejar el formulario abierto. */
  onSubmit: (values: ConceptValues) => Promise<void>;
}

/** Alta y edición de un concepto. En celular ocupa toda la pantalla. */
export function ConceptFormDialog({ open, onClose, ...props }: Props) {
  const [saving, setSaving] = useState(false);
  // Sin DialogTrigger, Radix no sabe a dónde devolver el foco al cerrar.
  const opener = useRef<HTMLElement | null>(null);

  return (
    <Dialog open={open} onOpenChange={(next) => !next && !saving && onClose()}>
      <DialogContent
        aria-describedby={undefined}
        onOpenAutoFocus={() => {
          opener.current = document.activeElement as HTMLElement | null;
        }}
        onCloseAutoFocus={(e) => {
          e.preventDefault();
          opener.current?.focus();
        }}
        className="max-sm:h-[100dvh] max-sm:max-h-[100dvh] max-sm:w-full max-sm:rounded-none max-sm:border-0 max-sm:pt-[env(safe-area-inset-top)]"
      >
        <DialogHeader>
          <DialogTitle>{props.editing ? "Editar concepto" : "Nuevo concepto"}</DialogTitle>
        </DialogHeader>
        <ConceptForm {...props} saving={saving} setSaving={setSaving} />
      </DialogContent>
    </Dialog>
  );
}

function ConceptForm({
  editing,
  draft,
  topics,
  onChange,
  onCancel,
  onSubmit,
  saving,
  setSaving,
}: Omit<Props, "open" | "onClose"> & { saving: boolean; setSaving: (v: boolean) => void }) {
  const id = useId();
  const termRef = useRef<HTMLInputElement>(null);
  const definitionRef = useRef<HTMLTextAreaElement>(null);
  const [submitted, setSubmitted] = useState(false);
  const [left, setLeft] = useState({ term: false, definition: false });
  const [typed, setTyped] = useState({ term: false, definition: false });

  const missingTerm = draft.term.trim() === "";
  const missingDefinition = draft.definition.trim() === "";
  // Se avisa al enviar, o al salir de un campo donde se escribió y quedó vacío.
  const termError = missingTerm && (submitted || (left.term && typed.term));
  const definitionError =
    missingDefinition && (submitted || (left.definition && typed.definition));

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSubmitted(true);
    if (missingTerm) return termRef.current?.focus();
    if (missingDefinition) return definitionRef.current?.focus();
    setSaving(true);
    try {
      await onSubmit({
        term: draft.term.trim(),
        definition: draft.definition.trim(),
        topic: draft.topic.trim() || null,
      });
    } catch {
      // El contenedor ya mostró el toast.
    } finally {
      setSaving(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} noValidate className="flex min-h-0 flex-1 flex-col">
      <DialogBody className="space-y-4">
        <div className="space-y-1.5">
          <Label htmlFor={`${id}-term`}>Concepto</Label>
          <Input
            ref={termRef}
            id={`${id}-term`}
            value={draft.term}
            maxLength={200}
            autoComplete="off"
            aria-required
            aria-invalid={termError}
            aria-describedby={termError ? `${id}-term-error` : undefined}
            onChange={(e) => {
              setTyped((t) => ({ ...t, term: true }));
              onChange({ ...draft, term: e.target.value });
            }}
            onBlur={() => setLeft((l) => ({ ...l, term: true }))}
          />
          {termError ? (
            <p id={`${id}-term-error`} className="text-xs text-danger">
              Escribe el concepto.
            </p>
          ) : null}
        </div>

        <div className="space-y-1.5">
          <Label htmlFor={`${id}-definition`}>Explicación</Label>
          <Textarea
            ref={definitionRef}
            id={`${id}-definition`}
            value={draft.definition}
            rows={8}
            maxLength={10000}
            aria-required
            aria-invalid={definitionError}
            aria-describedby={definitionError ? `${id}-definition-error` : undefined}
            onChange={(e) => {
              setTyped((t) => ({ ...t, definition: true }));
              onChange({ ...draft, definition: e.target.value });
            }}
            onBlur={() => setLeft((l) => ({ ...l, definition: true }))}
          />
          {definitionError ? (
            <p id={`${id}-definition-error`} className="text-xs text-danger">
              Escribe la explicación.
            </p>
          ) : null}
        </div>

        <div className="space-y-1.5">
          <Label htmlFor={`${id}-topic`}>
            Área <span className="normal-case text-text-3">(opcional)</span>
          </Label>
          <Input
            id={`${id}-topic`}
            value={draft.topic}
            maxLength={80}
            autoComplete="off"
            list={`${id}-topics`}
            className="sm:max-w-xs"
            onChange={(e) => onChange({ ...draft, topic: e.target.value })}
          />
          <datalist id={`${id}-topics`}>
            {topics.map((t) => (
              <option key={t} value={t} />
            ))}
          </datalist>
        </div>
      </DialogBody>
      <DialogFooter>
        <Button type="button" variant="ghost" onClick={onCancel} disabled={saving}>
          Cancelar
        </Button>
        <Button type="submit" disabled={saving}>
          {saving ? "Guardando..." : editing ? "Guardar cambios" : "Guardar concepto"}
        </Button>
      </DialogFooter>
    </form>
  );
}
