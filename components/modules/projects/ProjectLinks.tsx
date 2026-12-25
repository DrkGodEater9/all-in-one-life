"use client";

import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { ExternalLink, Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { SectionHeader } from "@/components/ui/section-header";
import type { ProjectLink } from "./types";
import { hostnameOf } from "./utils";

const schema = z.object({
  title: z.string().trim().max(120).optional(),
  // Se acepta "github.com/algo": se completa con https://
  url: z
    .string()
    .trim()
    .transform((v) => (!v || /^[a-z][a-z0-9+.-]*:\/\//i.test(v) ? v : `https://${v}`))
    .pipe(
      z
        .string()
        .max(2000)
        .regex(/^https?:\/\/[^\s/]*(\.|localhost)[^\s]*$/i, "Escribe una dirección web, como github.com/usuario")
    ),
});

type FormValues = z.infer<typeof schema>;

export function ProjectLinks({
  links,
  onAdd,
  onDelete,
  title = "Enlaces",
  description = "Referencias, repositorios, documentos",
}: {
  links: Pick<ProjectLink, "id" | "title" | "url">[];
  title?: string;
  description?: string;
  onAdd: (values: { title: string | null; url: string }) => Promise<void>;
  onDelete: (linkId: number) => Promise<void>;
}) {
  const [adding, setAdding] = useState(false);
  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: { title: "", url: "" },
  });

  async function onSubmit(values: FormValues) {
    try {
      await onAdd({
        title: values.title?.trim() ? values.title.trim() : null,
        url: values.url.trim(),
      });
      reset({ title: "", url: "" });
      setAdding(false);
    } catch {
      // El error ya se notifica con un toast desde el contenedor.
    }
  }

  return (
    <section className="rounded-lg border border-border bg-surface p-4">
      <SectionHeader title={title} description={description} className="mb-3" />

      {links.length === 0 ? (
        adding ? null : <p className="mb-3 text-xs text-text-3">Nada guardado todavía.</p>
      ) : (
        <ul className="mb-3 space-y-2">
          {links.map((link) => (
            <li
              key={link.id}
              className="flex items-center justify-between gap-2 rounded-md border border-border bg-surface-2 px-3 py-2"
            >
              <a
                href={link.url}
                target="_blank"
                rel="noreferrer noopener"
                title={link.url}
                className="min-w-0 flex-1 rounded-sm focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-accent"
              >
                <span className="flex items-center gap-1.5 text-sm text-text transition-colors hover:text-accent">
                  <span className="truncate">{link.title || hostnameOf(link.url)}</span>
                  <ExternalLink className="h-3 w-3 shrink-0 text-text-3" aria-hidden />
                </span>
                <span className="block truncate text-[11px] text-text-3">
                  {link.title ? hostnameOf(link.url) : link.url}
                </span>
              </a>
              <Button
                variant="ghost"
                size="icon-sm"
                aria-label={`Eliminar enlace ${link.title || hostnameOf(link.url)}`}
                onClick={() => void onDelete(link.id)}
                className="shrink-0"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </Button>
            </li>
          ))}
        </ul>
      )}

      {adding ? (
        <form onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-3">
          <div className="space-y-1.5">
            <Label htmlFor="link-url">Dirección web</Label>
            <Input
              id="link-url"
              autoFocus
              placeholder="https://..."
              inputMode="url"
              autoCapitalize="none"
              autoCorrect="off"
              autoComplete="off"
              spellCheck={false}
              maxLength={2000}
              aria-invalid={errors.url ? true : undefined}
              {...register("url")}
            />
            {errors.url ? (
              <p role="alert" className="text-xs text-danger">{errors.url.message}</p>
            ) : null}
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="link-title">Nombre (opcional)</Label>
            <Input id="link-title" maxLength={120} {...register("title")} />
          </div>
          <div className="flex justify-end gap-2">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              disabled={isSubmitting}
              onClick={() => {
                reset({ title: "", url: "" });
                setAdding(false);
              }}
            >
              Cancelar
            </Button>
            <Button type="submit" variant="secondary" size="sm" disabled={isSubmitting}>
              {isSubmitting ? "Guardando..." : "Guardar enlace"}
            </Button>
          </div>
        </form>
      ) : (
        <Button variant="outline" size="sm" onClick={() => setAdding(true)}>
          <Plus className="h-4 w-4" />
          Agregar enlace
        </Button>
      )}
    </section>
  );
}
