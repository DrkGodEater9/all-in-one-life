"use client";

import { useEffect, useMemo, useState } from "react";
import { Lightbulb, Plus, Search, SlidersHorizontal, X } from "lucide-react";
import { api, ApiClientError, qs } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { toast } from "@/components/ui/use-toast";
import { useUrlTab } from "@/lib/use-url-tab";
import { cn } from "@/lib/utils";
import { ALL, STATUS_COLUMNS, STATUS_LABEL, isProjectStatus } from "./constants";
import { ProjectFormDialog } from "./ProjectFormDialog";
import { ProjectList } from "./ProjectList";
import { ProjectsKanban } from "./ProjectsKanban";
import type { Project, ProjectCategory, ProjectStatus, ProjectTag } from "./types";
import { ErrorState } from "@/components/ui/error-state";
import { useUrlParam } from "./useUrlParam";

const VIEWS = ["lista", "kanban"] as const;

/** Minúsculas y sin tildes, para que "diseno" encuentre "Diseño". */
function normalize(text: string) {
  return text.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
}

function ListSkeleton() {
  return (
    <div className="divide-y divide-border rounded-lg border border-border bg-surface">
      {Array.from({ length: 5 }).map((_, i) => (
        <div key={i} className="px-4 py-3">
          <Skeleton className="h-4 w-1/2" />
          <Skeleton className="mt-2 h-3 w-4/5" />
        </div>
      ))}
    </div>
  );
}

export function ProjectsClient() {
  const [projects, setProjects] = useState<Project[]>([]);
  const [categories, setCategories] = useState<ProjectCategory[]>([]);
  const [tags, setTags] = useState<ProjectTag[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);

  const [tab, setTab] = useUrlTab(VIEWS, "lista");
  const [storedStatus, setStatus] = useUrlParam("estado", ALL);
  const [category, setCategory] = useUrlParam("categoria", ALL);
  const [tag, setTag] = useUrlParam("etiqueta", ALL);
  const [search, setSearch] = useUrlParam("q", "");
  const [filtersOpen, setFiltersOpen] = useState(false);
  // El tablero ya separa por estado: ahí ese filtro no se aplica.
  const status = tab === "lista" && isProjectStatus(storedStatus) ? storedStatus : ALL;
  const [dialogOpen, setDialogOpen] = useState(false);

  // Catálogos: se cargan al entrar y al reintentar.
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const [cats, tgs] = await Promise.all([
          api.get<ProjectCategory[]>("/projects/categories"),
          api.get<ProjectTag[]>("/projects/tags"),
        ]);
        if (cancelled) return;
        setCategories(cats);
        setTags(tgs);
      } catch {
        // Los catálogos son accesorios: si fallan, los filtros quedan vacíos.
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [attempt]);

  // Los filtros de status / categoría / tag se resuelven en el servidor.
  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setLoadError(null);

    const query = qs({
      status: status === ALL ? undefined : status,
      category: category === ALL ? undefined : category,
      tag: tag === ALL ? undefined : tag,
    });

    api
      .get<Project[]>(`/projects${query}`)
      .then((data) => {
        if (!cancelled) setProjects(data);
      })
      .catch((e: unknown) => {
        if (cancelled) return;
        setLoadError(
          e instanceof ApiClientError ? e.message : "No se pudieron cargar los proyectos"
        );
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [status, category, tag, attempt]);

  // La búsqueda se aplica en cliente para que escribir sea instantáneo.
  const visible = useMemo(() => {
    const term = normalize(search.trim());
    if (!term) return projects;
    return projects.filter((p) => {
      const haystack = [
        p.title,
        p.description ?? "",
        p.category?.name ?? "",
        ...p.tags.map((t) => t.tag.name),
      ]
        .join(" ");
      return normalize(haystack).includes(term);
    });
  }, [projects, search]);

  async function handleStatusChange(id: number, next: ProjectStatus) {
    const target = projects.find((p) => p.id === id);
    if (!target || target.status === next) return;
    const previousStatus = target.status;

    // Actualización optimista.
    setProjects((prev) => prev.map((p) => (p.id === id ? { ...p, status: next } : p)));

    try {
      const updated = await api.patch<Project>(`/projects/${id}`, { status: next });
      setProjects((prev) => prev.map((p) => (p.id === id ? updated : p)));
      toast({
        title: `Movido a «${STATUS_LABEL[next]}»`,
        description: target.title,
      });
    } catch (e) {
      // Reversión.
      setProjects((prev) =>
        prev.map((p) => (p.id === id ? { ...p, status: previousStatus } : p))
      );
      toast({
        variant: "destructive",
        title: "No se pudo mover el proyecto",
        description: e instanceof ApiClientError ? e.message : "Intenta de nuevo",
      });
    }
  }

  function handleCreated(project: Project) {
    setProjects((prev) => [project, ...prev]);
    if (project.category && !categories.some((c) => c.id === project.category?.id)) {
      setCategories((prev) =>
        [...prev, project.category as ProjectCategory].sort((a, b) =>
          a.name.localeCompare(b.name)
        )
      );
    }
    const newTags = project.tags
      .map((t) => t.tag)
      .filter((t) => !tags.some((existing) => existing.id === t.id));
    if (newTags.length) {
      setTags((prev) =>
        [...prev, ...newTags].sort((a, b) => a.name.localeCompare(b.name))
      );
    }
  }

  const chips = [
    status !== ALL
      ? { key: "estado", label: STATUS_LABEL[status as ProjectStatus], clear: () => setStatus(ALL) }
      : null,
    category !== ALL
      ? {
          key: "categoria",
          label: categories.find((c) => String(c.id) === category)?.name ?? "Categoría",
          clear: () => setCategory(ALL),
        }
      : null,
    tag !== ALL
      ? {
          key: "etiqueta",
          label: tags.find((t) => String(t.id) === tag)?.name ?? "Etiqueta",
          clear: () => setTag(ALL),
        }
      : null,
  ].filter((chip) => chip !== null);

  const hasFilters = chips.length > 0 || search.trim() !== "";

  function clearFilters() {
    setStatus(ALL);
    setCategory(ALL);
    setTag(ALL);
    setSearch("");
  }

  const emptyState = hasFilters ? (
    <EmptyState
      icon={Search}
      // La búsqueda se repite en el título: sin esto, una palabra larga desborda.
      className="[overflow-wrap:anywhere]"
      title={
        search.trim()
          ? `Nada coincide con «${search.trim()}»`
          : "Ningún proyecto con esos filtros"
      }
      description="Prueba con menos palabras o quita algún filtro."
      action={
        <Button variant="secondary" size="sm" onClick={clearFilters}>
          Limpiar filtros
        </Button>
      }
    />
  ) : (
    <EmptyState
      icon={Lightbulb}
      title="Sin proyectos todavía"
      description="Anota esa idea que llevas dando vueltas. Con el título basta."
      action={
        <Button size="sm" onClick={() => setDialogOpen(true)}>
          <Plus className="h-4 w-4" />
          Nuevo proyecto
        </Button>
      }
    />
  );

  return (
    <div className="space-y-5">
      <Tabs value={tab} onValueChange={setTab}>
        <div className="flex flex-col gap-3">
          <div className="flex items-center justify-between gap-3">
            <TabsList>
              <TabsTrigger value="lista">Lista</TabsTrigger>
              <TabsTrigger value="kanban">Tablero</TabsTrigger>
            </TabsList>

            <Button size="sm" onClick={() => setDialogOpen(true)}>
              <Plus className="h-4 w-4" />
              Nuevo proyecto
            </Button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative min-w-0 flex-1 sm:w-64 sm:flex-none">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-text-3" />
              <Input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                maxLength={200}
                placeholder="Buscar proyecto"
                className="pl-9"
                aria-label="Buscar proyecto"
              />
            </div>

            <Button
              variant="outline"
              className="h-10 sm:hidden"
              aria-expanded={filtersOpen}
              onClick={() => setFiltersOpen((open) => !open)}
            >
              <SlidersHorizontal className="h-4 w-4" />
              Filtros{chips.length ? ` (${chips.length})` : ""}
            </Button>

            <div
              className={cn(
                "w-full flex-col gap-2 sm:flex sm:w-auto sm:flex-row sm:flex-wrap",
                filtersOpen ? "flex" : "hidden"
              )}
            >
              {tab === "lista" ? (
                <Select value={status} onValueChange={setStatus}>
                  <SelectTrigger className="sm:w-44" aria-label="Filtrar por estado">
                    <SelectValue placeholder="Estado" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value={ALL}>Todos los estados</SelectItem>
                    {STATUS_COLUMNS.map((s) => (
                      <SelectItem key={s} value={s}>
                        {STATUS_LABEL[s]}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              ) : null}

              <Select value={category} onValueChange={setCategory}>
                <SelectTrigger className="sm:w-48" aria-label="Filtrar por categoría">
                  <SelectValue placeholder="Categoría" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={ALL}>Todas las categorías</SelectItem>
                  {categories.map((c) => (
                    <SelectItem key={c.id} value={String(c.id)}>
                      {c.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>

              <Select value={tag} onValueChange={setTag}>
                <SelectTrigger className="sm:w-48" aria-label="Filtrar por etiqueta">
                  <SelectValue placeholder="Etiqueta" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={ALL}>Todas las etiquetas</SelectItem>
                  {tags.map((t) => (
                    <SelectItem key={t.id} value={String(t.id)}>
                      {t.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          {hasFilters && !loading && !loadError ? (
            <div className="flex flex-wrap items-center gap-2">
              <p role="status" className="text-xs text-text-2">
                {visible.length === 1 ? "1 proyecto" : `${visible.length} proyectos`}
              </p>
              {chips.map((chip) => (
                <Button
                  key={chip.key}
                  variant="secondary"
                  size="sm"
                  className="max-w-full"
                  aria-label={`Quitar filtro ${chip.label}`}
                  onClick={chip.clear}
                >
                  <span className="min-w-0 truncate">{chip.label}</span>
                  <X aria-hidden />
                </Button>
              ))}
              <Button variant="ghost" size="sm" onClick={clearFilters}>
                Limpiar filtros
              </Button>
            </div>
          ) : null}
        </div>

        <div className="mt-4">
          {loading ? (
            <ListSkeleton />
          ) : loadError ? (
            <ErrorState title="No se pudieron cargar los proyectos" description={loadError} onRetry={() => setAttempt((n) => n + 1)} />
          ) : (
            <>
              <TabsContent value="lista" className="mt-0">
                {visible.length === 0 ? (
                  emptyState
                ) : (
                  <ProjectList projects={visible} filtering={hasFilters} />
                )}
              </TabsContent>

              <TabsContent value="kanban" className="mt-0">
                {visible.length === 0 ? (
                  emptyState
                ) : (
                  <ProjectsKanban projects={visible} onStatusChange={handleStatusChange} />
                )}
              </TabsContent>
            </>
          )}
        </div>
      </Tabs>

      <ProjectFormDialog
        open={dialogOpen}
        onOpenChange={setDialogOpen}
        categories={categories}
        tags={tags}
        onCreated={handleCreated}
      />
    </div>
  );
}
