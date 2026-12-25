"use client";

import * as React from "react";
import { ChevronDown } from "lucide-react";
import { cn } from "@/lib/utils";

/** Sección plegable: el título dice qué hay dentro y `summary` qué está puesto. */
export function Disclosure({
  title,
  summary,
  open,
  onToggle,
  children,
}: {
  title: string;
  summary?: string;
  open: boolean;
  onToggle: () => void;
  children: React.ReactNode;
}) {
  const id = React.useId();
  return (
    <section className="rounded-lg border border-border bg-surface">
      <button
        type="button"
        className="flex min-h-11 w-full items-center gap-3 rounded-lg px-3 py-2 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/60"
        aria-expanded={open}
        aria-controls={id}
        onClick={onToggle}
      >
        <span className="min-w-0 flex-1">
          <span className="block text-sm text-text">{title}</span>
          {summary ? <span className="block break-words text-xs text-text-3">{summary}</span> : null}
        </span>
        <ChevronDown className={cn("h-4 w-4 shrink-0 text-text-3 transition-transform", open && "rotate-180")} />
      </button>
      {open && (
        <div id={id} className="space-y-4 border-t border-border p-3">
          {children}
        </div>
      )}
    </section>
  );
}
