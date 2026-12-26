"use client";

import { useRef, useState } from "react";
import { api, ApiClientError } from "@/lib/api";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "@/components/ui/use-toast";
import { TagPicker } from "@/components/modules/projects/TagPicker";
import type { BlogPost } from "./types";

export function BlogFormDialog({
  open,
  onOpenChange,
  tagSuggestions,
  onCreated,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  tagSuggestions: string[];
  onCreated: (post: BlogPost) => void;
}) {
  // El borrador sobrevive a cerrar el diálogo; solo se vacía al crear o al pedirlo.
  const [title, setTitle] = useState("");
  const [content, setContent] = useState("");
  const [tags, setTags] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);
  const [titleError, setTitleError] = useState(false);
  const titleRef = useRef<HTMLInputElement>(null);

  const hasDraft = title !== "" || content !== "" || tags.length > 0;

  function clear() {
    setTitle("");
    setContent("");
    setTags([]);
    setTitleError(false);
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!title.trim()) {
      setTitleError(true);
      titleRef.current?.focus();
      return;
    }
    setSaving(true);
    try {
      const post = await api.post<BlogPost>("/blog", { title, content, tags });
      onCreated(post);
      clear();
      onOpenChange(false);
      toast({ title: "Entrada creada", description: post.title });
    } catch (err) {
      toast({
        variant: "destructive",
        title: "No se pudo crear la entrada",
        description: err instanceof ApiClientError ? err.message : "Tu texto sigue aquí. Intenta de nuevo.",
      });
    } finally {
      setSaving(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-2xl max-sm:left-0 max-sm:top-0 max-sm:h-[100dvh] max-sm:max-h-none max-sm:w-full max-sm:max-w-none max-sm:translate-x-0 max-sm:translate-y-0 max-sm:!animate-none max-sm:rounded-none max-sm:border-0 max-sm:pt-[env(safe-area-inset-top)]">
        <DialogHeader>
          <DialogTitle>Nueva entrada</DialogTitle>
          <DialogDescription>Los documentos se agregan después, dentro de la entrada.</DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} noValidate className="flex min-h-0 flex-1 flex-col">
          <DialogBody className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="blog-title">Título</Label>
              <Input
                ref={titleRef}
                id="blog-title"
                autoFocus
                required
                value={title}
                maxLength={200}
                onChange={(e) => {
                  setTitle(e.target.value);
                  setTitleError(false);
                }}
                aria-invalid={titleError}
                aria-describedby={titleError ? "blog-title-error" : undefined}
                placeholder="Ej. Reunión del grupo: avances de octubre"
              />
              {titleError ? (
                <p id="blog-title-error" role="alert" className="text-xs text-danger">
                  Escribe un título para crear la entrada.
                </p>
              ) : null}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="blog-content">
                Contenido <span className="font-normal text-text-3">(opcional)</span>
              </Label>
              <Textarea
                id="blog-content"
                rows={10}
                value={content}
                onChange={(e) => setContent(e.target.value)}
                maxLength={50000}
                placeholder="Notas, acta, ideas…"
              />
            </div>

            <div role="group" aria-labelledby="blog-tags-label" className="space-y-1.5">
              <p id="blog-tags-label" className="text-xs font-medium uppercase tracking-wide text-text-2">
                Etiquetas <span className="font-normal text-text-3">(opcional)</span>
              </p>
              <TagPicker
                maxTags={10}
                value={tags}
                onChange={setTags}
                suggestions={tagSuggestions.map((name, i) => ({ id: i, name, createdAt: "" }))}
              />
            </div>
          </DialogBody>

          <DialogFooter>
            {hasDraft ? (
              <Button type="button" variant="ghost" onClick={clear} disabled={saving} className="sm:mr-auto">
                Vaciar borrador
              </Button>
            ) : null}
            <Button type="button" variant="secondary" onClick={() => onOpenChange(false)} disabled={saving}>
              {hasDraft ? "Cerrar y seguir luego" : "Cancelar"}
            </Button>
            <Button type="submit" disabled={saving}>
              {saving ? "Creando..." : "Crear entrada"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
