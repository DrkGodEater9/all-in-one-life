"use client";

import * as React from "react";
import Link from "next/link";
import { ArrowUpRight, Columns2, GripVertical, Square, type LucideIcon } from "lucide-react";
import { Skeleton } from "@/components/ui";
import { ErrorState } from "@/components/ui/error-state";
import { cn } from "@/lib/utils";

/**
 * Lo que el tablero le pasa a cada card para que se pueda arrastrar desde su
 * cabecera. Fuera del tablero no hay contexto y la card simplemente no muestra
 * el agarre.
 */
export interface DragHandleValue {
  setActivatorNodeRef: (el: HTMLElement | null) => void;
  attributes: React.HTMLAttributes<HTMLElement>;
  listeners: Record<string, unknown> | undefined;
}
export const DragHandleContext = React.createContext<DragHandleValue | null>(null);

/**
 * Tamaño de la card en el tablero bento (1 o 2 columnas). Solo existe en el
 * diseño bento; fuera de él no hay contexto y la card no muestra el botón.
 */
export interface SizeToggleValue {
  wide: boolean;
  toggle: () => void;
}
export const SizeToggleContext = React.createContext<SizeToggleValue | null>(null);

export interface WidgetShellProps {
  href?: string;
  title: string;
  icon: LucideIcon;
  children: React.ReactNode;
  className?: string;
}

/**
 * Card de un módulo en el tablero. El título lleva al módulo; el agarre de la
 * derecha (⋮⋮) es lo que se arrastra para reordenar.
 */
export function WidgetShell({ href, title, icon: Icon, children, className }: WidgetShellProps) {
  const handle = React.useContext(DragHandleContext);
  const size = React.useContext(SizeToggleContext);

  const heading = (
    <>
      <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-accent-soft text-accent">
        <Icon className="h-4 w-4" strokeWidth={1.75} aria-hidden />
      </span>
      <span className="truncate text-sm font-medium text-text">{title}</span>
      {href ? (
        <ArrowUpRight
          className="h-3.5 w-3.5 shrink-0 text-text-3 transition-colors group-hover/title:text-accent"
          aria-hidden
        />
      ) : null}
    </>
  );

  return (
    <section
      aria-label={title}
      data-glass=""
      className={cn(
        "overflow-hidden rounded-xl border border-border bg-surface shadow-sm transition-colors hover:border-accent/40",
        className
      )}
    >
      <header className="flex items-center justify-between gap-2 px-4 pb-2 pt-3.5">
        {href ? (
          <Link
            href={href}
            className="group/title flex min-w-0 flex-1 items-center gap-2.5 rounded-md focus:outline-none focus-visible:ring-2 focus-visible:ring-accent"
          >
            {heading}
          </Link>
        ) : (
          <div className="flex min-w-0 flex-1 items-center gap-2.5">{heading}</div>
        )}
        {handle ? (
          <button
            type="button"
            ref={handle.setActivatorNodeRef}
            aria-label={`Mover ${title}`}
            title="Arrastra para mover"
            className="-mr-1.5 flex h-8 w-8 shrink-0 cursor-grab touch-none items-center justify-center rounded-md text-text-3 transition-colors hover:bg-surface-2 hover:text-text active:cursor-grabbing focus:outline-none focus-visible:ring-2 focus-visible:ring-accent"
            {...handle.attributes}
            {...(handle.listeners as React.HTMLAttributes<HTMLButtonElement>)}
          >
            <GripVertical className="h-4 w-4" aria-hidden />
          </button>
        ) : null}
      </header>
      <div className="px-4 pb-4">{children}</div>
      {size ? (
        // Con una sola columna (celular) no hay nada que elegir: se oculta.
        <div className="hidden justify-end px-2 pb-2 sm:flex">
          <button
            type="button"
            onClick={size.toggle}
            aria-label={size.wide ? `${title}: ocupar 1 columna` : `${title}: ocupar 2 columnas`}
            title={size.wide ? "Ocupar 1 columna" : "Ocupar 2 columnas"}
            className="flex h-8 w-8 items-center justify-center rounded-md text-text-3 transition-colors hover:bg-surface-2 hover:text-text focus:outline-none focus-visible:ring-2 focus-visible:ring-accent"
          >
            {size.wide ? <Square className="h-4 w-4" aria-hidden /> : <Columns2 className="h-4 w-4" aria-hidden />}
          </button>
        </div>
      ) : null}
    </section>
  );
}

/** Placeholder de carga: aproxima el alto del contenido real para no saltar el layout. */
export function WidgetSkeleton() {
  return (
    <div className="space-y-2.5 py-1">
      <Skeleton className="h-8 w-2/3" />
      <Skeleton className="h-4 w-1/2" />
    </div>
  );
}

/** Lo pone el tablero: vuelve a montar la card para repetir su carga. */
export const WidgetRetryContext = React.createContext<(() => void) | null>(null);

/**
 * Estado de error aislado por widget: cada widget carga su propio dato, así
 * que si uno falla (API caída, 500, etc.) solo esta card se ve afectada y se
 * puede reintentar sin recargar el resto del tablero.
 */
export function WidgetError({ message }: { message?: string }) {
  const retry = React.useContext(WidgetRetryContext);
  return <ErrorState compact title={message ?? "No se pudo cargar este widget."} onRetry={retry ?? undefined} />;
}
