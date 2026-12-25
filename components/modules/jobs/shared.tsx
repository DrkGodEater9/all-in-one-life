"use client";

import * as React from "react";
import { ExternalLink, MoreVertical, Pencil, Trash2 } from "lucide-react";
import {
  Button,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
  Label,
} from "@/components/ui";

/** Acepta "computrabajo.com/oferta" y devuelve el enlace completo; `null` si no es un enlace. */
export function normalizeUrl(value: string): string | null {
  const raw = value.trim();
  if (!raw) return "";
  const full = /^https?:\/\//i.test(raw) ? raw : `https://${raw}`;
  try {
    const { hostname } = new URL(full);
    return /\s/.test(raw) || (!hostname.includes(".") && hostname !== "localhost") ? null : full;
  } catch {
    return null;
  }
}

export const URL_ERROR = "Revisa el enlace: debe ser algo como https://empresa.com/oferta";

/** Campo de formulario: etiqueta arriba, ayuda y error junto al campo. */
export function Field({
  id,
  label,
  optional = false,
  hint,
  error,
  children,
}: {
  id: string;
  label: string;
  optional?: boolean;
  hint?: string;
  error?: string;
  children: React.ReactElement<React.AriaAttributes>;
}) {
  const noteId = `${id}-note`;
  return (
    <div className="space-y-1.5">
      <Label htmlFor={id}>
        {label}
        {optional ? <span className="font-normal text-text-3"> (opcional)</span> : null}
      </Label>
      {React.cloneElement(children, {
        "aria-invalid": error ? true : undefined,
        "aria-describedby": error || hint ? noteId : undefined,
      })}
      {error ? (
        <p id={noteId} role="alert" className="text-xs text-danger">
          {error}
        </p>
      ) : hint ? (
        <p id={noteId} className="text-xs text-text-3">
          {hint}
        </p>
      ) : null}
    </div>
  );
}

/** Menú "⋯" de una tarjeta: editar, abrir el enlace y, aparte, eliminar. */
export function CardMenu({
  name,
  link,
  onEdit,
  onDelete,
}: {
  name: string;
  link?: { href: string; label: string };
  onEdit: () => void;
  onDelete: () => void;
}) {
  return (
    <DropdownMenu modal={false}>
      <DropdownMenuTrigger asChild>
        <Button
          variant="ghost"
          size="icon-sm"
          className="tap-target -mr-1 -mt-1 shrink-0"
          aria-label={`Más acciones de ${name}`}
        >
          <MoreVertical />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <DropdownMenuItem className="min-h-10 md:min-h-0" onSelect={onEdit}>
          <Pencil />
          Editar
        </DropdownMenuItem>
        {link ? (
          <DropdownMenuItem className="min-h-10 md:min-h-0" asChild>
            <a href={link.href} target="_blank" rel="noopener noreferrer">
              <ExternalLink />
              {link.label}
            </a>
          </DropdownMenuItem>
        ) : null}
        <DropdownMenuSeparator />
        <DropdownMenuItem className="min-h-10 text-danger md:min-h-0 [&_svg]:text-danger" onSelect={onDelete}>
          <Trash2 />
          Eliminar
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
