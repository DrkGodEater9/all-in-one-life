"use client";

import { useEffect, useState } from "react";
import { ChevronDown, Eye, EyeOff } from "lucide-react";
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
  const [nameError, setNameError] = useState(false);
  const [showPass, setShowPass] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);
  const editing = Boolean(initial?.name);

  useEffect(() => {
    if (!open) return;
    setValues({ ...EMPTY, ...initial });
    setNameError(false);
    setShowPass(false);
    setMoreOpen(Boolean(initial?.description || initial?.imageUrl));
  }, [open, initial]);

  const set = (key: keyof CourseFormValues, value: string) =>
    setValues((v) => ({ ...v, [key]: value }));

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!values.name.trim()) {
      setNameError(true);
      document.getElementById("course-name")?.focus();
      return;
    }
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
      <DialogContent {...(editing ? { "aria-describedby": undefined } : {})}>
        <form onSubmit={handleSubmit} noValidate className="flex min-h-0 flex-1 flex-col">
          <DialogHeader>
            <DialogTitle>{editing ? "Editar curso" : "Nuevo curso"}</DialogTitle>
            {editing ? null : (
              <DialogDescription>Solo el nombre es obligatorio. El contenido se agrega después.</DialogDescription>
            )}
          </DialogHeader>
          <DialogBody className="space-y-5">
            <div className="space-y-1.5">
              <Label htmlFor="course-name">Nombre</Label>
              <Input
                id="course-name"
                value={values.name}
                maxLength={200}
                onChange={(e) => {
                  set("name", e.target.value);
                  if (e.target.value.trim()) setNameError(false);
                }}
                placeholder="Ej. Beca de desarrollo web"
                autoFocus
                aria-invalid={nameError}
                aria-describedby={nameError ? "course-name-error" : undefined}
              />
              {nameError ? (
                <p id="course-name-error" role="alert" className="text-xs text-danger">
                  Escribe el nombre del curso.
                </p>
              ) : null}
            </div>

            <fieldset className="space-y-3">
              <legend className="mb-2 text-sm font-medium text-text">
                Datos de acceso <span className="font-normal text-text-3">(opcional)</span>
              </legend>
              <div className="space-y-1.5">
                <Label htmlFor="course-url">Enlace de la plataforma</Label>
                <Input
                  id="course-url"
                  value={values.platformUrl ?? ""}
                  onChange={(e) => set("platformUrl", e.target.value)}
                  inputMode="url"
                  autoCapitalize="none"
                  placeholder="https://…"
                />
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="course-user">Usuario o correo</Label>
                <Input
                  id="course-user"
                  value={values.credUser ?? ""}
                  onChange={(e) => set("credUser", e.target.value)}
                  autoComplete="off"
                  autoCapitalize="none"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="course-pass">Contraseña</Label>
                <div className="flex gap-1">
                  <Input
                    id="course-pass"
                    type={showPass ? "text" : "password"}
                    value={values.credPassword ?? ""}
                    onChange={(e) => set("credPassword", e.target.value)}
                    autoComplete="new-password"
                  />
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    aria-label={showPass ? "Ocultar contraseña" : "Ver contraseña"}
                    onClick={() => setShowPass((v) => !v)}
                  >
                    {showPass ? <EyeOff /> : <Eye />}
                  </Button>
                </div>
              </div>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="course-notes">Notas de acceso</Label>
                <Textarea
                  id="course-notes"
                  rows={2}
                  value={values.credNotes ?? ""}
                  onChange={(e) => set("credNotes", e.target.value)}
                />
              </div>
            </fieldset>

            <details className="group" open={moreOpen} onToggle={(e) => setMoreOpen(e.currentTarget.open)}>
              <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-2 text-sm font-medium text-text [&::-webkit-details-marker]:hidden">
                Descripción e imagen (opcional)
                <ChevronDown className="h-4 w-4 shrink-0 text-text-2 group-open:rotate-180" aria-hidden />
              </summary>
              <div className="space-y-3 pt-2">
                <div className="space-y-1.5">
                  <Label htmlFor="course-desc">Descripción</Label>
                  <Textarea
                    id="course-desc"
                    rows={2}
                    value={values.description ?? ""}
                    onChange={(e) => set("description", e.target.value)}
                  />
                </div>
              <div className="space-y-1.5">
                <Label htmlFor="course-img">Imagen de portada (enlace)</Label>
                <Input
                  id="course-img"
                  value={values.imageUrl ?? ""}
                  onChange={(e) => set("imageUrl", e.target.value)}
                  inputMode="url"
                  autoCapitalize="none"
                  placeholder="https://…"
                />
              </div>
              </div>
            </details>
          </DialogBody>
          <DialogFooter>
            <Button type="button" variant="secondary" onClick={() => onOpenChange(false)}>
              Cancelar
            </Button>
            <Button type="submit" disabled={saving}>
              {saving ? "Guardando..." : editing ? "Guardar cambios" : "Crear curso"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
