"use client";

import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { SectionHeader } from "@/components/ui/section-header";
import { Textarea } from "@/components/ui/textarea";
import type { ProjectNote } from "./types";
import { formatDateTime } from "./utils";

const schema = z.object({
  content: z.string().trim().min(1, "Escribe la nota antes de agregarla").max(5000),
});

type FormValues = z.infer<typeof schema>;

const RECENT = 5;

/** Notas: entradas cronológicas. Solo se crean y se borran, no se editan. */
export function ProjectNotes({
  notes,
  onAdd,
  onDelete,
}: {
  notes: ProjectNote[];
  onAdd: (content: string) => Promise<void>;
  onDelete: (noteId: number) => Promise<void>;
}) {
  const [showAll, setShowAll] = useState(false);
  const shown = showAll ? notes : notes.slice(0, RECENT);

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: { content: "" },
  });

  async function onSubmit(values: FormValues) {
    try {
      await onAdd(values.content.trim());
      reset({ content: "" });
    } catch {
      // El error ya se notifica con un toast desde el contenedor.
    }
  }

  return (
    <section className="rounded-lg border border-border bg-surface p-4">
      <SectionHeader title="Notas" description="Avances, decisiones y pendientes" className="mb-3" />

      <form onSubmit={handleSubmit(onSubmit)} className="space-y-2">
        <Textarea
          rows={2}
          maxLength={5000}
          placeholder="¿Qué avanzaste o decidiste?"
          aria-label="Nueva nota"
          aria-invalid={errors.content ? true : undefined}
          onKeyDown={(e) => {
            if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) {
              e.preventDefault();
              void handleSubmit(onSubmit)();
            }
          }}
          {...register("content")}
        />
        {errors.content ? (
          <p role="alert" className="text-xs text-danger">{errors.content.message}</p>
        ) : null}
        <div className="flex justify-end">
          <Button type="submit" size="sm" disabled={isSubmitting}>
            {isSubmitting ? "Guardando..." : "Agregar nota"}
          </Button>
        </div>
      </form>

      {notes.length === 0 ? (
        <p className="mt-3 text-xs text-text-3">Sin notas todavía. La primera aparecerá aquí.</p>
      ) : (
        <ul className="mt-4 space-y-3">
          {shown.map((note) => (
            <li key={note.id} className="border-t border-border pt-3">
              <div className="flex items-center justify-between gap-3">
                <p className="text-[11px] text-text-3">{formatDateTime(note.createdAt)}</p>
                <Button
                  variant="ghost"
                  size="icon-sm"
                  aria-label={`Eliminar nota del ${formatDateTime(note.createdAt)}`}
                  onClick={() => void onDelete(note.id)}
                  className="shrink-0"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </Button>
              </div>
              <p className="whitespace-pre-wrap break-words text-sm leading-relaxed text-text">
                {note.content}
              </p>
            </li>
          ))}
        </ul>
      )}

      {notes.length > RECENT ? (
        <Button variant="ghost" size="sm" className="mt-2" onClick={() => setShowAll((v) => !v)}>
          {showAll ? "Ver solo las recientes" : `Ver ${notes.length - RECENT} notas anteriores`}
        </Button>
      ) : null}
    </section>
  );
}
