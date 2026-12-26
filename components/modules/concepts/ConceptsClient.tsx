"use client";

import { useEffect, useMemo, useState } from "react";
import { BookOpen, ChevronDown, Pencil, Plus, Search, SearchX, Trash2, X } from "lucide-react";
import { api, ApiClientError } from "@/lib/api";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { confirmAction } from "@/components/ui/confirm";
import { EmptyState } from "@/components/ui/empty-state";
import { ErrorState } from "@/components/ui/error-state";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { toast } from "@/components/ui/use-toast";
import { cn } from "@/lib/utils";
import {
  ConceptFormDialog,
  EMPTY_DRAFT,
  type ConceptDraft,
  type ConceptValues,
} from "./ConceptFormDialog";

interface Concept {
  id: number;
  term: string;
  definition: string;
  topic: string | null;
  createdAt: string;
  updatedAt: string;
}

function errorDescription(e: unknown) {
  return e instanceof ApiClientError ? e.message : "Intenta de nuevo";
}

const byTerm = (a: Concept, b: Concept) => a.term.localeCompare(b.term, "es");

/** Minúsculas y sin tildes: "logica" encuentra "Lógica". */
const fold = (text: string) => text.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

const matches = (c: Concept, query: string) =>
  fold(`${c.term} ${c.definition} ${c.topic ?? ""}`).includes(query);

/** Si la coincidencia queda lejos del inicio, la vista previa arranca cerca de ella. */
function preview(definition: string, query: string) {
  const at = query ? fold(definition).indexOf(query) : -1;
  return at > 60 ? `…${definition.slice(at - 30)}` : definition;
}

/** Búsqueda y área van en la URL: sobreviven a recargar y se pueden compartir. */
function writeUrl(search: string, topic: string | null) {
  const url = new URL(window.location.href);
  if (search) url.searchParams.set("q", search);
  else url.searchParams.delete("q");
  if (topic) url.searchParams.set("area", topic);
  else url.searchParams.delete("area");
  window.history.replaceState(window.history.state, "", url);
}

export function ConceptsClient() {
  const [concepts, setConcepts] = useState<Concept[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [search, setSearch] = useState("");
  const [topic, setTopic] = useState<string | null>(null);
  const [expanded, setExpanded] = useState<ReadonlySet<number>>(new Set());
  const [formOpen, setFormOpen] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);
  // El borrador del concepto nuevo se conserva si se cierra sin guardar.
  const [newDraft, setNewDraft] = useState<ConceptDraft>(EMPTY_DRAFT);
  const [editDraft, setEditDraft] = useState<ConceptDraft>(EMPTY_DRAFT);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    setSearch(params.get("q") ?? "");
    setTopic(params.get("area"));
  }, []);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setLoadError(null);
    api
      .get<Concept[]>("/concepts")
      .then((data) => {
        if (!cancelled) setConcepts(data);
      })
      .catch((e: unknown) => {
        if (!cancelled)
          setLoadError(
            e instanceof ApiClientError ? e.message : "No se pudieron cargar los conceptos"
          );
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [attempt]);

  // Áreas sin distinguir mayúsculas, con cuántos conceptos tiene cada una.
  const areas = useMemo(() => {
    const map = new Map<string, { name: string; count: number }>();
    for (const c of concepts) {
      if (!c.topic) continue;
      const key = c.topic.toLowerCase();
      map.set(key, { name: c.topic, count: (map.get(key)?.count ?? 0) + 1 });
    }
    return Array.from(map.values()).sort((a, b) => a.name.localeCompare(b.name));
  }, [concepts]);
  const topics = areas.map((a) => a.name);

  const query = fold(search.trim());
  const visible = concepts.filter(
    (c) =>
      (!topic || c.topic?.toLowerCase() === topic.toLowerCase()) &&
      (!query || matches(c, query))
  );
  const hasFilters = topic !== null || query !== "";
  const ready = !loading && !loadError;
  const firstUse = ready && concepts.length === 0;

  function filter(nextSearch: string, nextTopic: string | null) {
    setSearch(nextSearch);
    setTopic(nextTopic);
    writeUrl(nextSearch, nextTopic);
  }

  function toggle(id: number) {
    setExpanded((prev) => {
      const next = new Set(prev);
      if (!next.delete(id)) next.add(id);
      return next;
    });
  }

  function openNew(term?: string) {
    if (term) setNewDraft((d) => ({ ...d, term: term.slice(0, 200) }));
    setEditingId(null);
    setFormOpen(true);
  }

  function openEdit(c: Concept) {
    setEditDraft({ term: c.term, definition: c.definition, topic: c.topic ?? "" });
    setEditingId(c.id);
    setFormOpen(true);
  }

  function cancelForm() {
    if (editingId === null) setNewDraft(EMPTY_DRAFT);
    setFormOpen(false);
  }

  async function handleCreate(values: ConceptValues) {
    try {
      const created = await api.post<Concept>("/concepts", values);
      setConcepts((prev) => [...prev, created].sort(byTerm));
      // Que el recién guardado quede a la vista: abierto y sin filtros que lo oculten.
      const hidden =
        (topic && created.topic?.toLowerCase() !== topic.toLowerCase()) ||
        (query && !matches(created, query));
      if (hidden) filter("", null);
      setExpanded((prev) => new Set(prev).add(created.id));
      setNewDraft(EMPTY_DRAFT);
      setFormOpen(false);
      toast({ title: "Concepto guardado", description: created.term });
      // Después de que el diálogo devuelva el foco, que si no vuelve a subir la página.
      setTimeout(
        () => document.getElementById(`concept-${created.id}`)?.scrollIntoView({ block: "nearest" }),
        100
      );
    } catch (e) {
      toast({
        variant: "destructive",
        title: "No se pudo guardar el concepto",
        description: errorDescription(e),
      });
      throw e;
    }
  }

  async function handleUpdate(id: number, values: ConceptValues) {
    try {
      const updated = await api.patch<Concept>(`/concepts/${id}`, values);
      setConcepts((prev) => prev.map((c) => (c.id === id ? updated : c)).sort(byTerm));
      setFormOpen(false);
      toast({ title: "Concepto actualizado" });
    } catch (e) {
      toast({
        variant: "destructive",
        title: "No se pudo actualizar",
        description: errorDescription(e),
      });
      throw e;
    }
  }

  async function handleDelete(concept: Concept) {
    const ok = await confirmAction({
      title: `¿Borrar «${concept.term}»?`,
      description: "Se pierde también su explicación. No se puede deshacer.",
      confirmLabel: "Borrar",
    });
    if (!ok) return;
    const snapshot = concepts;
    setConcepts((prev) => prev.filter((c) => c.id !== concept.id));
    try {
      await api.delete(`/concepts/${concept.id}`);
      toast({ title: "Concepto borrado" });
    } catch (e) {
      setConcepts(snapshot);
      toast({
        variant: "destructive",
        title: "No se pudo borrar",
        description: errorDescription(e),
      });
    }
  }

  const newButton = (
    <Button onClick={() => openNew()} className="shrink-0 [@media(pointer:coarse)]:h-10">
      <Plus />
      Nuevo concepto
    </Button>
  );

  const chip = (label: string, count: number, active: boolean, onClick: () => void) => (
    <button
      key={label}
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className={cn(
        "inline-flex h-8 max-w-[min(18rem,100%)] shrink-0 items-center gap-1 rounded-sm border px-3 text-xs transition-colors [@media(pointer:coarse)]:h-10",
        active
          ? "border-accent/50 bg-accent-soft text-accent"
          : "border-border text-text-2 hover:text-text"
      )}
    >
      <span className="truncate">{label}</span>
      <span className="tabular-nums opacity-70">{count}</span>
    </button>
  );

  return (
    <div className="max-w-3xl space-y-3">
      {firstUse ? null : (
        <div className="flex flex-col gap-2 min-[420px]:flex-row">
          <div className="relative min-w-0 flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-text-3" />
            <Input
              value={search}
              onChange={(e) => filter(e.target.value, topic)}
              placeholder="Buscar concepto"
              className="px-9"
              aria-label="Buscar concepto"
              enterKeyHint="search"
            />
            {search ? (
              <button
                type="button"
                onClick={() => filter("", topic)}
                aria-label="Borrar búsqueda"
                className="tap-target absolute right-1.5 top-1/2 -translate-y-1/2 rounded-sm p-1.5 text-text-3 hover:text-text"
              >
                <X className="h-4 w-4" />
              </button>
            ) : null}
          </div>
          {newButton}
        </div>
      )}

      {areas.length > 0 ? (
        <div
          role="group"
          aria-label="Filtrar por área"
          className="-mx-4 flex gap-1.5 overflow-x-auto px-4 pb-1 md:mx-0 md:flex-wrap md:px-0"
        >
          {chip("Todas", concepts.length, topic === null, () => filter(search, null))}
          {areas.map((a) => {
            const active = topic?.toLowerCase() === a.name.toLowerCase();
            return chip(a.name, a.count, active, () => filter(search, active ? null : a.name));
          })}
        </div>
      ) : null}

      {loading ? (
        <div
          className="divide-y divide-border rounded-lg border border-border bg-surface"
          aria-label="Cargando conceptos"
          aria-busy="true"
        >
          {Array.from({ length: 5 }).map((_, i) => (
            <div key={i} className="p-4">
              <Skeleton className="h-4 w-1/3" />
              <Skeleton className="mt-2 h-3 w-3/4" />
            </div>
          ))}
        </div>
      ) : loadError ? (
        <ErrorState
          title="No se pudieron cargar los conceptos"
          description={loadError}
          onRetry={() => setAttempt((n) => n + 1)}
        />
      ) : firstUse ? (
        <EmptyState
          icon={BookOpen}
          title="Aún no tienes conceptos"
          description="Guarda un término con tu propia explicación y encuéntralo cuando lo necesites."
          action={newButton}
        />
      ) : visible.length === 0 ? (
        <EmptyState
          icon={SearchX}
          className="[overflow-wrap:anywhere]"
          title={[
            "Ningún concepto coincide",
            query ? ` con «${search.trim()}»` : "",
            topic ? ` en el área ${topic}` : "",
          ].join("")}
          description="Prueba con otra palabra, quita los filtros o agrégalo."
          action={
            <div className="flex flex-wrap justify-center gap-2">
              <Button variant="secondary" size="sm" onClick={() => filter("", null)}>
                Quitar filtros
              </Button>
              {query ? (
                <Button variant="ghost" size="sm" onClick={() => openNew(search.trim())}>
                  <span className="max-w-[14rem] truncate">Agregar «{search.trim()}»</span>
                </Button>
              ) : null}
            </div>
          }
        />
      ) : (
        <>
          <div className="flex min-h-6 items-center justify-between gap-2 text-xs text-text-3">
            <p role="status">
              {hasFilters ? `${visible.length} de ` : ""}
              {concepts.length} {concepts.length === 1 ? "concepto" : "conceptos"}
            </p>
            {hasFilters ? (
              <button
                type="button"
                onClick={() => filter("", null)}
                className="tap-target text-accent hover:underline"
              >
                Quitar filtros
              </button>
            ) : null}
          </div>
          <ul className="divide-y divide-border rounded-lg border border-border bg-surface">
            {visible.map((c) => {
              const open = expanded.has(c.id);
              return (
                <li key={c.id} id={`concept-${c.id}`} className="min-w-0 scroll-my-24">
                  <h3>
                    <button
                      type="button"
                      aria-expanded={open}
                      onClick={() => toggle(c.id)}
                      className="flex w-full items-start gap-3 p-4 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-accent/60"
                    >
                      <span className="min-w-0 flex-1">
                        <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
                          <span className="break-words text-base font-medium leading-tight text-text [overflow-wrap:anywhere]">
                            {c.term}
                          </span>
                          {c.topic && !topic ? <Badge variant="outline" className="max-w-full whitespace-normal [overflow-wrap:anywhere]">
                              {c.topic}
                            </Badge> : null}
                        </span>
                        {open ? null : (
                          <span className="mt-1 line-clamp-2 break-words text-sm font-normal text-text-2 [overflow-wrap:anywhere]">
                            {preview(c.definition, query)}
                          </span>
                        )}
                      </span>
                      <ChevronDown
                        aria-hidden
                        className={cn(
                          "h-4 w-4 shrink-0 text-text-3 transition-transform",
                          open && "rotate-180"
                        )}
                      />
                    </button>
                  </h3>
                  {open ? (
                    <div className="px-4 pb-3">
                      <p className="whitespace-pre-wrap text-sm leading-relaxed text-text-2 [overflow-wrap:anywhere]">
                        {c.definition}
                      </p>
                      <div className="mt-3 flex justify-between gap-2">
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => openEdit(c)}
                          aria-label={`Editar ${c.term}`}
                        >
                          <Pencil />
                          Editar
                        </Button>
                        <Button
                          variant="ghost"
                          size="sm"
                          className="text-danger hover:text-danger"
                          onClick={() => void handleDelete(c)}
                          aria-label={`Borrar ${c.term}`}
                        >
                          <Trash2 />
                          Borrar
                        </Button>
                      </div>
                    </div>
                  ) : null}
                </li>
              );
            })}
          </ul>
        </>
      )}

      <ConceptFormDialog
        open={formOpen}
        editing={editingId !== null}
        draft={editingId === null ? newDraft : editDraft}
        topics={topics}
        onChange={editingId === null ? setNewDraft : setEditDraft}
        onClose={() => setFormOpen(false)}
        onCancel={cancelForm}
        onSubmit={(values) =>
          editingId === null ? handleCreate(values) : handleUpdate(editingId, values)
        }
      />
    </div>
  );
}
