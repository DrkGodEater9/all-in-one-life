import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { ViabilityDot } from "./ViabilityDot";
import type { Project } from "./types";
import { formatRelative } from "./utils";

const MAX_TAGS = 3;

/** Datos clave de un proyecto, siempre en el mismo orden: categoría, etiquetas, última actividad. */
export function ProjectMeta({ project }: { project: Project }) {
  const hidden = project.tags.length - MAX_TAGS;

  return (
    <div className="flex flex-wrap items-center gap-1.5">
      {project.category ? (
        <Badge variant="outline" className="max-w-full" title={project.category.name}>
          <span className="truncate">{project.category.name}</span>
        </Badge>
      ) : null}
      {project.tags.slice(0, MAX_TAGS).map(({ tag }) => (
        <Badge key={tag.id} className="max-w-full" title={tag.name}>
          <span className="truncate">{tag.name}</span>
        </Badge>
      ))}
      {hidden > 0 ? <Badge variant="neutral">+{hidden}</Badge> : null}
      <span className="text-[11px] text-text-3">Actualizado {formatRelative(project.updatedAt)}</span>
    </div>
  );
}

/** Fila de la vista Lista: toda la fila enlaza al detalle. */
export function ProjectListRow({ project }: { project: Project }) {
  return (
    <li>
      <Link
        href={`/projects/${project.id}`}
        className="flex flex-col gap-2 px-4 py-3 transition-colors hover:bg-surface-2 focus-visible:bg-surface-2 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-inset focus-visible:ring-accent lg:flex-row lg:items-center lg:justify-between lg:gap-6"
      >
        <div className="min-w-0 lg:flex-1">
          <div className="flex items-start gap-2">
            <h3 className="line-clamp-2 min-w-0 break-words text-base leading-snug text-text">
              {project.title}
            </h3>
            <ViabilityDot viability={project.viability} className="mt-2" />
          </div>
          {project.description ? (
            <p className="mt-0.5 line-clamp-1 break-words text-xs text-text-2">
              {project.description}
            </p>
          ) : null}
        </div>
        <div className="lg:max-w-[45%] lg:shrink-0">
          <ProjectMeta project={project} />
        </div>
      </Link>
    </li>
  );
}
