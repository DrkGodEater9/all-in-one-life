"use client";

import * as React from "react";
import { Plus, Search, SlidersHorizontal, Trophy, X } from "lucide-react";
import { api, ApiClientError } from "@/lib/api";
import {
  Button,
  EmptyState,
  Input,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Skeleton,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
  toast,
  ToastAction,
} from "@/components/ui";
import { cn } from "@/lib/utils";
import {
  HACKATHON_STATUSES,
  HACKATHON_STATUS_LABEL,
  MODALITIES,
  MODALITY_LABEL,
} from "./constants";
import { HackathonCard } from "./HackathonCard";
import { HackathonDialog } from "./HackathonDialog";
import { HackathonTimeline } from "./HackathonTimeline";
import type { Hackathon } from "./types";
import {
  ARCHIVED,
  DEFAULT_FILTERS,
  filterHackathons,
  hasActiveFilters,
  timelineHackathons,
  type Filters,
  type SortKey,
} from "./utils";
import { confirmAction } from "@/components/ui/confirm";
import { useUrlTab } from "@/lib/use-url-tab";
import { ErrorState } from "@/components/ui/error-state";

const ALL = "all";

const SORT_LABEL: Record<SortKey, string> = {
  next: "Próximo hito",
  start: "Fecha de inicio",
  name: "Nombre (A–Z)",
  recent: "Agregados recientemente",
};

function errorMessage(e: unknown) {
  return e instanceof ApiClientError ? e.message : "Inténtalo de nuevo";
}

/** Atajo de un toque: aplica un filtro y muestra cuántos hay. */
function QuickFilter({
  label,
  value,
  active,
  onClick,
}: {
  label: string;
  value: number;
  active: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={cn(
        "inline-flex h-8 items-center gap-1.5 rounded-full border px-3 text-xs transition-colors hover:border-accent/50 [@media(pointer:coarse)]:h-10",
        active ? "border-accent bg-accent-soft text-text" : "border-border bg-surface text-text-2"
      )}
    >
      {label}
      <span className="font-mono tabular-nums text-text">{value}</span>
    </button>
  );
}

const TABS = ["cards", "timeline"] as const;

export function HackathonsClient() {
  const [tab, setTab] = useUrlTab(TABS, "cards");
  const [items, setItems] = React.useState<Hackathon[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [failed, setFailed] = React.useState(false);
  const [filters, setFilters] = React.useState<Filters>(DEFAULT_FILTERS);
  const [dialogOpen, setDialogOpen] = React.useState(false);
  const [editing, setEditing] = React.useState<Hackathon | null>(null);
  const [filtersOpen, setFiltersOpen] = React.useState(false);
  const itemsRef = React.useRef(items);
  itemsRef.current = items;

  const set = <K extends keyof Filters>(key: K, value: Filters[K]) =>
    setFilters((f) => ({ ...f, [key]: value }));

  const load = React.useCallback(() => {
    setFailed(false);
    api
      .get<Hackathon[]>("/hackathons")
      .then(setItems)
      .catch((error: unknown) => {
        setFailed(true);
        toast({
          variant: "destructive",
          title: "No se pudieron cargar los hackatones",
          description: errorMessage(error),
        });
      })
      .finally(() => setLoading(false));
  }, []);

  React.useEffect(load, [load]);

  const platforms = React.useMemo(
    () =>
      Array.from(new Set(items.map((h) => h.platform).filter((p): p is string => Boolean(p)))).sort(
        (a, b) => a.localeCompare(b, "es")
      ),
    [items]
  );

  const visible = React.useMemo(() => filterHackathons(items, filters), [items, filters]);

  const active = items.filter((h) => !ARCHIVED.has(h.status));
  const tiles = [
    {
      label: "Activos",
      value: active.length,
      on: filters.status === "active" && !filters.onlyApplied && !filters.onlyPending,
      go: () => setFilters({ ...DEFAULT_FILTERS }),
    },
    {
      label: "Inscritos",
      value: active.filter((h) => h.applied).length,
      on: filters.onlyApplied,
      go: () => setFilters({ ...DEFAULT_FILTERS, onlyApplied: true }),
    },
    {
      label: "Aún no abren",
      value: active.filter((h) => h.status === "aun_no_abre").length,
      on: filters.status === "aun_no_abre",
      go: () => setFilters({ ...DEFAULT_FILTERS, status: "aun_no_abre" }),
    },
    {
      label: "Con pendientes",
      value: active.filter((h) => h.pending.length > 0).length,
      on: filters.onlyPending,
      go: () => setFilters({ ...DEFAULT_FILTERS, onlyPending: true }),
    },
    {
      label: "Finalizados",
      value: items.filter((h) => h.status === "finalizado").length,
      on: filters.status === "finalizado",
      go: () => setFilters({ ...DEFAULT_FILTERS, status: "finalizado" }),
    },
  ];

  async function savePending(id: number, pending: string[]) {
    const snapshot = itemsRef.current;
    const nextItems = snapshot.map((x) => (x.id === id ? { ...x, pending } : x));
    itemsRef.current = nextItems;
    setItems(nextItems);
    try {
      await api.patch(`/hackathons/${id}`, { pending });
      return true;
    } catch (error) {
      itemsRef.current = snapshot;
      setItems(snapshot);
      toast({ variant: "destructive", title: "No se pudo actualizar", description: errorMessage(error) });
      return false;
    }
  }

  /** Devuelve a la lista lo que se marcó, en su posición original. */
  function undoPending(id: number, before: string[], item: string) {
    const current = itemsRef.current.find((x) => x.id === id);
    if (!current || current.pending.includes(item)) return;
    const restored = [...current.pending];
    before.forEach((p, i) => {
      if (p === item) restored.splice(i, 0, p);
    });
    void savePending(id, restored);
  }

  async function donePending(h: Hackathon, item: string) {
    const ok = await savePending(
      h.id,
      h.pending.filter((p) => p !== item)
    );
    if (!ok) return;
    toast({
      title: "Pendiente marcado como hecho",
      description: item,
      action: (
        <ToastAction altText="Deshacer" onClick={() => undoPending(h.id, h.pending, item)}>
          Deshacer
        </ToastAction>
      ),
    });
  }

  async function remove(h: Hackathon) {
    if (!(await confirmAction({ title: `¿Eliminar el hackatón «${h.name}»?`, confirmLabel: "Eliminar hackatón" }))) return;
    try {
      await api.delete(`/hackathons/${h.id}`);
      toast({ title: "Hackatón eliminado" });
      load();
    } catch (error) {
      toast({ variant: "destructive", title: "No se pudo eliminar", description: errorMessage(error) });
    }
  }

  const filtered = hasActiveFilters(filters);
  const clearFilters = () => setFilters(DEFAULT_FILTERS);

  function openDialog(h: Hackathon | null) {
    setEditing(h);
    setDialogOpen(true);
  }

  // Filtros puestos, cada uno con su forma de quitarlo.
  const chips: { label: string; remove: () => void }[] = [];
  if (filters.search.trim()) {
    chips.push({ label: `Búsqueda: ${filters.search.trim()}`, remove: () => set("search", "") });
  }
  if (filters.status !== DEFAULT_FILTERS.status) {
    chips.push({
      label: filters.status === "all" ? "Todos los estados" : HACKATHON_STATUS_LABEL[filters.status as Hackathon["status"]],
      remove: () => set("status", DEFAULT_FILTERS.status),
    });
  }
  if (filters.modality !== "all") {
    chips.push({ label: MODALITY_LABEL[filters.modality], remove: () => set("modality", "all") });
  }
  if (filters.platform !== "all") {
    chips.push({ label: filters.platform, remove: () => set("platform", "all") });
  }
  if (filters.onlyApplied) chips.push({ label: "Solo inscritos", remove: () => set("onlyApplied", false) });
  if (filters.onlyPending) chips.push({ label: "Con pendientes", remove: () => set("onlyPending", false) });
  // En el contador del botón no entra la búsqueda: ya se ve en su campo.
  const panelCount = chips.length - (filters.search.trim() ? 1 : 0);

  const newButton = (
    <Button size="sm" onClick={() => openDialog(null)}>
      <Plus className="h-4 w-4" />
      Nuevo hackatón
    </Button>
  );

  const emptyFirstUse = (
    <EmptyState
      icon={Trophy}
      title="Aún no hay hackatones"
      description="Agrega los que sigas con sus fechas y lo que te falta por hacer."
      action={newButton}
    />
  );

  return (
    <Tabs value={tab} onValueChange={setTab} className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <TabsList>
          <TabsTrigger value="cards">Tarjetas</TabsTrigger>
          <TabsTrigger value="timeline">Cronología</TabsTrigger>
        </TabsList>
        {/* Sin ningún hackatón, el botón vive en el estado vacío: una sola acción principal. */}
        {!loading && !failed && items.length === 0 ? null : newButton}
      </div>

      {items.length > 0 ? (
        <>
          <div className="flex flex-wrap gap-2" role="group" aria-label="Filtros rápidos">
            {tiles.map((t) => (
              <QuickFilter key={t.label} label={t.label} value={t.value} active={t.on} onClick={t.go} />
            ))}
          </div>

          <div className="space-y-2">
            <div className="flex flex-col gap-2 lg:flex-row lg:flex-wrap lg:items-center">
              <div className="flex items-center gap-2">
                <div className="relative min-w-0 flex-1 lg:w-64">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-text-3" />
                  <Input
                    value={filters.search}
                    onChange={(e) => set("search", e.target.value)}
                    maxLength={200}
                    placeholder="Buscar hackatón"
                    className="pl-9"
                    aria-label="Buscar hackatón"
                  />
                </div>
                <Button
                  variant="outline"
                  className="shrink-0 lg:hidden [@media(pointer:coarse)]:h-10"
                  onClick={() => setFiltersOpen((v) => !v)}
                  aria-expanded={filtersOpen}
                  aria-controls="hk-filtros"
                >
                  <SlidersHorizontal className="h-4 w-4" />
                  Filtros{panelCount > 0 ? ` (${panelCount})` : ""}
                </Button>
              </div>

              <div
                id="hk-filtros"
                className={cn(
                  "gap-2 sm:grid-cols-2 lg:contents",
                  filtersOpen ? "grid" : "hidden"
                )}
              >
                <Select value={filters.status} onValueChange={(v) => set("status", v as Filters["status"])}>
                  <SelectTrigger className="lg:w-44" aria-label="Filtrar por estado">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="active">Activos</SelectItem>
                    <SelectItem value="all">Todos los estados</SelectItem>
                    {HACKATHON_STATUSES.map((s) => (
                      <SelectItem key={s} value={s}>
                        {HACKATHON_STATUS_LABEL[s]}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>

                <Select value={filters.modality} onValueChange={(v) => set("modality", v as Filters["modality"])}>
                  <SelectTrigger className="lg:w-40" aria-label="Filtrar por modalidad">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value={ALL}>Toda modalidad</SelectItem>
                    {MODALITIES.map((m) => (
                      <SelectItem key={m} value={m}>
                        {MODALITY_LABEL[m]}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>

                {platforms.length > 0 ? (
                  <Select value={filters.platform} onValueChange={(v) => set("platform", v)}>
                    <SelectTrigger className="lg:w-40" aria-label="Filtrar por plataforma">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value={ALL}>Toda plataforma</SelectItem>
                      {platforms.map((p) => (
                        <SelectItem key={p} value={p}>
                          {p}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                ) : null}

                {/* La cronología siempre va por fecha: ordenar solo aplica a las tarjetas. */}
                {tab === "cards" ? (
                  <Select value={filters.sort} onValueChange={(v) => set("sort", v as SortKey)}>
                    <SelectTrigger className="lg:w-56" aria-label="Ordenar por">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {(Object.keys(SORT_LABEL) as SortKey[]).map((k) => (
                        <SelectItem key={k} value={k}>
                          {SORT_LABEL[k]}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                ) : null}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <p className="text-xs text-text-3" aria-live="polite">
                {tab === "timeline" && filters.status === "active"
                  ? "Fechas de tus hackatones activos y finalizados"
                  : filtered
                    ? `${visible.length} de ${items.length} hackatones`
                    : `${visible.length} ${visible.length === 1 ? "hackatón activo" : "hackatones activos"}`}
              </p>
              {chips.map((c, i) => (
                <button
                  key={`${i}-${c.label}`}
                  type="button"
                  onClick={c.remove}
                  aria-label={`Quitar filtro: ${c.label}`}
                  className="inline-flex h-7 max-w-full items-center gap-1 rounded-full border border-border bg-surface-2 px-2.5 text-xs text-text [@media(pointer:coarse)]:h-9"
                >
                  <span className="truncate">{c.label}</span>
                  <X className="h-3 w-3 shrink-0 text-text-3" />
                </button>
              ))}
              {filtered ? (
                <Button variant="ghost" size="sm" onClick={clearFilters}>
                  Limpiar filtros
                </Button>
              ) : null}
            </div>
          </div>
        </>
      ) : null}

      {loading ? (
        <div className="grid gap-4 grid-cols-[repeat(auto-fill,minmax(min(100%,17rem),1fr))]" aria-busy="true" aria-label="Cargando hackatones">
          <Skeleton className="h-52 w-full" />
          <Skeleton className="h-52 w-full" />
          <Skeleton className="h-52 w-full" />
        </div>
      ) : failed && items.length === 0 ? (
        <ErrorState title="No se pudieron cargar los hackatones" onRetry={load} />
      ) : (
        <>
          <TabsContent value="cards" className="mt-0">
            {items.length === 0 ? (
              emptyFirstUse
            ) : visible.length === 0 ? (
              <EmptyState
                icon={Trophy}
                title={filtered ? "Ningún hackatón coincide" : "No tienes hackatones activos"}
                description={
                  filtered
                    ? "Quita algún filtro o cambia la búsqueda."
                    : "Los que tienes están finalizados o descartados."
                }
                action={
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={filtered ? clearFilters : () => set("status", "all")}
                  >
                    {filtered ? "Limpiar filtros" : "Ver todos"}
                  </Button>
                }
              />
            ) : (
              <div className="grid items-start gap-4 grid-cols-[repeat(auto-fill,minmax(min(100%,17rem),1fr))]">
                {visible.map((h) => (
                  <HackathonCard
                    key={h.id}
                    h={h}
                    onEdit={() => openDialog(h)}
                    onDelete={() => void remove(h)}
                    onDonePending={(item) => void donePending(h, item)}
                  />
                ))}
              </div>
            )}
          </TabsContent>
          <TabsContent value="timeline" className="mt-0">
            {items.length === 0 ? (
              emptyFirstUse
            ) : (
              <HackathonTimeline
                items={timelineHackathons(items, filters)}
                onOpen={openDialog}
                onClearFilters={filtered ? clearFilters : undefined}
              />
            )}
          </TabsContent>
        </>
      )}

      <HackathonDialog
        open={dialogOpen}
        initial={editing}
        onOpenChange={setDialogOpen}
        onSaved={load}
      />
    </Tabs>
  );
}
