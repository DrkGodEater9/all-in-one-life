"use client";

import { useState } from "react";
import { ChevronDown } from "lucide-react";
import { cn } from "@/lib/utils";
import { CLOSED_STATUSES, STATUS_BY_RELEVANCE, STATUS_LABEL } from "./constants";
import { ProjectListRow } from "./ProjectCard";
import type { Project, ProjectStatus } from "./types";

/**
 * Lista agrupada por estado, con lo que está en marcha primero. Lo terminado
 * empieza plegado, salvo que se esté filtrando o que no haya nada más.
 */
export function ProjectList({
  projects,
  filtering,
}: {
  projects: Project[];
  filtering: boolean;
}) {
  const [toggled, setToggled] = useState<Partial<Record<ProjectStatus, boolean>>>({});
  const hasActive = projects.some((p) => !CLOSED_STATUSES.includes(p.status));

  return (
    <div className="space-y-4">
      {STATUS_BY_RELEVANCE.map((status) => {
        const group = projects.filter((p) => p.status === status);
        if (group.length === 0) return null;
        const open =
          toggled[status] ?? (filtering || !hasActive || !CLOSED_STATUSES.includes(status));

        return (
          <section key={status}>
            <h2>
              <button
                type="button"
                aria-expanded={open}
                onClick={() => setToggled((prev) => ({ ...prev, [status]: !open }))}
                className="flex min-h-10 w-full items-center gap-2 rounded-md px-1 text-left text-sm font-medium text-text focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-accent"
              >
                <ChevronDown
                  className={cn("h-4 w-4 text-text-3 transition-transform", !open && "-rotate-90")}
                  aria-hidden
                />
                {STATUS_LABEL[status]}
                <span className="text-xs font-normal text-text-3">{group.length}</span>
              </button>
            </h2>
            {open ? (
              <ul className="divide-y divide-border overflow-hidden rounded-lg border border-border bg-surface">
                {group.map((project) => (
                  <ProjectListRow key={project.id} project={project} />
                ))}
              </ul>
            ) : null}
          </section>
        );
      })}
    </div>
  );
}
