"use client";

import * as React from "react";
import {
  DndContext,
  DragOverlay,
  KeyboardSensor,
  PointerSensor,
  closestCorners,
  useDroppable,
  useSensor,
  useSensors,
  type DragEndEvent,
  type DragOverEvent,
  type DragStartEvent,
} from "@dnd-kit/core";
import {
  SortableContext,
  arrayMove,
  rectSortingStrategy,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import Link from "next/link";
import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp, Check, LayoutGrid, RotateCcw } from "lucide-react";
import { api } from "@/lib/api";
import { PageHeader } from "@/components/layout/PageHeader";
import { useModulePrefs } from "@/components/layout/ModulePrefs";
import { usePalette } from "@/components/modules/settings/use-palette";
import { Button, EmptyState, ToastAction, toast } from "@/components/ui";
import { cn } from "@/lib/utils";
import { BalanceWidget } from "./balance-widget";
import { CaloriesWidget } from "./calories-widget";
import { UpcomingEventsWidget } from "./upcoming-events-widget";
import { UrgentTasksWidget } from "./urgent-tasks-widget";
import { ProjectsWidget } from "./projects-widget";
import { MedicationsWidget } from "./medications-widget";
import { StreaksSection } from "./streaks-section";
import {
  BlogWidget,
  ConceptsWidget,
  CoursesWidget,
  GymWidget,
  HackathonsWidget,
  JobsWidget,
  PensumWidget,
} from "./more-widgets";
import { OrganizeContext, WidgetRetryContext, type CardMove } from "./widget-shell";

/** Una card por módulo. El id es lo que se guarda en el orden del usuario. */
const WIDGETS: Record<string, { label: string; Component: React.ComponentType }> = {
  finance: { label: "Saldo", Component: BalanceWidget },
  nutrition: { label: "Calorías de hoy", Component: CaloriesWidget },
  gym: { label: "Gym", Component: GymWidget },
  medications: { label: "Medicamentos de hoy", Component: MedicationsWidget },
  calendar: { label: "Próximos eventos", Component: UpcomingEventsWidget },
  tasks: { label: "Tareas urgentes", Component: UrgentTasksWidget },
  streaks: { label: "Rachas", Component: StreaksSection },
  projects: { label: "Proyectos", Component: ProjectsWidget },
  blog: { label: "Blog", Component: BlogWidget },
  concepts: { label: "Conceptos", Component: ConceptsWidget },
  courses: { label: "Cursos", Component: CoursesWidget },
  jobs: { label: "Empleo", Component: JobsWidget },
  hackathons: { label: "Hackatones", Component: HackathonsWidget },
  pensum: { label: "Pensum", Component: PensumWidget },
};
const ALL_IDS = Object.keys(WIDGETS);
const COLUMN_COUNT = 3;

/** Reparto inicial: arriba lo que se consulta a diario; abajo lo ocasional. */
const DEFAULT_COLUMNS: string[][] = [
  ["medications", "finance", "projects", "courses", "blog"],
  ["tasks", "nutrition", "gym", "jobs", "concepts"],
  ["calendar", "streaks", "hackathons", "pensum"],
];
/** Orden inicial con una sola columna (celular) y en bento, por frecuencia de uso. */
const DEFAULT_ORDER = [
  "medications",
  "tasks",
  "calendar",
  "streaks",
  "nutrition",
  "finance",
  "gym",
  "projects",
  "courses",
  "jobs",
  "hackathons",
  "pensum",
  "concepts",
  "blog",
];

/**
 * Estilos con diseño bento (todas las paletas menos la clásica): una sola rejilla
 * de 3 columnas en la que cada card ocupa 1 o 2 (se elige en «Organizar»). Usa el mismo orden que el celular (`order`), no las columnas de la clásica.
 * Mientras el usuario no elija, Finanzas, Medicamentos y Proyectos ocupan 2.
 */
const DEFAULT_WIDE = ["finance", "medications", "projects"];
const KEY_WIDE = "dashboard-wide-v1";

/** Solo ids conocidos y sin repetir; cualquier otra cosa cae en los tamaños por defecto. */
function sanitizeWide(input: unknown): string[] {
  if (!Array.isArray(input)) return DEFAULT_WIDE;
  return [...new Set(input.filter((id): id is string => typeof id === "string" && id in WIDGETS))];
}

const KEY_DESKTOP = "dashboard-columns-v1";
const KEY_MOBILE = "dashboard-order-v1";

// ── Persistencia (solo en este navegador) ────────────────────────────────

function read<T>(key: string): T | null {
  try {
    const raw = window.localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
}

function write(key: string, value: unknown) {
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Modo privado o cuota llena: el orden vive solo en memoria.
  }
}

/** Quita ids desconocidos/repetidos y agrega los que falten (cards nuevas). */
function sanitizeColumns(input: unknown): string[][] {
  const seen = new Set<string>();
  const cols: string[][] = Array.from({ length: COLUMN_COUNT }, () => []);
  if (Array.isArray(input)) {
    input.slice(0, COLUMN_COUNT).forEach((col, i) => {
      if (!Array.isArray(col)) return;
      for (const id of col) {
        if (typeof id === "string" && id in WIDGETS && !seen.has(id)) {
          seen.add(id);
          cols[i].push(id);
        }
      }
    });
  }
  for (const id of ALL_IDS) {
    if (seen.has(id)) continue;
    const shortest = cols.reduce((m, c, i) => (c.length < cols[m].length ? i : m), 0);
    cols[shortest].push(id);
  }
  return cols;
}

function sanitizeOrder(input: unknown): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  if (Array.isArray(input)) {
    for (const id of input) {
      if (typeof id === "string" && id in WIDGETS && !seen.has(id)) {
        seen.add(id);
        out.push(id);
      }
    }
  }
  for (const id of DEFAULT_ORDER) if (!seen.has(id)) out.push(id);
  return out;
}

// ── Una card arrastrable ─────────────────────────────────────────────────

/** Lo que cada card necesita solo en modo «Organizar». */
interface CardControls {
  moves: CardMove[];
  size: { wide: boolean; toggle: () => void } | null;
}

function SortableCard({ id, wide = false, controls }: { id: string; wide?: boolean; controls: CardControls | null }) {
  const { setNodeRef, setActivatorNodeRef, attributes, listeners, transform, transition, isDragging } =
    useSortable({ id, disabled: !controls });
  const { Component } = WIDGETS[id];
  const [attempt, setAttempt] = React.useState(0);
  const retry = React.useCallback(() => setAttempt((n) => n + 1), []);

  const organize = controls
    ? {
        handle: { setActivatorNodeRef, attributes: attributes as React.HTMLAttributes<HTMLElement>, listeners },
        ...controls,
      }
    : null;

  return (
    <div
      ref={setNodeRef}
      style={{ transform: CSS.Translate.toString(transform), transition }}
      className={cn("min-w-0", wide && "sm:col-span-2 md:col-span-1 min-[900px]:col-span-2", isDragging && "opacity-40")}
    >
      <OrganizeContext.Provider value={organize}>
        <WidgetRetryContext.Provider value={retry}>
          <Component key={attempt} />
        </WidgetRetryContext.Provider>
      </OrganizeContext.Provider>
    </div>
  );
}

function Column({
  id,
  items,
  controlsFor,
}: {
  id: string;
  items: string[];
  controlsFor: (id: string) => CardControls | null;
}) {
  const { setNodeRef, isOver } = useDroppable({ id });
  return (
    <SortableContext items={items} strategy={verticalListSortingStrategy}>
      <div
        ref={setNodeRef}
        className={cn(
          "flex min-h-40 min-w-0 flex-col gap-4 rounded-xl transition-colors",
          isOver && items.length === 0 && "bg-accent-soft"
        )}
      >
        {items.map((itemId) => (
          <SortableCard key={itemId} id={itemId} controls={controlsFor(itemId)} />
        ))}
      </div>
    </SortableContext>
  );
}

/** Lo que flota bajo el dedo/cursor: ligero, para no volver a cargar datos. */
function DragPreview({ id }: { id: string }) {
  return (
    <div className="rounded-xl border border-accent bg-surface px-4 py-3 text-sm font-medium text-text shadow-lg">
      {WIDGETS[id].label}
    </div>
  );
}

// ── Tablero ──────────────────────────────────────────────────────────────

/** Pantallas anchas: 3 columnas. Por debajo, una sola. */
function useIsWide() {
  const [wide, setWide] = React.useState<boolean | null>(null);
  React.useEffect(() => {
    const mq = window.matchMedia("(min-width: 1100px)");
    const update = () => setWide(mq.matches);
    update();
    mq.addEventListener("change", update);
    return () => mq.removeEventListener("change", update);
  }, []);
  return wide;
}

export function DashboardBoard() {
  const wide = useIsWide();
  const { palette, hydrated: paletteReady } = usePalette();
  const bento = palette !== "clasico";
  const { isWidgetHidden } = useModulePrefs();
  const visible = (ids: string[]) => ids.filter((id) => !isWidgetHidden(id));
  const [columns, setColumns] = React.useState<string[][]>(DEFAULT_COLUMNS);
  const [order, setOrder] = React.useState<string[]>(DEFAULT_ORDER);
  const [wideIds, setWideIds] = React.useState<string[]>(DEFAULT_WIDE);
  const [activeId, setActiveId] = React.useState<string | null>(null);
  const [organizing, setOrganizing] = React.useState(false);
  const [today, setToday] = React.useState("");
  React.useEffect(() => {
    const text = new Date().toLocaleDateString("es", { weekday: "long", day: "numeric", month: "long" });
    setToday(text.charAt(0).toUpperCase() + text.slice(1));
  }, []);

  // `dirty` solo se activa por acciones del usuario (soltar una card, restablecer),
  // nunca por cargar datos ni por los movimientos intermedios de un arrastre.
  const dirty = React.useRef(false);
  const [hydrated, setHydrated] = React.useState(false);
  const [saveTick, setSaveTick] = React.useState(0);
  const markDirty = React.useCallback(() => {
    dirty.current = true;
    setSaveTick((t) => t + 1);
  }, []);

  // 1) pinta al instante lo que haya en este navegador; 2) la nube manda.
  React.useEffect(() => {
    const localCols = read(KEY_DESKTOP);
    const localOrder = read(KEY_MOBILE);
    setColumns(sanitizeColumns(localCols));
    setOrder(sanitizeOrder(localOrder));
    const localWide = read(KEY_WIDE);
    setWideIds(sanitizeWide(localWide));

    let cancelled = false;
    api
      .get<{ columns: unknown; order: unknown; wide?: unknown } | null>("/dashboard/layout")
      .then((remote) => {
        if (cancelled) return;
        if (remote) {
          const c = sanitizeColumns(remote.columns);
          const o = sanitizeOrder(remote.order);
          setColumns(c);
          setOrder(o);
          write(KEY_DESKTOP, c);
          write(KEY_MOBILE, o);
          // null/ausente = nunca eligió tamaños en la nube: se queda con lo local.
          if (Array.isArray(remote.wide)) {
            const w = sanitizeWide(remote.wide);
            setWideIds(w);
            write(KEY_WIDE, w);
          }
        } else if (localCols || localOrder || localWide) {
          // Había un orden guardado solo en este navegador: súbelo a la nube.
          markDirty();
        }
      })
      .catch(() => {
        // Sin red o sin sesión: se queda con lo local.
      })
      .finally(() => {
        if (!cancelled) setHydrated(true);
      });
    return () => {
      cancelled = true;
    };
  }, [markDirty]);

  // Guarda (con una pausa de 600 ms, para no mandar una petición por cada soltada).
  React.useEffect(() => {
    if (!hydrated || !dirty.current) return;
    write(KEY_DESKTOP, columns);
    write(KEY_MOBILE, order);
    write(KEY_WIDE, wideIds);
    const t = window.setTimeout(() => {
      dirty.current = false;
      api.put("/dashboard/layout", { columns, order, wide: wideIds }).catch(() => {
        toast({
          variant: "destructive",
          title: "No se pudo guardar el orden",
          description: "Quedó guardado en este dispositivo; se reintentará en el próximo cambio.",
        });
        dirty.current = true;
      });
    }, 600);
    return () => window.clearTimeout(t);
  }, [columns, order, wideIds, hydrated, saveTick]);

  // Arrastrar solo desde el agarre (⋮⋮): así el resto de la card sigue
  // siendo clickable y, en celular, el scroll no se confunde con un arrastre.
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates })
  );

  const findColumn = (id: string, cols: string[][]) =>
    id.startsWith("col-") ? Number(id.slice(4)) : cols.findIndex((c) => c.includes(id));

  function onDragStart(e: DragStartEvent) {
    setActiveId(String(e.active.id));
  }

  /** Mientras arrastras sobre otra columna, la card ya se mueve a ella. */
  function onDragOver(e: DragOverEvent) {
    const { active, over } = e;
    if (!over) return;
    const activeKey = String(active.id);
    const overKey = String(over.id);
    setColumns((prev) => {
      const from = findColumn(activeKey, prev);
      const to = findColumn(overKey, prev);
      if (from < 0 || to < 0 || from === to) return prev;
      const target = prev[to];
      let index = target.length;
      if (!overKey.startsWith("col-")) {
        const overIndex = target.indexOf(overKey);
        const below =
          active.rect.current.translated &&
          active.rect.current.translated.top > over.rect.top + over.rect.height / 2;
        index = overIndex + (below ? 1 : 0);
      }
      return prev.map((col, i) => {
        if (i === from) return col.filter((x) => x !== activeKey);
        if (i === to) return [...col.slice(0, index), activeKey, ...col.slice(index)];
        return col;
      });
    });
  }

  function onDragEndDesktop(e: DragEndEvent) {
    setActiveId(null);
    const { active, over } = e;
    markDirty();
    setColumns((prev) => {
      let next = prev;
      if (over) {
        const activeKey = String(active.id);
        const overKey = String(over.id);
        const col = findColumn(activeKey, prev);
        if (col >= 0 && findColumn(overKey, prev) === col && !overKey.startsWith("col-")) {
          const oldIndex = prev[col].indexOf(activeKey);
          const newIndex = prev[col].indexOf(overKey);
          if (oldIndex !== newIndex) {
            next = prev.map((c, i) => (i === col ? arrayMove(c, oldIndex, newIndex) : c));
          }
        }
      }
      return next;
    });
  }

  function onDragEndMobile(e: DragEndEvent) {
    setActiveId(null);
    const { active, over } = e;
    if (!over || active.id === over.id) return;
    markDirty();
    setOrder((prev) => arrayMove(prev, prev.indexOf(String(active.id)), prev.indexOf(String(over.id))));
  }

  function toggleWide(id: string) {
    markDirty();
    setWideIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  }

  function reset() {
    const previous = { columns, order, wideIds };
    toast({
      title: "Orden y tamaños restablecidos",
      action: (
        <ToastAction
          altText="Deshacer"
          onClick={() => {
            markDirty();
            setColumns(previous.columns);
            setOrder(previous.order);
            setWideIds(previous.wideIds);
          }}
        >
          Deshacer
        </ToastAction>
      ),
    });
    markDirty();
    setColumns(DEFAULT_COLUMNS);
    setOrder(DEFAULT_ORDER);
    setWideIds(DEFAULT_WIDE);
  }

  /** Flechas: la alternativa al arrastre, con un solo toque. */
  function swapInOrder(id: string, neighbor: string) {
    markDirty();
    setOrder((prev) => arrayMove(prev, prev.indexOf(id), prev.indexOf(neighbor)));
  }

  function listControls(id: string): CardControls | null {
    if (!organizing) return null;
    const ids = visible(order);
    const i = ids.indexOf(id);
    return {
      moves: [
        { label: "Mover antes", icon: ArrowUp, disabled: i === 0, run: () => swapInOrder(id, ids[i - 1]) },
        { label: "Mover después", icon: ArrowDown, disabled: i === ids.length - 1, run: () => swapInOrder(id, ids[i + 1]) },
      ],
      size: bento ? { wide: wideIds.includes(id), toggle: () => toggleWide(id) } : null,
    };
  }

  /** Clásico en pantalla ancha: arriba/abajo en la columna y de columna a columna. */
  function columnControls(id: string): CardControls | null {
    if (!organizing) return null;
    const col = findColumn(id, columns);
    const ids = visible(columns[col]);
    const i = ids.indexOf(id);

    const swap = (neighbor: string) => {
      markDirty();
      setColumns((prev) =>
        prev.map((c, n) => (n === col ? arrayMove(c, c.indexOf(id), c.indexOf(neighbor)) : c))
      );
    };
    const shift = (to: number) => {
      markDirty();
      setColumns((prev) =>
        prev.map((c, n) => {
          if (n === col) return c.filter((x) => x !== id);
          if (n === to) return [...c.slice(0, i), id, ...c.slice(i)];
          return c;
        })
      );
    };

    return {
      moves: [
        { label: "Subir", icon: ArrowUp, disabled: i === 0, run: () => swap(ids[i - 1]) },
        { label: "Bajar", icon: ArrowDown, disabled: i === ids.length - 1, run: () => swap(ids[i + 1]) },
        { label: "Mover a la columna izquierda", icon: ArrowLeft, disabled: col === 0, run: () => shift(col - 1) },
        { label: "Mover a la columna derecha", icon: ArrowRight, disabled: col === COLUMN_COUNT - 1, run: () => shift(col + 1) },
      ],
      size: null,
    };
  }

  const overlay = (
    <DragOverlay dropAnimation={null}>{activeId ? <DragPreview id={activeId} /> : null}</DragOverlay>
  );

  const ready = wide !== null && paletteReady;

  return (
    <div>
      <PageHeader
        title="Home"
        description={organizing ? "Arrastra ⋮⋮ o usa las flechas." : today || "\u00a0"}
        className="flex-row items-center justify-between"
        action={
          <div className="flex flex-wrap justify-end gap-2">
            {organizing ? (
              <>
                <Button variant="ghost" size="sm" onClick={reset}>
                  <RotateCcw className="h-3.5 w-3.5" />
                  Restablecer orden
                </Button>
                <Button size="sm" onClick={() => setOrganizing(false)}>
                  <Check className="h-3.5 w-3.5" />
                  Listo
                </Button>
              </>
            ) : (
              <Button variant="ghost" size="sm" onClick={() => setOrganizing(true)}>
                <LayoutGrid className="h-3.5 w-3.5" />
                Organizar
              </Button>
            )}
          </div>
        }
      />

      {!ready ? (
        <div className="grid gap-4 lg:grid-cols-3" aria-hidden>
          {[0, 1, 2].map((i) => (
            <div key={i} className="h-40 rounded-xl border border-border bg-surface" />
          ))}
        </div>
      ) : visible(ALL_IDS).length === 0 ? (
        <EmptyState
          icon={LayoutGrid}
          title="No hay cards visibles"
          description="Ocultaste todas las cards del Home."
          action={
            <Button asChild size="sm">
              <Link href="/settings">Elegir cards en Configuración</Link>
            </Button>
          }
        />
      ) : bento ? (
        <DndContext
          key="bento"
          sensors={sensors}
          collisionDetection={closestCorners}
          onDragStart={onDragStart}
          onDragEnd={onDragEndMobile}
          onDragCancel={() => setActiveId(null)}
        >
          <SortableContext items={visible(order)} strategy={rectSortingStrategy}>
            <div className="grid grid-cols-1 gap-4 [grid-auto-flow:dense] sm:grid-cols-2 md:grid-cols-1 min-[900px]:grid-cols-2 min-[1100px]:grid-cols-3">
              {visible(order).map((id) => (
                <SortableCard key={id} id={id} wide={wideIds.includes(id)} controls={listControls(id)} />
              ))}
            </div>
          </SortableContext>
          {overlay}
        </DndContext>
      ) : wide ? (
        <DndContext
          key="columns"
          sensors={sensors}
          collisionDetection={closestCorners}
          onDragStart={onDragStart}
          onDragOver={onDragOver}
          onDragEnd={onDragEndDesktop}
          onDragCancel={() => setActiveId(null)}
        >
          <div className="grid grid-cols-3 items-stretch gap-4">
            {columns.map((items, i) => (
              <Column key={i} id={`col-${i}`} items={visible(items)} controlsFor={columnControls} />
            ))}
          </div>
          {overlay}
        </DndContext>
      ) : (
        <DndContext
          key="list"
          sensors={sensors}
          collisionDetection={closestCorners}
          onDragStart={onDragStart}
          onDragEnd={onDragEndMobile}
          onDragCancel={() => setActiveId(null)}
        >
          <SortableContext items={visible(order)} strategy={verticalListSortingStrategy}>
            <div className="flex flex-col gap-4">
              {visible(order).map((id) => (
                <SortableCard key={id} id={id} controls={listControls(id)} />
              ))}
            </div>
          </SortableContext>
          {overlay}
        </DndContext>
      )}

      {organizing ? (
        <p className="mt-4 text-center text-xs text-text-3">
          Para ocultar o mostrar cards,{" "}
          <Link href="/settings" className="text-accent underline underline-offset-2">
            ve a Configuración
          </Link>
          .
        </p>
      ) : null}
    </div>
  );
}
