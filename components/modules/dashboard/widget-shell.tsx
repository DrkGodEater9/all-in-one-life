"use client";

import * as React from "react";
import Link from "next/link";
import { ArrowUpRight, Columns2, GripVertical, Square, type LucideIcon } from "lucide-react";
import { Skeleton } from "@/components/ui";
import { ErrorState } from "@/components/ui/error-state";
import { cn } from "@/lib/utils";

export interface DragHandleValue {
  setActivatorNodeRef: (el: HTMLElement | null) => void;
  attributes: React.HTMLAttributes<HTMLElement>;
  listeners: Record<string, unknown> | undefined;
}

export interface CardMove {
  label: string;
  icon: LucideIcon;
  disabled: boolean;
  run: () => void;
}

/**
 * Controles que el tablero le pasa a cada card solo en modo «Organizar»:
 * agarre para arrastrar, flechas y (en bento) ancho. Sin contexto la card está
 * en modo normal: limpia y entera clicable hacia su módulo.
 */
export interface OrganizeValue {
  handle: DragHandleValue;
  moves: CardMove[];
  size: { wide: boolean; toggle: () => void } | null;
}
export const OrganizeContext = React.createContext<OrganizeValue | null>(null);

const ICON_BUTTON =
  "flex h-9 w-9 shrink-0 items-center justify-center rounded-md text-text-2 transition-colors hover:bg-surface-2 hover:text-text focus:outline-none focus-visible:ring-2 focus-visible:ring-accent disabled:opacity-30 disabled:hover:bg-transparent";

export interface WidgetShellProps {
  href?: string;
  title: string;
  icon: LucideIcon;
  children: React.ReactNode;
  className?: string;
}

/**
 * Card de un módulo en el tablero. Con `href`, toda la card lleva al módulo;
 * lo que se pueda pulsar dentro va con `relative z-10` para quedar encima.
 */
export function WidgetShell({ href, title, icon: Icon, children, className }: WidgetShellProps) {
  const organize = React.useContext(OrganizeContext);
  const linked = href && !organize;

  const heading = (
    <>
      <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-accent-soft text-accent">
        <Icon className="h-4 w-4" strokeWidth={1.75} aria-hidden />
      </span>
      <h2 className="truncate text-sm font-medium text-text">{title}</h2>
      {linked ? (
        <ArrowUpRight
          className="ml-auto h-4 w-4 shrink-0 text-text-3 transition-colors group-hover/card:text-accent"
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
        "group/card relative overflow-hidden rounded-xl border border-border bg-surface shadow-sm transition-colors",
        linked && "hover:border-accent/40",
        className
      )}
    >
      <header className="flex items-center justify-between gap-2 px-4 pb-2 pt-3.5">
        {linked ? (
          <Link
            href={href}
            className="flex min-w-0 flex-1 items-center gap-2.5 rounded-md after:absolute after:inset-0 after:content-[''] focus:outline-none focus-visible:ring-2 focus-visible:ring-accent"
          >
            {heading}
          </Link>
        ) : (
          <div className="flex min-w-0 flex-1 items-center gap-2.5">{heading}</div>
        )}
        {organize ? (
          <button
            type="button"
            ref={organize.handle.setActivatorNodeRef}
            aria-label={`Arrastrar ${title}`}
            title="Arrastra para mover"
            className={cn(ICON_BUTTON, "-mr-1.5 cursor-grab touch-none active:cursor-grabbing")}
            {...organize.handle.attributes}
            {...(organize.handle.listeners as React.HTMLAttributes<HTMLButtonElement>)}
          >
            <GripVertical className="h-4 w-4" aria-hidden />
          </button>
        ) : null}
      </header>
      <div className="px-4 pb-4">{children}</div>
      {organize ? (
        <div className="flex items-center gap-1 border-t border-border px-2 py-1">
          {organize.moves.map(({ label, icon: MoveIcon, disabled, run }) => (
            <button
              key={label}
              type="button"
              onClick={run}
              disabled={disabled}
              aria-label={`${label}: ${title}`}
              title={label}
              className={ICON_BUTTON}
            >
              <MoveIcon className="h-4 w-4" aria-hidden />
            </button>
          ))}
          {organize.size ? (
            // Con una sola columna (celular) no hay ancho que elegir.
            <button
              type="button"
              onClick={organize.size.toggle}
              aria-label={`${title}: ${organize.size.wide ? "ocupar 1 columna" : "ocupar 2 columnas"}`}
              className={cn(ICON_BUTTON, "ml-auto hidden w-auto gap-1.5 px-2 text-xs sm:flex md:hidden min-[900px]:flex")}
            >
              {organize.size.wide ? <Square className="h-4 w-4" aria-hidden /> : <Columns2 className="h-4 w-4" aria-hidden />}
              {organize.size.wide ? "Angosta" : "Ancha"}
            </button>
          ) : null}
        </div>
      ) : null}
    </section>
  );
}

/** Sin datos: dice qué pasa y, si hay algo que hacer, a dónde ir. */
export function WidgetEmpty({ title, href, action }: { title: string; href?: string; action?: string }) {
  return (
    <div className="py-1">
      <p className="text-sm text-text-2">{title}</p>
      {href && action ? (
        <Link
          href={href}
          className="relative z-10 inline-block rounded-sm py-1.5 text-xs font-medium text-accent underline-offset-2 hover:underline focus:outline-none focus-visible:ring-2 focus-visible:ring-accent"
        >
          {action}
        </Link>
      ) : null}
    </div>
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
  return (
    <div className="relative z-10">
      <ErrorState compact title={message ?? "No se pudo cargar esta card."} onRetry={retry ?? undefined} />
    </div>
  );
}
