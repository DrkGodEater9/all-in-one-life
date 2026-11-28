"use client";

import { useEffect, useState } from "react";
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
import type { CourseFormValues } from "./types";

const EMPTY: CourseFormValues = {
  name: "",
  description: null,
  imageUrl: null,
  platformUrl: null,
  credUser: null,
  credPassword: null,
  credNotes: null,
};

export function CourseFormDialog({
  open,
  onOpenChange,
  initial,
  onSubmit,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  initial?: Partial<CourseFormValues> | null;
  onSubmit: (values: CourseFormValues) => Promise<void>;
}) {
  const [values, setValues] = useState<CourseFormValues>(EMPTY);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (open) setValues({ ...EMPTY, ...initial });
  }, [open, initial]);

  const set = (key: keyof CourseFormValues, value: string) =>
    setValues((v) => ({ ...v, [key]: value }));

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!values.name.trim()) return;
    setSaving(true);
    try {
      await onSubmit({ ...values, name: values.name.trim() });
      onOpenChange(false);
    } catch {
      // El contenedor ya mostró el toast.
    } finally {
      setSaving(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <form onSubmit={handleSubmit} className="flex min-h-0 flex-1 flex-col">
          <DialogHeader>
            <DialogTitle>{initial?.name ? "Editar curso" : "Nuevo curso"}</DialogTitle>
            <DialogDescription>
              Los grupos y subgrupos se agregan dentro del curso.
            </DialogDescription>
          </DialogHeader>
          <DialogBody className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="course-name">Nombre</Label>
              <Input
                id="course-name"
                value={values.name}
                maxLength={200}
                onChange={(e) => set("name", e.target.value)}
                placeholder="Ej. Beca de desarrollo web"
                autoFocus
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="course-desc">Descripción (opcional)</Label>
              <Textarea
                id="course-desc"
                rows={2}
                value={values.description ?? ""}
                onChange={(e) => set("description", e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="course-img">Imagen (URL, opcional)</Label>
              <Input
                id="course-img"
                value={values.imageUrl ?? ""}
                onChange={(e) => set("imageUrl", e.target.value)}
                placeholder="https://…"
              />
            </div>

            <div className="space-y-3 rounded-md border border-border p-3">
              <p className="text-xs text-text-2">
                Credenciales para entrar a la plataforma (para que no se te olviden).
              </p>
              <div className="space-y-1.5">
                <Label htmlFor="course-url">Enlace de la plataforma</Label>
                <Input
                  id="course-url"
                  value={values.platformUrl ?? ""}
                  onChange={(e) => set("platformUrl", e.target.value)}
                  placeholder="https://…"
                />
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="course-user">Usuario / correo</Label>
                  <Input
                    id="course-user"
                    value={values.credUser ?? ""}
                    onChange={(e) => set("credUser", e.target.value)}
                    autoComplete="off"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="course-pass">Contraseña</Label>
                  <Input
                    id="course-pass"
                    value={values.credPassword ?? ""}
                    onChange={(e) => set("credPassword", e.target.value)}
                    autoComplete="off"
                  />
                </div>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="course-notes">Notas</Label>
                <Textarea
                  id="course-notes"
                  rows={2}
                  value={values.credNotes ?? ""}
                  onChange={(e) => set("credNotes", e.target.value)}
                />
              </div>
            </div>
          </DialogBody>
          <DialogFooter>
            <Button type="button" variant="secondary" onClick={() => onOpenChange(false)}>
              Cancelar
            </Button>
            <Button type="submit" disabled={saving || !values.name.trim()}>
              {saving ? "Guardando..." : "Guardar"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
