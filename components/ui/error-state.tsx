"use client";

import * as React from "react";
import { RotateCw, TriangleAlert } from "lucide-react";
import { cn } from "@/lib/utils";
import { Button } from "./button";

export interface ErrorStateProps {
  /** Qué falló. */
  title: string;
  /** Detalle del servidor, si aporta. */
  description?: string;
  onRetry?: () => void;
  /** Versión de una línea para cards del Home. */
  compact?: boolean;
  className?: string;
}

/** Error de carga: dice qué pasó y deja reintentar, sin recargar la página. */
export function ErrorState({ title, description, onRetry, compact = false, className }: ErrorStateProps) {
  return (
    <div
      role="alert"
      className={cn(
        compact
          ? "flex flex-wrap items-center gap-x-3 gap-y-1 py-2"
          : "flex flex-col items-center gap-2 px-4 py-10 text-center",
        className
      )}
    >
      {compact ? null : <TriangleAlert className="h-6 w-6 text-danger" strokeWidth={1.5} aria-hidden />}
      <p className={cn("text-danger", compact ? "text-xs" : "text-sm")}>{title}</p>
      {description && description !== title ? <p className="max-w-sm text-xs text-text-2">{description}</p> : null}
      {onRetry ? (
        <Button type="button" variant="outline" size="sm" onClick={onRetry}>
          <RotateCw aria-hidden />
          Reintentar
        </Button>
      ) : null}
    </div>
  );
}
