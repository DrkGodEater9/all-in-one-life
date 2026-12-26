"use client";

import * as React from "react";
import { Briefcase, ChevronDown, Plus, Search } from "lucide-react";
import { api, ApiClientError } from "@/lib/api";
import { toDateKey } from "@/lib/utils";
import {
  Button,
  Dialog,
  DialogClose,
  DialogBody,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  EmptyState,
  Input,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Skeleton,
  Textarea,
  toast,
} from "@/components/ui";
import {
  APPLICATION_STATUSES,
  APPLICATION_STATUS_LABEL,
  KANBAN_COLUMN_LABEL,
  statusColumn,
  type ApplicationStatus,
  type KanbanColumn,
} from "./constants";
import { Field, normalizeUrl, URL_ERROR } from "./shared";
import { ApplicationsKanban } from "./ApplicationsKanban";
import type { JobApplication, JobPortal } from "./types";
import { confirmAction } from "@/components/ui/confirm";
import { ErrorState } from "@/components/ui/error-state";

interface FormValues {
  company: string;
  position: string;
  url: string;
  source: string;
  status: ApplicationStatus;
  appliedAt: string;
  salary: string;
  notes: string;
}

function emptyForm(): FormValues {
  return {
    company: "",
    position: "",
    url: "",
    source: "",
    status: "postulado",
    appliedAt: toDateKey(),
    salary: "",
    notes: "",
  };
}

function errorMessage(e: unknown) {
  return e instanceof ApiClientError ? e.message : "Inténtalo de nuevo";
}

/** Para buscar sin importar mayúsculas ni tildes. */
function fold(text: string) {
  return text.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
}

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

function ApplicationDialog({
  open,
  initial,
  sources,
  onOpenChange,
  onSaved,
}: {
  open: boolean;
  initial: JobApplication | null;
  sources: string[];
  onOpenChange: (open: boolean) => void;
  onSaved: (status: ApplicationStatus) => void;
}) {
  const [values, setValues] = React.useState<FormValues>(emptyForm());
  const [saving, setSaving] = React.useState(false);
  const [errors, setErrors] = React.useState<{ company?: string; position?: string; url?: string }>({});
  const [more, setMore] = React.useState(false);

  React.useEffect(() => {
    if (!open) return;
    setErrors({});
    setMore(Boolean(initial?.salary || initial?.notes));
    setValues(
      initial
        ? {
            company: initial.company,
            position: initial.position,
            url: initial.url ?? "",
            source: initial.source ?? "",
            status: initial.status,
            appliedAt: initial.appliedAt,
            salary: initial.salary ?? "",
            notes: initial.notes ?? "",
          }
        : emptyForm()
    );
  }, [open, initial]);

  const set = <K extends keyof FormValues>(key: K, value: FormValues[K]) => {
    setValues((v) => ({ ...v, [key]: value }));
    setErrors((e) => ({ ...e, [key]: undefined }));
  };

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (saving) return;
    const url = normalizeUrl(values.url);
    const found = {
      company: values.company.trim() ? undefined : "Escribe el nombre de la empresa",
      position: values.position.trim() ? undefined : "Escribe el cargo al que aplicaste",
      url: url === null ? URL_ERROR : undefined,
    };
    setErrors(found);
    const invalid = (["company", "position", "url"] as const).find((k) => found[k]);
    if (invalid) {
      document.getElementById(`app-${invalid}`)?.focus();
      return;
    }
    setSaving(true);
    try {
      const body = {
        company: values.company.trim(),
        position: values.position.trim(),
        url: url ?? "",
        source: values.source.trim(),
        status: values.status,
        appliedAt: values.appliedAt || toDateKey(),
        salary: values.salary.trim(),
        notes: values.notes.trim(),
      };
      if (initial) await api.patch(`/jobs/applications/${initial.id}`, body);
      else await api.post("/jobs/applications", body);
      toast({ title: initial ? "Postulación actualizada" : "Postulación agregada" });
      onOpenChange(false);
      onSaved(values.status);
    } catch (error) {
      toast({
        variant: "destructive",
        title: "No se pudo guardar la postulación",
        description: errorMessage(error),
      });
    } finally {
      setSaving(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{initial ? "Editar postulación" : "Nueva postulación"}</DialogTitle>
        </DialogHeader>
        <form onSubmit={submit} noValidate className="flex min-h-0 flex-1 flex-col">
          <DialogBody className="space-y-4">
            <Field id="app-company" label="Empresa" error={errors.company}>
              <Input
                id="app-company"
                value={values.company}
                maxLength={200}
                autoFocus
                autoComplete="off"
                onChange={(e) => set("company", e.target.value)}
              />
            </Field>
            <Field id="app-position" label="Cargo" error={errors.position}>
              <Input
                id="app-position"
                value={values.position}
                maxLength={200}
                onChange={(e) => set("position", e.target.value)}
              />
            </Field>

            <Field id="app-source" label="Dónde te postulaste" optional>
              <Input
                id="app-source"
                list="app-sources"
                placeholder="LinkedIn, Computrabajo, referido…"
                value={values.source}
                maxLength={80}
                onChange={(e) => set("source", e.target.value)}
              />
            </Field>
            <datalist id="app-sources">
              {sources.map((s) => (
                <option key={s} value={s} />
              ))}
            </datalist>
            <Field id="app-url" label="Enlace a la oferta" optional error={errors.url}>
              <Input
                id="app-url"
                type="url"
                inputMode="url"
                placeholder="https://…"
                value={values.url}
                onChange={(e) => set("url", e.target.value)}
                onBlur={() => {
                  if (normalizeUrl(values.url) === null) setErrors((x) => ({ ...x, url: URL_ERROR }));
                }}
              />
            </Field>

            <div className="grid gap-4 sm:grid-cols-2">
              <Field id="app-date" label="Fecha de postulación">
                <Input
                  id="app-date"
                  type="date"
                  value={values.appliedAt}
                  onChange={(e) => set("appliedAt", e.target.value)}
                />
              </Field>
              <Field id="app-status" label="Estado">
                <Select
                  value={values.status}
                  onValueChange={(v) => set("status", v as ApplicationStatus)}
                >
                  <SelectTrigger id="app-status">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {APPLICATION_STATUSES.map((s) => (
                      <SelectItem key={s} value={s}>
                        {APPLICATION_STATUS_LABEL[s]}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </Field>
            </div>

            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="-ml-3"
              aria-expanded={more}
              onClick={() => setMore((m) => !m)}
            >
              <ChevronDown className={more ? "rotate-180" : undefined} />
              Salario y notas (opcional)
            </Button>
            {more ? (
              <>
                <Field id="app-salary" label="Salario" optional>
                  <Input
                    id="app-salary"
                    placeholder="Ej: 5M COP"
                    value={values.salary}
                    maxLength={80}
                    onChange={(e) => set("salary", e.target.value)}
                  />
                </Field>
                <Field id="app-notes" label="Notas" optional>
                  <Textarea
                    id="app-notes"
                    rows={4}
                    maxLength={5000}
                    placeholder="Contacto, fecha de la entrevista, qué pidieron…"
                    value={values.notes}
                    onChange={(e) => set("notes", e.target.value)}
                  />
                </Field>
              </>
            ) : null}
          </DialogBody>
          <DialogFooter>
            <DialogClose asChild>
              <Button type="button" variant="ghost">
                Cancelar
              </Button>
            </DialogClose>
            <Button type="submit" disabled={saving}>
              {saving ? "Guardando…" : initial ? "Guardar cambios" : "Agregar postulación"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function ApplicationsTab({ reloadKey }: { reloadKey: number }) {
  const [items, setItems] = React.useState<JobApplication[]>([]);
  const [portals, setPortals] = React.useState<JobPortal[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [failed, setFailed] = React.useState(false);
  const [dialogOpen, setDialogOpen] = React.useState(false);
  const [editing, setEditing] = React.useState<JobApplication | null>(null);
  const [query, setQuery] = React.useState("");
  const [column, setColumn] = React.useState<KanbanColumn>("en_curso");

  const load = React.useCallback(() => {
    setFailed(false);
    Promise.all([
      api.get<JobApplication[]>("/jobs/applications"),
      api.get<JobPortal[]>("/jobs/portals"),
    ])
      .then(([apps, ports]) => {
        setItems(apps);
        setPortals(ports);
      })
      .catch((error: unknown) => {
        setFailed(true);
        toast({
          variant: "destructive",
          title: "No se pudieron cargar las postulaciones",
          description: errorMessage(error),
        });
      })
      .finally(() => setLoading(false));
  }, []);

  React.useEffect(load, [load, reloadKey]);

  const sources = React.useMemo(() => {
    const set = new Set<string>(["LinkedIn", "Referido"]);
    for (const p of portals) set.add(p.name);
    for (const a of items) if (a.source) set.add(a.source);
    return Array.from(set).sort((a, b) => a.localeCompare(b, "es"));
  }, [portals, items]);

  const counts = React.useMemo(() => {
    const c = Object.fromEntries(APPLICATION_STATUSES.map((s) => [s, 0])) as Record<
      ApplicationStatus,
      number
    >;
    for (const a of items) c[a.status] += 1;
    return c;
  }, [items]);

  const inProcess = counts.postulado + counts.en_revision + counts.entrevista + counts.prueba;
  const interviews = counts.entrevista + counts.prueba;

  const needle = fold(query.trim());
  const matching = (text: string) =>
    text ? items.filter((a) => fold(`${a.company} ${a.position} ${a.source ?? ""}`).includes(text)) : items;
  const visible = matching(needle);
  const shortQuery = query.trim().length > 30 ? `${query.trim().slice(0, 30)}…` : query.trim();

  /** En celular solo se ve una columna: al buscar se salta a una que tenga resultados. */
  function search(value: string) {
    setQuery(value);
    const found = matching(fold(value.trim()));
    if (found.length && !found.some((a) => statusColumn(a.status) === column)) {
      setColumn(statusColumn(found[0].status));
    }
  }

  function openNew() {
    setEditing(null);
    setDialogOpen(true);
  }

  async function changeStatus(app: JobApplication, status: ApplicationStatus) {
    const snapshot = items;
    setItems((prev) => prev.map((a) => (a.id === app.id ? { ...a, status } : a)));
    try {
      await api.patch(`/jobs/applications/${app.id}`, { status });
      // La tarjeta cambia de columna (y en celular sale de la vista): se avisa a dónde fue.
      const target = statusColumn(status);
      if (target !== statusColumn(app.status)) {
        toast({ title: `${app.company} pasó a «${KANBAN_COLUMN_LABEL[target]}»` });
      }
    } catch (error) {
      setItems(snapshot);
      toast({ variant: "destructive", title: "No se pudo cambiar el estado", description: errorMessage(error) });
    }
  }

  async function remove(app: JobApplication) {
    if (!(await confirmAction({ title: `¿Eliminar la postulación a ${app.company}?`, description: app.position, confirmLabel: "Eliminar postulación" }))) return;
    try {
      await api.delete(`/jobs/applications/${app.id}`);
      toast({ title: "Postulación eliminada" });
      load();
    } catch (error) {
      toast({ variant: "destructive", title: "No se pudo eliminar", description: errorMessage(error) });
    }
  }

  return (
    <div className="space-y-4">
      {items.length > 0 ? (
        <div className="space-y-3">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <div className="relative sm:w-72">
              <Search aria-hidden className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-text-3" />
              <Input
                type="search"
                aria-label="Buscar postulaciones"
                placeholder="Buscar empresa, cargo o portal"
                className="pl-9"
                value={query}
                onChange={(e) => search(e.target.value)}
              />
            </div>
            <Button className="h-11 sm:h-9" onClick={openNew}>
              <Plus className="h-4 w-4" />
              Nueva postulación
            </Button>
          </div>
          <p className="text-xs text-text-2" role="status">
            {needle
              ? `${plural(visible.length, "resultado", "resultados")} de ${items.length}`
              : [
                  plural(items.length, "postulación", "postulaciones"),
                  `${inProcess} en curso`,
                  `${interviews} en entrevista o prueba`,
                  plural(counts.oferta, "oferta", "ofertas"),
                ].join(" · ")}
          </p>
        </div>
      ) : null}

      {loading ? (
        <div className="grid gap-4 lg:grid-cols-3">
          <Skeleton className="h-40 w-full lg:h-56" />
          <Skeleton className="h-40 w-full lg:h-56" />
          <Skeleton className="hidden h-56 w-full lg:block" />
        </div>
      ) : failed && items.length === 0 ? (
        <ErrorState title="No se pudieron cargar las postulaciones" onRetry={load} />
      ) : items.length === 0 ? (
        <EmptyState
          icon={Briefcase}
          title="Aún no hay postulaciones"
          description="Agrega cada trabajo al que apliques y cambia su estado según avance."
          action={
            <Button onClick={openNew}>
              <Plus className="h-4 w-4" />
              Nueva postulación
            </Button>
          }
        />
      ) : visible.length === 0 ? (
        <EmptyState
          icon={Search}
          title={`Nada coincide con «${shortQuery}»`}
          description="Prueba con el nombre de la empresa, el cargo o el portal."
          action={
            <Button variant="outline" size="sm" onClick={() => setQuery("")}>
              Borrar búsqueda
            </Button>
          }
        />
      ) : (
        <ApplicationsKanban
          apps={visible}
          column={column}
          onColumnChange={setColumn}
          searching={needle !== ""}
          onSetStatus={changeStatus}
          onEdit={(app) => {
            setEditing(app);
            setDialogOpen(true);
          }}
          onDelete={(app) => void remove(app)}
        />
      )}

      <ApplicationDialog
        open={dialogOpen}
        initial={editing}
        sources={sources}
        onOpenChange={setDialogOpen}
        onSaved={(status) => {
          setColumn(statusColumn(status));
          load();
        }}
      />
    </div>
  );
}
