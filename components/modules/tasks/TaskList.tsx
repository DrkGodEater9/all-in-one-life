"use client";

import * as React from "react";
import { ChevronDown, ListChecks, Search, SlidersHorizontal, X } from "lucide-react";
import { cn } from "@/lib/utils";
import {
  Button,
  EmptyState,
  Input,
  Label,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Skeleton,
} from "@/components/ui";
import {
  QUADRANTS,
  QUADRANT_GRID_ORDER,
  QUADRANT_META,
  TASK_STATUSES,
  TASK_STATUS_LABELS,
  type QuadrantKey,
  type TaskDTO,
  type TaskLabelWithCount,
  type TaskStatus,
} from "./constants";
import { byDue, dateGroupLabel, formatDateKeyShort, isOverdue } from "./format";
import { TaskCard } from "./TaskCard";

const ALL = "all";
const OVERDUE = "overdue";

type GroupBy = "none" | "quadrant" | "label" | "date";

const GROUP_LABELS: Record<GroupBy, string> = {
  none: "Sin agrupar",
  quadrant: "Cuadrante",
  label: "Etiqueta",
  date: "Fecha",
};

/** Viven en el contenedor para que no se pierdan al cambiar de pestaña. */
export type ListFilters = {
  status: string;
  labelId: string;
  quadrant: string;
  date: string;
  search: string;
  groupBy: GroupBy;
};

export const DEFAULT_FILTERS: ListFilters = {
  status: ALL,
  labelId: ALL,
  quadrant: ALL,
  date: "",
  search: "",
  groupBy: "none",
};

export const OVERDUE_FILTERS: ListFilters = { ...DEFAULT_FILTERS, status: OVERDUE };

/** Para buscar sin que importen mayúsculas ni tildes. */
function fold(text: string) {
  return text.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
}

type TaskListProps = {
  tasks: TaskDTO[];
  labels: TaskLabelWithCount[];
  filters: ListFilters;
  onFiltersChange: (filters: ListFilters) => void;
  loading?: boolean;
  onOpen: (task: TaskDTO) => void;
  onAdvanceStatus: (task: TaskDTO) => void;
  onSetStatus: (task: TaskDTO, status: TaskStatus) => void;
  onMove: (task: TaskDTO, quadrant: QuadrantKey) => void;
  onDelete: (task: TaskDTO) => void;
  onCreate: () => void;
};

export function TaskList({
  tasks,
  labels,
  filters,
  onFiltersChange,
  loading = false,
  onOpen,
  onAdvanceStatus,
  onSetStatus,
  onMove,
  onDelete,
  onCreate,
}: TaskListProps) {
  const { status, labelId, quadrant, date, search, groupBy } = filters;
  const [panelOpen, setPanelOpen] = React.useState(false);
  const [doneOpen, setDoneOpen] = React.useState(false);

  const set = (patch: Partial<ListFilters>) => onFiltersChange({ ...filters, ...patch });
  const clearFilters = () => onFiltersChange({ ...DEFAULT_FILTERS, groupBy });

  const statusOptions = [
    { value: ALL, label: "Todos" },
    { value: OVERDUE, label: "Vencidas" },
    ...TASK_STATUSES.map((value) => ({ value, label: TASK_STATUS_LABELS[value] })),
  ];

  const chips: { key: string; text: string; reset: Partial<ListFilters> }[] = [];
  if (status !== ALL) {
    const text = statusOptions.find((o) => o.value === status)?.label ?? status;
    chips.push({ key: "status", text, reset: { status: ALL } });
  }
  if (quadrant !== ALL) {
    const text = QUADRANT_META[quadrant as QuadrantKey].title;
    chips.push({ key: "quadrant", text, reset: { quadrant: ALL } });
  }
  if (labelId !== ALL) {
    const text = labels.find((l) => String(l.id) === labelId)?.name ?? "Etiqueta";
    chips.push({ key: "label", text, reset: { labelId: ALL } });
  }
  if (date) {
    chips.push({ key: "date", text: formatDateKeyShort(date), reset: { date: "" } });
  }
  const hasFilters = chips.length > 0 || search !== "";

  const filtered = React.useMemo(() => {
    const needle = fold(search.trim());
    return tasks
      .filter((task) => {
        if (status === OVERDUE) {
          if (task.status === "done" || !isOverdue(task.date)) return false;
        } else if (status !== ALL && task.status !== status) return false;
        if (quadrant !== ALL && task.quadrant !== quadrant) return false;
        if (date && task.date !== date) return false;
        if (labelId !== ALL && !task.labels.some((l) => String(l.id) === labelId)) {
          return false;
        }
        if (needle) {
          if (!fold(`${task.title} ${task.description ?? ""}`).includes(needle)) return false;
        }
        return true;
      })
      .sort(byDue);
  }, [tasks, status, quadrant, date, labelId, search]);

  // Sin filtrar por estado, las hechas van aparte y plegadas.
  const splitDone = status === ALL;
  const main = splitDone ? filtered.filter((t) => t.status !== "done") : filtered;
  const done = splitDone ? filtered.filter((t) => t.status === "done") : [];
  const showDone = doneOpen || hasFilters;

  const groups = buildGroups(main, groupBy);

  function renderTask(task: TaskDTO, group?: Group) {
    return (
      <TaskCard
        task={task}
        onOpen={onOpen}
        onAdvanceStatus={onAdvanceStatus}
        onSetStatus={onSetStatus}
        onDelete={onDelete}
        showDescription
        showQuadrant={groupBy !== "quadrant"}
        hideLabelId={
          group?.key.startsWith("label-") ? Number(group.key.slice("label-".length)) : null
        }
        moveTargets={QUADRANT_GRID_ORDER.filter((key) => key !== task.quadrant).map((key) => ({
          key,
          label: QUADRANT_META[key].title,
          onSelect: () => onMove(task, key),
        }))}
        className="bg-surface"
      />
    );
  }

  return (
    <div className="space-y-4">
      <div className="space-y-2">
        <div className="flex gap-2">
          <div className="relative min-w-0 flex-1">
            <Search
              aria-hidden
              className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-text-3"
            />
            <Input
              type="search"
              aria-label="Buscar en título y descripción"
              value={search}
              onChange={(event) => set({ search: event.target.value })}
              placeholder="Buscar tarea"
              className="pl-8"
            />
          </div>
          <Button
            variant="secondary"
            aria-expanded={panelOpen}
            aria-controls="task-filters"
            onClick={() => setPanelOpen((open) => !open)}
            className="[@media(pointer:coarse)]:h-10"
          >
            <SlidersHorizontal />
            Filtros
            {chips.length > 0 ? <span className="num">({chips.length})</span> : null}
          </Button>
        </div>

        {panelOpen ? (
          <div
            id="task-filters"
            className="grid grid-cols-2 gap-3 rounded-lg border border-border bg-surface p-3 lg:grid-cols-5"
          >
            <FilterSelect
              id="task-filter-status"
              label="Estado"
              value={status}
              onChange={(value) => set({ status: value })}
              options={statusOptions}
            />
            <FilterSelect
              id="task-filter-quadrant"
              label="Cuadrante"
              value={quadrant}
              onChange={(value) => set({ quadrant: value })}
              options={[
                { value: ALL, label: "Todos" },
                ...QUADRANTS.map((value) => ({
                  value,
                  label: QUADRANT_META[value].title,
                })),
              ]}
            />
            <FilterSelect
              id="task-filter-label"
              label="Etiqueta"
              value={labelId}
              onChange={(value) => set({ labelId: value })}
              options={[
                { value: ALL, label: "Todas" },
                ...labels.map((label) => ({ value: String(label.id), label: label.name })),
              ]}
            />
            <div className="space-y-1.5">
              <Label htmlFor="task-filter-date" className="text-[11px] text-text-3">
                Fecha
              </Label>
              <Input
                id="task-filter-date"
                type="date"
                value={date}
                onChange={(event) => set({ date: event.target.value })}
              />
            </div>
            <FilterSelect
              id="task-group-by"
              label="Agrupar por"
              value={groupBy}
              onChange={(value) => set({ groupBy: value as GroupBy })}
              options={(Object.keys(GROUP_LABELS) as GroupBy[]).map((value) => ({
                value,
                label: GROUP_LABELS[value],
              }))}
            />
          </div>
        ) : null}

        {hasFilters ? (
          <div className="flex flex-wrap items-center gap-1.5">
            <span role="status" className="num text-[11px] text-text-3">
              {filtered.length} de {tasks.length} tareas
            </span>
            {chips.map((chip) => (
              <Button
                key={chip.key}
                variant="secondary"
                size="sm"
                aria-label={`Quitar filtro ${chip.text}`}
                onClick={() => set(chip.reset)}
              >
                {chip.text}
                <X />
              </Button>
            ))}
            <Button variant="ghost" size="sm" onClick={clearFilters}>
              Limpiar filtros
            </Button>
          </div>
        ) : null}
      </div>

      {/* Resultados */}
      {loading ? (
        <div className="space-y-2">
          {[0, 1, 2, 3, 4].map((i) => (
            <Skeleton key={i} className="h-16 w-full" />
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <div className="rounded-lg border border-border bg-surface">
          <EmptyState
            icon={ListChecks}
            title={
              !hasFilters
                ? "Todavía no hay tareas"
                : search.trim()
                  ? `Nada coincide con «${search.trim()}»`
                  : "Ninguna tarea con estos filtros"
            }
            description={
              hasFilters
                ? "Quita algún filtro o busca con otras palabras."
                : "Aquí verás todas tus tareas, ordenadas por fecha."
            }
            action={
              hasFilters ? (
                <Button variant="secondary" size="sm" onClick={clearFilters}>
                  Limpiar filtros
                </Button>
              ) : (
                <Button size="sm" variant="secondary" onClick={onCreate}>
                  Crear la primera tarea
                </Button>
              )
            }
          />
        </div>
      ) : (
        <div className="space-y-5">
          {main.length === 0 && splitDone ? (
            <p className="text-sm text-text-2">No queda nada abierto.</p>
          ) : null}

          {main.length > 0 &&
            groups.map((group) => (
              <section key={group.key} className="space-y-2">
                {group.title ? (
                  <div className="flex items-center gap-2">
                    {group.accent ? (
                      <span
                        aria-hidden
                        className="h-1.5 w-1.5 shrink-0 rounded-full"
                        style={{ backgroundColor: group.accent }}
                      />
                    ) : null}
                    <h3 className="text-sm font-medium text-text-2">{group.title}</h3>
                    <span className="num text-[11px] text-text-3">{group.tasks.length}</span>
                    <span aria-hidden className="h-px flex-1 bg-border" />
                  </div>
                ) : null}

                <ul className="space-y-2">
                  {group.tasks.map((task) => (
                    <li key={`${group.key}-${task.id}`}>{renderTask(task, group)}</li>
                  ))}
                </ul>
              </section>
            ))}

          {done.length > 0 ? (
            <section className="space-y-2">
              <Button
                variant="ghost"
                size="sm"
                aria-expanded={showDone}
                disabled={hasFilters}
                onClick={() => setDoneOpen((open) => !open)}
                className="disabled:opacity-100"
              >
                <ChevronDown className={cn("transition-transform", !showDone && "-rotate-90")} />
                Hechas <span className="num">({done.length})</span>
              </Button>
              {showDone ? (
                <ul className="space-y-2">
                  {done.map((task) => (
                    <li key={task.id}>{renderTask(task)}</li>
                  ))}
                </ul>
              ) : null}
            </section>
          ) : null}
        </div>
      )}
    </div>
  );
}

// ─────────────────────────────────────────
// Agrupación
// ─────────────────────────────────────────

type Group = {
  key: string;
  title: string | null;
  accent?: string;
  tasks: TaskDTO[];
};

function buildGroups(tasks: TaskDTO[], groupBy: GroupBy): Group[] {
  if (groupBy === "none") {
    return [{ key: "all", title: null, tasks }];
  }

  if (groupBy === "quadrant") {
    return QUADRANT_GRID_ORDER.map((key) => ({
      key,
      title: QUADRANT_META[key].title,
      accent: QUADRANT_META[key].cssVar,
      tasks: tasks.filter((task) => task.quadrant === key),
    })).filter((group) => group.tasks.length > 0);
  }

  if (groupBy === "label") {
    const byLabel = new Map<string, Group>();
    for (const task of tasks) {
      if (task.labels.length === 0) {
        const group = byLabel.get("none") ?? {
          key: "none",
          title: "Sin etiqueta",
          tasks: [],
        };
        group.tasks.push(task);
        byLabel.set("none", group);
        continue;
      }
      // Una tarea con varias etiquetas aparece bajo cada una.
      for (const label of task.labels) {
        const key = `label-${label.id}`;
        const group = byLabel.get(key) ?? { key, title: label.name, tasks: [] };
        group.tasks.push(task);
        byLabel.set(key, group);
      }
    }
    return Array.from(byLabel.values()).sort(sortByTitleWithTrailingNone);
  }

  // groupBy === "date": las tareas sin fecha van al final.
  const byDate = new Map<string, Group>();
  for (const task of tasks) {
    const key = task.date ?? "zzzz-sin-fecha";
    const group = byDate.get(key) ?? {
      key,
      title: dateGroupLabel(task.date),
      tasks: [],
    };
    group.tasks.push(task);
    byDate.set(key, group);
  }
  return Array.from(byDate.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([, group]) => group);
}

function sortByTitleWithTrailingNone(a: Group, b: Group) {
  if (a.key === "none") return 1;
  if (b.key === "none") return -1;
  return (a.title ?? "").localeCompare(b.title ?? "");
}

// ─────────────────────────────────────────
// Select de filtro
// ─────────────────────────────────────────

function FilterSelect({
  id,
  label,
  value,
  onChange,
  options,
}: {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  options: { value: string; label: string }[];
}) {
  return (
    <div className="space-y-1.5">
      <Label htmlFor={id} className="text-[11px] text-text-3">
        {label}
      </Label>
      <Select value={value} onValueChange={onChange}>
        <SelectTrigger id={id}>
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {options.map((option) => (
            <SelectItem key={option.value} value={option.value}>
              {option.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
}
