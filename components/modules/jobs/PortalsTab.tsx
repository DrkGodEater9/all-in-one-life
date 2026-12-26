"use client";

import * as React from "react";
import { ExternalLink, Globe, Plus } from "lucide-react";
import { api, ApiClientError } from "@/lib/api";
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
  PORTAL_STATUSES,
  PORTAL_STATUS_LABEL,
  type PortalStatus,
} from "./constants";
import type { JobPortal } from "./types";
import { CardMenu, Field, normalizeUrl, URL_ERROR } from "./shared";
import { confirmAction } from "@/components/ui/confirm";
import { ErrorState } from "@/components/ui/error-state";

/** Sugerencias de portales comunes (LinkedIn va aparte: ya lo manejas). */
const SUGGESTIONS = [
  "Computrabajo",
  "Indeed",
  "elempleo",
  "Magneto",
  "Glassdoor",
  "Get on Board",
  "Torre",
  "Wellfound",
  "RemoteOK",
  "We Work Remotely",
  "Workana",
];

interface FormValues {
  name: string;
  url: string;
  account: string;
  status: PortalStatus;
  notes: string;
}

const EMPTY: FormValues = { name: "", url: "", account: "", status: "pendiente", notes: "" };

function errorMessage(e: unknown) {
  return e instanceof ApiClientError ? e.message : "Inténtalo de nuevo";
}

const STATUS_DOT: Record<PortalStatus, string> = {
  pendiente: "bg-text-3",
  cuenta_creada: "bg-warning",
  perfil_completo: "bg-success",
};

function PortalDialog({
  open,
  initial,
  prefill,
  onOpenChange,
  onSaved,
}: {
  open: boolean;
  /** Nombre sugerido con el que abre un portal nuevo. */
  prefill: string;
  initial: JobPortal | null;
  onOpenChange: (open: boolean) => void;
  onSaved: () => void;
}) {
  const [values, setValues] = React.useState<FormValues>(EMPTY);
  const [saving, setSaving] = React.useState(false);
  const [errors, setErrors] = React.useState<{ name?: string; url?: string }>({});

  React.useEffect(() => {
    if (!open) return;
    setErrors({});
    setValues(
      initial
        ? {
            name: initial.name,
            url: initial.url ?? "",
            account: initial.account ?? "",
            status: initial.status,
            notes: initial.notes ?? "",
          }
        : { ...EMPTY, name: prefill }
    );
  }, [open, initial, prefill]);

  const set = <K extends keyof FormValues>(key: K, value: FormValues[K]) => {
    setValues((v) => ({ ...v, [key]: value }));
    setErrors((e) => ({ ...e, [key]: undefined }));
  };

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (saving) return;
    const url = normalizeUrl(values.url);
    const found = {
      name: values.name.trim() ? undefined : "Escribe el nombre del portal",
      url: url === null ? URL_ERROR : undefined,
    };
    setErrors(found);
    const invalid = (["name", "url"] as const).find((k) => found[k]);
    if (invalid) {
      document.getElementById(`portal-${invalid}`)?.focus();
      return;
    }
    setSaving(true);
    try {
      const body = {
        name: values.name.trim(),
        url: url ?? "",
        account: values.account.trim(),
        status: values.status,
        notes: values.notes.trim(),
      };
      if (initial) await api.patch(`/jobs/portals/${initial.id}`, body);
      else await api.post("/jobs/portals", body);
      toast({ title: initial ? "Portal actualizado" : "Portal agregado" });
      onOpenChange(false);
      onSaved();
    } catch (error) {
      toast({
        variant: "destructive",
        title: "No se pudo guardar el portal",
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
          <DialogTitle>{initial ? "Editar portal" : "Nuevo portal"}</DialogTitle>
        </DialogHeader>
        <form onSubmit={submit} noValidate className="flex min-h-0 flex-1 flex-col">
          <DialogBody className="space-y-4">
            <Field id="portal-name" label="Nombre" error={errors.name}>
              <Input
                id="portal-name"
                list="portal-suggestions"
                placeholder="Ej: Computrabajo"
                value={values.name}
                maxLength={80}
                autoFocus
                onChange={(e) => set("name", e.target.value)}
              />
            </Field>
            <datalist id="portal-suggestions">
              {SUGGESTIONS.map((s) => (
                <option key={s} value={s} />
              ))}
            </datalist>
            <Field id="portal-status" label="Estado">
              <Select value={values.status} onValueChange={(v) => set("status", v as PortalStatus)}>
                <SelectTrigger id="portal-status">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {PORTAL_STATUSES.map((s) => (
                    <SelectItem key={s} value={s}>
                      {PORTAL_STATUS_LABEL[s]}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>
            <Field id="portal-url" label="Enlace a tu perfil o al portal" optional error={errors.url}>
              <Input
                id="portal-url"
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
            <Field
              id="portal-account"
              label="Correo o usuario con el que te registraste"
              optional
              hint="No guardes contraseñas aquí."
            >
              <Input
                id="portal-account"
                value={values.account}
                maxLength={200}
                autoCapitalize="none"
                onChange={(e) => set("account", e.target.value)}
              />
            </Field>
            <Field id="portal-notes" label="Notas" optional>
              <Textarea
                id="portal-notes"
                rows={3}
                maxLength={2000}
                placeholder="Qué falta del perfil, alertas configuradas…"
                value={values.notes}
                onChange={(e) => set("notes", e.target.value)}
              />
            </Field>
          </DialogBody>
          <DialogFooter>
            <DialogClose asChild>
              <Button type="button" variant="ghost">
                Cancelar
              </Button>
            </DialogClose>
            <Button type="submit" disabled={saving}>
              {saving ? "Guardando…" : initial ? "Guardar cambios" : "Agregar portal"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function PortalsTab({ onChanged }: { onChanged?: () => void }) {
  const [portals, setPortals] = React.useState<JobPortal[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [failed, setFailed] = React.useState(false);
  const [dialogOpen, setDialogOpen] = React.useState(false);
  const [editing, setEditing] = React.useState<JobPortal | null>(null);

  const load = React.useCallback(() => {
    setFailed(false);
    api
      .get<JobPortal[]>("/jobs/portals")
      .then(setPortals)
      .catch((error: unknown) => {
        setFailed(true);
        toast({
          variant: "destructive",
          title: "No se pudieron cargar los portales",
          description: errorMessage(error),
        });
      })
      .finally(() => setLoading(false));
  }, []);

  React.useEffect(load, [load]);

  const [prefill, setPrefill] = React.useState("");

  function openNew(name = "") {
    setPrefill(name);
    setEditing(null);
    setDialogOpen(true);
  }

  async function changeStatus(portal: JobPortal, status: PortalStatus) {
    const snapshot = portals;
    setPortals((prev) => prev.map((p) => (p.id === portal.id ? { ...p, status } : p)));
    try {
      await api.patch(`/jobs/portals/${portal.id}`, { status });
    } catch (error) {
      setPortals(snapshot);
      toast({ variant: "destructive", title: "No se pudo cambiar el estado", description: errorMessage(error) });
    }
  }

  async function remove(portal: JobPortal) {
    if (!(await confirmAction({ title: `¿Eliminar el portal «${portal.name}»?`, confirmLabel: "Eliminar portal" }))) return;
    try {
      await api.delete(`/jobs/portals/${portal.id}`);
      toast({ title: "Portal eliminado" });
      load();
      onChanged?.();
    } catch (error) {
      toast({ variant: "destructive", title: "No se pudo eliminar", description: errorMessage(error) });
    }
  }

  function openEdit(portal: JobPortal) {
    setEditing(portal);
    setDialogOpen(true);
  }

  const summary = PORTAL_STATUSES.map((status) => {
    const n = portals.filter((p) => p.status === status).length;
    return n ? `${PORTAL_STATUS_LABEL[status].toLowerCase()}: ${n}` : null;
  })
    .filter(Boolean)
    .join(" · ");

  return (
    <div className="space-y-4">
      {portals.length > 0 ? (
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-xs text-text-2">
            {portals.length} {portals.length === 1 ? "portal" : "portales"} · {summary}
          </p>
          <Button className="h-11 sm:h-9" onClick={() => openNew()}>
            <Plus className="h-4 w-4" />
            Nuevo portal
          </Button>
        </div>
      ) : null}

      {loading ? (
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          <Skeleton className="h-32 w-full" />
          <Skeleton className="h-32 w-full" />
        </div>
      ) : failed && portals.length === 0 ? (
        <ErrorState title="No se pudieron cargar los portales" onRetry={load} />
      ) : portals.length === 0 ? (
        <EmptyState
          icon={Globe}
          title="Aún no hay portales"
          description="Anota dónde tienes cuenta para buscar trabajo y qué tan completo está tu perfil."
          action={
            <div className="flex flex-col items-center gap-3">
              <Button onClick={() => openNew()}>
                <Plus className="h-4 w-4" />
                Nuevo portal
              </Button>
              <p className="text-xs text-text-3">O empieza con uno conocido:</p>
              <div className="flex max-w-sm flex-wrap justify-center gap-2">
                {SUGGESTIONS.slice(0, 4).map((name) => (
                  <Button key={name} variant="outline" size="sm" onClick={() => openNew(name)}>
                    {name}
                  </Button>
                ))}
              </div>
            </div>
          }
        />
      ) : (
        <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {portals.map((p) => (
            <li key={p.id} className="flex min-w-0 flex-col gap-3 rounded-lg border border-border bg-surface p-4">
              <div className="flex items-start justify-between gap-2">
                <button type="button" onClick={() => openEdit(p)} className="min-w-0 flex-1 text-left">
                  <h3 className="line-clamp-2 break-words text-base text-text">{p.name}</h3>
                  {p.account ? <span className="block truncate text-xs text-text-3">{p.account}</span> : null}
                </button>
                <CardMenu name={p.name} onEdit={() => openEdit(p)} onDelete={() => void remove(p)} />
              </div>

              {p.notes ? (
                <p className="line-clamp-3 whitespace-pre-wrap break-words text-sm text-text-2">{p.notes}</p>
              ) : null}

              <div className="mt-auto flex flex-wrap items-center justify-between gap-2">
                <Select value={p.status} onValueChange={(v) => void changeStatus(p, v as PortalStatus)}>
                  <SelectTrigger className="h-8 w-auto gap-2 text-xs" aria-label={`Estado de ${p.name}`}>
                    <span aria-hidden className={`h-2 w-2 shrink-0 rounded-full ${STATUS_DOT[p.status]}`} />
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {PORTAL_STATUSES.map((s) => (
                      <SelectItem key={s} value={s}>
                        {PORTAL_STATUS_LABEL[s]}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                {p.url ? (
                  <Button asChild variant="outline" size="sm">
                    <a href={p.url} target="_blank" rel="noopener noreferrer" aria-label={`Abrir portal ${p.name}`}>
                      <ExternalLink />
                      Abrir portal
                    </a>
                  </Button>
                ) : null}
              </div>
            </li>
          ))}
        </ul>
      )}

      <PortalDialog
        open={dialogOpen}
        initial={editing}
        prefill={prefill}
        onOpenChange={setDialogOpen}
        onSaved={() => {
          load();
          onChanged?.();
        }}
      />
    </div>
  );
}
