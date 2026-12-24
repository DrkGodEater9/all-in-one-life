"use client";

import * as React from "react";
import { Plus, Search, Trophy, X } from "lucide-react";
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

/** Atajo de la fila de cifras: aplica un filtro con un clic. */
function StatTile({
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
        "rounded-lg border bg-surface p-3 text-left transition-colors hover:border-accent/50",
        active ? "border-accent bg-accent-soft" : "border-border"
      )}
    >
      <p className="font-mono text-2xl tabular-nums text-text">{value}</p>
      <p className="mt-0.5 text-xs text-text-2">{label}</p>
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
      label: "Por abrir",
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
  ];

  async function donePending(h: Hackathon, item: string) {
    const snapshot = items;
    const pending = h.pending.filter((p) => p !== item);
    setItems((prev) => prev.map((x) => (x.id === h.id ? { ...x, pending } : x)));
    try {
      await api.patch(`/hackathons/${h.id}`, { pending });
    } catch (error) {
      setItems(snapshot);
      toast({ variant: "destructive", title: "No se pudo actualizar", description: errorMessage(error) });
    }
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

  return (
    <Tabs value={tab} onValueChange={setTab} className="space-y-5">
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {tiles.map((t) => (
          <StatTile key={t.label} label={t.label} value={t.value} active={t.on} onClick={t.go} />
        ))}
      </div>

      <div className="flex items-center justify-between gap-3">
        <TabsList>
          <TabsTrigger value="cards">Tarjetas</TabsTrigger>
          <TabsTrigger value="timeline">Cronología</TabsTrigger>
        </TabsList>
        <Button
          size="sm"
          onClick={() => {
            setEditing(null);
            setDialogOpen(true);
          }}
        >
          <Plus className="h-4 w-4" />
          <span className="hidden sm:inline">Nuevo hackatón</span>
          <span className="sr-only sm:hidden">Nuevo hackatón</span>
        </Button>
      </div>

      <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center">
        <div className="relative sm:w-64">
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

        <Select value={filters.status} onValueChange={(v) => set("status", v as Filters["status"])}>
          <SelectTrigger className="sm:w-44" aria-label="Filtrar por estado">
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
          <SelectTrigger className="sm:w-40" aria-label="Filtrar por modalidad">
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
            <SelectTrigger className="sm:w-40" aria-label="Filtrar por plataforma">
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

        <Select value={filters.sort} onValueChange={(v) => set("sort", v as SortKey)}>
          <SelectTrigger className="sm:w-52" aria-label="Ordenar por">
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

        {filtered ? (
          <Button variant="ghost" size="sm" onClick={() => setFilters(DEFAULT_FILTERS)}>
            <X className="h-4 w-4" />
            Limpiar
          </Button>
        ) : null}

        <p className="text-xs text-text-3 sm:ml-auto">
          {visible.length} de {items.length}
        </p>
      </div>

      {loading ? (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          <Skeleton className="h-72 w-full" />
          <Skeleton className="h-72 w-full" />
          <Skeleton className="h-72 w-full" />
        </div>
      ) : failed && items.length === 0 ? (
        <ErrorState title="No se pudieron cargar los hackatones" onRetry={load} />
      ) : (
        <>
          <TabsContent value="cards" className="mt-0">
            {visible.length === 0 ? (
              <EmptyState
                icon={Trophy}
                title={filtered ? "Ningún hackatón coincide" : "Aún no hay hackatones"}
                description={
                  filtered
                    ? "Prueba con otros filtros o limpia la búsqueda."
                    : "Agrega los que sigas con sus fechas y lo que te falta por hacer."
                }
              />
            ) : (
              <div className="grid items-start gap-4 md:grid-cols-2 xl:grid-cols-3">
                {visible.map((h) => (
                  <HackathonCard
                    key={h.id}
                    h={h}
                    onEdit={() => {
                      setEditing(h);
                      setDialogOpen(true);
                    }}
                    onDelete={() => void remove(h)}
                    onDonePending={(item) => void donePending(h, item)}
                  />
                ))}
              </div>
            )}
          </TabsContent>
          <TabsContent value="timeline" className="mt-0">
            <HackathonTimeline items={visible} />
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
