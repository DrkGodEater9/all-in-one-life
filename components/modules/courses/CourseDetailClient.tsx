"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  ChevronDown,
  ChevronRight,
  Copy,
  Eye,
  EyeOff,
  ExternalLink,
  FolderPlus,
  GraduationCap,
  KeyRound,
  Link2,
  NotebookPen,
  Pencil,
  Plus,
  Trash2,
} from "lucide-react";
import { api, ApiClientError } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { EmptyState } from "@/components/ui/empty-state";
import { Input } from "@/components/ui/input";
import { Progress } from "@/components/ui/progress";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "@/components/ui/use-toast";
import { cn } from "@/lib/utils";
import { CourseFormDialog } from "./CourseFormDialog";
import {
  errorDescription,
  type CourseDetail,
  type CourseFormValues,
  type CourseNode,
} from "./types";
import { confirmAction } from "@/components/ui/confirm";

interface TreeNode extends CourseNode {
  children: TreeNode[];
}

function buildTree(nodes: CourseNode[]): TreeNode[] {
  const byId = new Map<number, TreeNode>();
  for (const n of nodes) byId.set(n.id, { ...n, children: [] });
  const roots: TreeNode[] = [];
  for (const n of byId.values()) {
    const parent = n.parentId !== null ? byId.get(n.parentId) : undefined;
    (parent ? parent.children : roots).push(n);
  }
  return roots;
}

/** Hojas completadas / hojas totales dentro de un nodo (o él mismo si es hoja). */
function nodeProgress(node: TreeNode): { done: number; total: number } {
  if (node.children.length === 0) return { done: node.done ? 1 : 0, total: 1 };
  return node.children.reduce(
    (acc, c) => {
      const p = nodeProgress(c);
      return { done: acc.done + p.done, total: acc.total + p.total };
    },
    { done: 0, total: 0 }
  );
}

function CredentialsCard({ course }: { course: CourseDetail }) {
  const [show, setShow] = useState(false);
  const has = course.platformUrl || course.credUser || course.credPassword || course.credNotes;
  if (!has) return null;

  async function copy(text: string, label: string) {
    try {
      await navigator.clipboard.writeText(text);
      toast({ title: `${label} copiado` });
    } catch {
      toast({ variant: "destructive", title: "No se pudo copiar" });
    }
  }

  return (
    <section className="space-y-2 rounded-lg border border-border bg-surface p-4">
      <h2 className="flex items-center gap-2 text-sm font-medium text-text">
        <KeyRound className="h-4 w-4 text-text-2" /> Credenciales
      </h2>
      <dl className="space-y-1.5 text-sm">
        {course.platformUrl ? (
          <div className="flex items-center gap-2">
            <dt className="w-24 shrink-0 text-text-2">Plataforma</dt>
            <dd className="min-w-0 truncate">
              <a
                href={course.platformUrl}
                target="_blank"
                rel="noreferrer noopener"
                className="inline-flex items-center gap-1 text-accent hover:underline"
              >
                {course.platformUrl} <ExternalLink className="h-3 w-3" />
              </a>
            </dd>
          </div>
        ) : null}
        {course.credUser ? (
          <div className="flex items-center gap-2">
            <dt className="w-24 shrink-0 text-text-2">Usuario</dt>
            <dd className="min-w-0 flex-1 truncate text-text">{course.credUser}</dd>
            <Button
              variant="ghost"
              size="icon-sm"
              aria-label="Copiar usuario"
              onClick={() => void copy(course.credUser as string, "Usuario")}
            >
              <Copy className="h-3.5 w-3.5" />
            </Button>
          </div>
        ) : null}
        {course.credPassword ? (
          <div className="flex items-center gap-2">
            <dt className="w-24 shrink-0 text-text-2">Contraseña</dt>
            <dd className="min-w-0 flex-1 truncate font-mono text-text">
              {show ? course.credPassword : "••••••••"}
            </dd>
            <Button
              variant="ghost"
              size="icon-sm"
              aria-label={show ? "Ocultar contraseña" : "Ver contraseña"}
              onClick={() => setShow((s) => !s)}
            >
              {show ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
            </Button>
            <Button
              variant="ghost"
              size="icon-sm"
              aria-label="Copiar contraseña"
              onClick={() => void copy(course.credPassword as string, "Contraseña")}
            >
              <Copy className="h-3.5 w-3.5" />
            </Button>
          </div>
        ) : null}
        {course.credNotes ? (
          <div className="flex gap-2">
            <dt className="w-24 shrink-0 text-text-2">Notas</dt>
            <dd className="min-w-0 flex-1 whitespace-pre-wrap break-words text-text-2">
              {course.credNotes}
            </dd>
          </div>
        ) : null}
      </dl>
    </section>
  );
}

function AddForm({
  placeholder,
  onAdd,
  onCancel,
}: {
  placeholder: string;
  onAdd: (title: string) => Promise<void>;
  onCancel?: () => void;
}) {
  const [title, setTitle] = useState("");
  const [saving, setSaving] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const t = title.trim();
    if (!t) return;
    setSaving(true);
    try {
      await onAdd(t);
      setTitle("");
    } catch {
      // Toast ya mostrado.
    } finally {
      setSaving(false);
    }
  }

  return (
    <form onSubmit={submit} className="flex gap-2">
      <Input
        value={title}
        maxLength={300}
        onChange={(e) => setTitle(e.target.value)}
        placeholder={placeholder}
        aria-label={placeholder}
        autoFocus={Boolean(onCancel)}
        onKeyDown={(e) => {
          if (e.key === "Escape") onCancel?.();
        }}
      />
      <Button type="submit" size="sm" className="h-9" disabled={saving || !title.trim()}>
        Agregar
      </Button>
      {onCancel ? (
        <Button type="button" size="sm" variant="secondary" className="h-9" onClick={onCancel}>
          Cerrar
        </Button>
      ) : null}
    </form>
  );
}

interface NodeActions {
  toggle: (node: TreeNode, done: boolean) => Promise<void>;
  add: (parentId: number | null, title: string) => Promise<void>;
  rename: (node: TreeNode, title: string) => Promise<void>;
  saveLearned: (node: TreeNode, learned: string) => Promise<void>;
  saveUrl: (node: TreeNode, url: string) => Promise<void>;
  remove: (node: TreeNode) => Promise<void>;
}

function NodeRow({ node, depth, actions }: { node: TreeNode; depth: number; actions: NodeActions }) {
  const [open, setOpen] = useState(true);
  const [adding, setAdding] = useState(false);
  const [editingTitle, setEditingTitle] = useState(false);
  const [titleDraft, setTitleDraft] = useState(node.title);
  const [showLearned, setShowLearned] = useState(Boolean(node.learned));
  const [learnedDraft, setLearnedDraft] = useState(node.learned ?? "");
  const [editingUrl, setEditingUrl] = useState(false);
  const [urlDraft, setUrlDraft] = useState(node.url ?? "");

  const isGroup = node.children.length > 0;
  const progress = nodeProgress(node);

  useEffect(() => setLearnedDraft(node.learned ?? ""), [node.learned]);

  async function commitTitle() {
    const t = titleDraft.trim();
    setEditingTitle(false);
    if (t && t !== node.title) await actions.rename(node, t);
    else setTitleDraft(node.title);
  }

  return (
    <li className="min-w-0">
      <div className="group flex flex-wrap items-center gap-1.5 rounded-md py-1 pr-1 hover:bg-surface-2/50">
        {isGroup ? (
          <button
            type="button"
            onClick={() => setOpen((o) => !o)}
            aria-label={open ? "Contraer" : "Expandir"}
            className="tap-target flex h-6 w-6 shrink-0 items-center justify-center rounded text-text-2 hover:text-text"
          >
            {open ? <ChevronDown className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />}
          </button>
        ) : (
          <span className="h-6 w-6 shrink-0" />
        )}
        <Checkbox
          checked={node.done}
          onCheckedChange={(v) => void actions.toggle(node, v === true)}
          aria-label={`Marcar ${node.title}`}
        />
        {editingTitle ? (
          <Input
            value={titleDraft}
            maxLength={300}
            autoFocus
            className="h-8 min-w-0 flex-1"
            onChange={(e) => setTitleDraft(e.target.value)}
            onBlur={() => void commitTitle()}
            onKeyDown={(e) => {
              if (e.key === "Enter") void commitTitle();
              if (e.key === "Escape") {
                setTitleDraft(node.title);
                setEditingTitle(false);
              }
            }}
          />
        ) : (
          <span
            className={cn(
              "min-w-0 flex-1 break-words text-sm",
              isGroup ? "font-medium text-text" : "text-text",
              node.done && "text-text-3 line-through"
            )}
          >
            {node.url ? (
              <a
                href={node.url}
                target="_blank"
                rel="noreferrer noopener"
                className="inline-flex items-center gap-1 hover:text-accent hover:underline"
              >
                {node.title} <ExternalLink className="h-3 w-3 shrink-0 opacity-60" />
              </a>
            ) : (
              node.title
            )}
          </span>
        )}
        {isGroup ? (
          <span className="shrink-0 text-[11px] text-text-3">
            {progress.done}/{progress.total}
          </span>
        ) : null}
        <div className="flex shrink-0 items-center">
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label={`Enlace de ${node.title}`}
            onClick={() => setEditingUrl((v) => !v)}
            className={node.url ? "text-accent" : undefined}
          >
            <Link2 className="h-3.5 w-3.5" />
          </Button>
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label={`Qué aprendí en ${node.title}`}
            onClick={() => setShowLearned((s) => !s)}
            className={node.learned ? "text-accent" : undefined}
          >
            <NotebookPen className="h-3.5 w-3.5" />
          </Button>
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label={`Agregar dentro de ${node.title}`}
            onClick={() => {
              setOpen(true);
              setAdding(true);
            }}
          >
            <FolderPlus className="h-3.5 w-3.5" />
          </Button>
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label={`Renombrar ${node.title}`}
            onClick={() => {
              setTitleDraft(node.title);
              setEditingTitle(true);
            }}
          >
            <Pencil className="h-3.5 w-3.5" />
          </Button>
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label={`Borrar ${node.title}`}
            onClick={() => void actions.remove(node)}
          >
            <Trash2 className="h-3.5 w-3.5" />
          </Button>
        </div>
      </div>

      {editingUrl ? (
        <form
          className="ml-[3.25rem] mt-1 flex gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            void actions.saveUrl(node, urlDraft).then(() => setEditingUrl(false));
          }}
        >
          <Input
            value={urlDraft}
            autoFocus
            placeholder="https://… (vacío para quitar el enlace)"
            aria-label={`Enlace de ${node.title}`}
            onChange={(e) => setUrlDraft(e.target.value)}
          />
          <Button type="submit" size="sm" className="h-9">
            Guardar
          </Button>
        </form>
      ) : null}

      {showLearned ? (
        <div className="ml-[3.25rem] mt-1 space-y-1.5">
          <Textarea
            value={learnedDraft}
            rows={3}
            maxLength={10000}
            placeholder="¿Qué aprendiste aquí?"
            aria-label={`Qué aprendí en ${node.title}`}
            onChange={(e) => setLearnedDraft(e.target.value)}
            onBlur={() => {
              if (learnedDraft.trim() !== (node.learned ?? "")) {
                void actions.saveLearned(node, learnedDraft);
              }
            }}
          />
        </div>
      ) : null}

      {open && (isGroup || adding) ? (
        <ul className="ml-3 mt-0.5 space-y-0.5 border-l border-border pl-3">
          {node.children.map((c) => (
            <NodeRow key={c.id} node={c} depth={depth + 1} actions={actions} />
          ))}
          {adding ? (
            <li className="py-1">
              <AddForm
                placeholder="Nuevo ítem o subgrupo"
                onAdd={(t) => actions.add(node.id, t)}
                onCancel={() => setAdding(false)}
              />
            </li>
          ) : null}
        </ul>
      ) : null}
    </li>
  );
}

export function CourseDetailClient({
  courseId,
  embedded = false,
  onChanged,
  onClose,
}: {
  courseId: number;
  /** Dentro de un modal: sin enlace "volver" y sin título repetido. */
  embedded?: boolean;
  /** Se llama tras cualquier cambio para que la lista refresque el avance. */
  onChanged?: () => void;
  onClose?: () => void;
}) {
  const router = useRouter();
  const [course, setCourse] = useState<CourseDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [editing, setEditing] = useState(false);

  const reload = useCallback(async () => {
    setCourse(await api.get<CourseDetail>(`/courses/${courseId}`));
    onChanged?.();
  }, [courseId, onChanged]);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setLoadError(null);
    api
      .get<CourseDetail>(`/courses/${courseId}`)
      .then((data) => {
        if (!cancelled) setCourse(data);
      })
      .catch((e: unknown) => {
        if (!cancelled)
          setLoadError(e instanceof ApiClientError ? e.message : "No se pudo cargar el curso");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [courseId, attempt]);

  const tree = useMemo(() => buildTree(course?.nodes ?? []), [course?.nodes]);

  /** Ejecuta una mutación y recarga (los cambios de estado se propagan por el árbol). */
  const mutate = useCallback(
    async (fn: () => Promise<unknown>, errorTitle: string) => {
      try {
        await fn();
        await reload();
      } catch (e) {
        toast({ variant: "destructive", title: errorTitle, description: errorDescription(e) });
        throw e;
      }
    },
    [reload]
  );

  const actions: NodeActions = useMemo(
    () => ({
      toggle: (node, done) =>
        mutate(() => api.patch(`/courses/${courseId}/nodes/${node.id}`, { done }), "No se pudo actualizar").catch(() => undefined),
      add: (parentId, title) =>
        mutate(() => api.post(`/courses/${courseId}/nodes`, { parentId, title }), "No se pudo agregar"),
      rename: (node, title) =>
        mutate(() => api.patch(`/courses/${courseId}/nodes/${node.id}`, { title }), "No se pudo renombrar").catch(() => undefined),
      saveLearned: (node, learned) =>
        mutate(() => api.patch(`/courses/${courseId}/nodes/${node.id}`, { learned }), "No se pudo guardar").catch(() => undefined),
      saveUrl: (node, url) =>
        mutate(() => api.patch(`/courses/${courseId}/nodes/${node.id}`, { url }), "No se pudo guardar el enlace").catch(() => undefined),
      remove: async (node) => {
        if (!(await confirmAction({ title: `¿Borrar «${node.title}»?`, description: "Se borra también todo lo que contiene.", confirmLabel: "Borrar" }))) return;
        await mutate(() => api.delete(`/courses/${courseId}/nodes/${node.id}`), "No se pudo borrar").catch(() => undefined);
      },
    }),
    [courseId, mutate]
  );

  async function handleEdit(values: CourseFormValues) {
    try {
      await api.patch(`/courses/${courseId}`, values);
      await reload();
      toast({ title: "Curso actualizado" });
    } catch (e) {
      toast({ variant: "destructive", title: "No se pudo guardar", description: errorDescription(e) });
      throw e;
    }
  }

  async function handleDelete() {
    if (!course) return;
    if (!(await confirmAction({ title: `¿Borrar el curso «${course.name}»?`, description: "Se borra con todo su contenido.", confirmLabel: "Borrar curso" }))) return;
    try {
      await api.delete(`/courses/${courseId}`);
      toast({ title: "Curso borrado" });
      onChanged?.();
      if (embedded) onClose?.();
      else router.push("/courses");
    } catch (e) {
      toast({ variant: "destructive", title: "No se pudo borrar", description: errorDescription(e) });
    }
  }

  if (loading) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-40 rounded-lg" />
        <Skeleton className="h-64 rounded-lg" />
      </div>
    );
  }
  if (loadError || !course) {
    return (
      <EmptyState
        icon={GraduationCap}
        title="No se pudo cargar el curso"
        description={loadError ?? undefined}
        action={
          <div className="flex flex-wrap justify-center gap-2">
            {loadError ? (
              <Button size="sm" onClick={() => setAttempt((n) => n + 1)}>
                Reintentar
              </Button>
            ) : null}
            <Button variant="secondary" size="sm" asChild>
              <Link href="/courses">Volver a cursos</Link>
            </Button>
          </div>
        }
      />
    );
  }

  return (
    <div className="space-y-5">
      {embedded ? null : (
        <Link href="/courses" className="inline-flex items-center gap-1.5 text-sm text-text-2 hover:text-text">
          <ArrowLeft className="h-4 w-4" /> Cursos
        </Link>
      )}

      <section className="overflow-hidden rounded-lg border border-border bg-surface">
        {course.imageUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={course.imageUrl} alt="" className="h-40 w-full object-cover sm:h-56" />
        ) : null}
        <div className="space-y-3 p-4">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              {embedded ? null : (
                <h1 className="break-words text-2xl leading-tight text-text">{course.name}</h1>
              )}
              {course.description ? (
                <p className="mt-1 whitespace-pre-wrap break-words text-sm text-text-2">
                  {course.description}
                </p>
              ) : null}
            </div>
            <div className="flex shrink-0 items-center">
              <Button variant="ghost" size="icon-sm" aria-label="Editar curso" onClick={() => setEditing(true)}>
                <Pencil className="h-3.5 w-3.5" />
              </Button>
              <Button variant="ghost" size="icon-sm" aria-label="Borrar curso" onClick={() => void handleDelete()}>
                <Trash2 className="h-3.5 w-3.5" />
              </Button>
            </div>
          </div>
          <div className="space-y-1.5">
            <Progress value={course.progress.percent} />
            <p className="text-xs text-text-2">
              {course.progress.percent}% · {course.progress.done} de {course.progress.total} completados
            </p>
          </div>
        </div>
      </section>

      <CredentialsCard course={course} />

      <section className="space-y-3 rounded-lg border border-border bg-surface p-4">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-sm font-medium text-text">Contenido</h2>
        </div>
        <AddForm placeholder="Nuevo grupo o ítem (ej. Curso 1)" onAdd={(t) => actions.add(null, t)} />
        {tree.length === 0 ? (
          <p className="py-6 text-center text-sm text-text-2">
            <Plus className="mr-1 inline h-3.5 w-3.5" />
            Agrega el primer grupo; dentro de cada uno puedes anidar subgrupos sin límite.
          </p>
        ) : (
          <ul className="space-y-0.5">
            {tree.map((n) => (
              <NodeRow key={n.id} node={n} depth={0} actions={actions} />
            ))}
          </ul>
        )}
      </section>

      <CourseFormDialog
        open={editing}
        onOpenChange={setEditing}
        initial={course}
        onSubmit={handleEdit}
      />
    </div>
  );
}
