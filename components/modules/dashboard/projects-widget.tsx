"use client";

import * as React from "react";
import { Lightbulb } from "lucide-react";
import { api, ApiClientError } from "@/lib/api";
import { Badge } from "@/components/ui";
import { STATUS_BADGE_VARIANT, STATUS_LABEL } from "@/components/modules/projects/constants";
import { PROJECT_STATUSES, type Project, type ProjectStatus } from "@/components/modules/projects/types";
import { WidgetEmpty, WidgetError, WidgetShell, WidgetSkeleton } from "./widget-shell";

type StatusCounts = Record<ProjectStatus, number>;

type State =
  | { status: "loading" }
  | { status: "error"; message: string }
  | { status: "ready"; counts: StatusCounts; total: number };

function emptyCounts(): StatusCounts {
  return Object.fromEntries(PROJECT_STATUSES.map((s) => [s, 0])) as StatusCounts;
}

/**
 * Cuenta por `status` y no por `viability` (la API la manda siempre `null` en
 * fase 1). Lo activo («en progreso») es la cifra principal; los estados en cero
 * no se muestran.
 */
export function ProjectsWidget() {
  const [state, setState] = React.useState<State>({ status: "loading" });

  React.useEffect(() => {
    let cancelled = false;

    api
      .get<Project[]>("/projects")
      .then((projects) => {
        if (cancelled) return;
        const counts = emptyCounts();
        for (const project of projects) counts[project.status] += 1;
        setState({ status: "ready", counts, total: projects.length });
      })
      .catch((error: unknown) => {
        if (cancelled) return;
        setState({
          status: "error",
          message:
            error instanceof ApiClientError ? error.message : "No se pudieron cargar los proyectos",
        });
      });

    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <WidgetShell href="/projects" title="Proyectos" icon={Lightbulb}>
      {state.status === "loading" && <WidgetSkeleton />}
      {state.status === "error" && <WidgetError message={state.message} />}
      {state.status === "ready" &&
        (state.total === 0 ? (
          <WidgetEmpty title="Todavía no hay proyectos" href="/projects" action="Abrir proyectos" />
        ) : (
          <div className="space-y-3">
            <p className="flex items-baseline gap-2">
              <span className="font-mono text-3xl leading-none tabular-nums text-text">{state.counts.en_progreso}</span>
              <span className="text-sm text-text-2">en progreso de {state.total}</span>
            </p>
            <ul className="flex flex-wrap gap-1.5">
              {PROJECT_STATUSES.filter((s) => s !== "en_progreso" && state.counts[s] > 0).map((s) => (
                <li key={s}>
                  <Badge variant={STATUS_BADGE_VARIANT[s]}>
                    {STATUS_LABEL[s]}: {state.counts[s]}
                  </Badge>
                </li>
              ))}
            </ul>
          </div>
        ))}
    </WidgetShell>
  );
}
