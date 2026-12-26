"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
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
  KeyRound,
  Link2,
  MoreHorizontal,
  NotebookPen,
  Pencil,
  Plus,
  Trash2,
} from "lucide-react";
import { api, ApiClientError } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { ErrorState } from "@/components/ui/error-state";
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

/** Primera hoja sin completar, en el orden en que se ve el árbol. */
function nextPending(nodes: TreeNode[], group?: string): { node: TreeNode; group?: string } | null {
  for (const node of nodes) {
    if (node.children.length === 0) {
      if (!node.done) return { node, group };
      continue;
    }
    const found = nextPending(node.children, node.title);
    if (found) return found;
  }
  return null;
}

/** Acciones de un menú que abren un campo o un diálogo: corren al cerrarse el menú, para no perder el foco. */
function useAfterMenu() {
  const pending = useRef<(() => void) | null>(null);
  return {
    later: (fn: () => void) => () => {
      pending.current = fn;
    },
    onCloseAutoFocus: (e: Event) => {
      const fn = pending.current;
      if (!fn) return;
      pending.current = null;
      e.preventDefault();
      fn();
    },
  };
}

/** Plegado: se consulta de vez en cuando y no debe empujar el contenido. */
function AccessData({ course }: { course: CourseDetail }) {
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
    <details className="group rounded-lg border border-border bg-surface">
      <summary className="flex min-h-11 cursor-pointer list-none items-center gap-2 px-4 text-sm font-medium text-text [&::-webkit-details-marker]:hidden">
        <KeyRound className="h-4 w-4 text-text-2" aria-hidden />
        <h2 className="flex-1">Datos de acceso</h2>
        <ChevronDown className="h-4 w-4 text-text-2 group-open:rotate-180" aria-hidden />
      </summary>
      <dl className="space-y-3 border-t border-border p-4 text-sm">
        {course.credUser ? (
          <div className="flex items-center gap-2">
            <div className="min-w-0 flex-1">
              <dt className="text-xs text-text-2">Usuario</dt>
              <dd className="break-all text-text">{course.credUser}</dd>
            </div>
            <Button variant="outline" size="sm" onClick={() => void copy(course.credUser as string, "Usuario")}>
              <Copy aria-hidden /> Copiar<span className="sr-only"> usuario</span>
            </Button>
          </div>
        ) : null}
        {course.credPassword ? (
          <div className="flex items-center gap-2">
            <div className="min-w-0 flex-1">
              <dt className="text-xs text-text-2">Contraseña</dt>
              <dd className="break-all font-mono text-text">{show ? course.credPassword : "••••••••"}</dd>
            </div>
            <Button
              variant="ghost"
              size="icon-sm"
              aria-label={show ? "Ocultar contraseña" : "Ver contraseña"}
              onClick={() => setShow((s) => !s)}
            >
              {show ? <EyeOff /> : <Eye />}
            </Button>
            <Button variant="outline" size="sm" onClick={() => void copy(course.credPassword as string, "Contraseña")}>
              <Copy aria-hidden /> Copiar<span className="sr-only"> contraseña</span>
            </Button>
          </div>
        ) : null}
        {course.platformUrl ? (
          <div className="min-w-0">
            <dt className="text-xs text-text-2">Enlace de la plataforma</dt>
            <dd>
              <a
                href={course.platformUrl}
                target="_blank"
                rel="noreferrer noopener"
                className="break-all text-accent hover:underline"
              >
                {course.platformUrl}
              </a>
            </dd>
          </div>
        ) : null}
        {course.credNotes ? (
          <div>
            <dt className="text-xs text-text-2">Notas de acceso</dt>
            <dd className="whitespace-pre-wrap break-words text-text">{course.credNotes}</dd>
          </div>
        ) : null}
      </dl>
    </details>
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
    <form onSubmit={submit} className="flex flex-wrap justify-end gap-2">
      <Input
        className="basis-full sm:w-auto sm:flex-1 sm:basis-0"
        value={title}
        maxLength={300}
        onChange={(e) => setTitle(e.target.value)}
        placeholder={placeholder}
        aria-label={placeholder}
        autoFocus={Boolean(onCancel)}
        data-inline-edit={onCancel ? true : undefined}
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

function NodeRow({ node, actions }: { node: TreeNode; actions: NodeActions }) {
  const isGroup = node.children.length > 0;
  const progress = nodeProgress(node);

  // Los grupos ya completados arrancan plegados.
  const [open, setOpen] = useState(!(isGroup && node.done));
  const [adding, setAdding] = useState(false);
  const [editingTitle, setEditingTitle] = useState(false);
  const [titleDraft, setTitleDraft] = useState(node.title);
  const [showLearned, setShowLearned] = useState(false);
  const [learnedDraft, setLearnedDraft] = useState(node.learned ?? "");
  const [editingUrl, setEditingUrl] = useState(false);
  const [urlDraft, setUrlDraft] = useState(node.url ?? "");
  const menu = useAfterMenu();

  useEffect(() => setLearnedDraft(node.learned ?? ""), [node.learned]);

  async function commitTitle() {
    const t = titleDraft.trim();
    setEditingTitle(false);
    if (t && t !== node.title) await actions.rename(node, t);
    else setTitleDraft(node.title);
  }

  function closeUrl() {
    setUrlDraft(node.url ?? "");
    setEditingUrl(false);
  }

  return (
    <li className="min-w-0">
      <div className="flex items-center gap-1.5 rounded-md py-1 hover:bg-surface-2/50">
        {isGroup ? (
          <button
            type="button"
            onClick={() => setOpen((o) => !o)}
            aria-expanded={open}
            aria-label={`${open ? "Contraer" : "Expandir"} ${node.title}`}
            className="tap-target flex h-6 w-6 shrink-0 items-center justify-center rounded text-text-2 hover:text-text"
          >
            {open ? <ChevronDown className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />}
          </button>
        ) : (
          <span className="h-6 w-6 shrink-0" />
        )}
        <Checkbox
          className="tap-target"
          checked={node.done ? true : isGroup && progress.done > 0 ? "indeterminate" : false}
          onCheckedChange={(v) => void actions.toggle(node, v === true)}
          aria-label={`Marcar ${node.title}`}
        />
        {editingTitle ? (
          <Input
            value={titleDraft}
            maxLength={300}
            autoFocus
            data-inline-edit
            aria-label={`Nuevo nombre de ${node.title}`}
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
              "min-w-0 flex-1 break-words text-sm text-text",
              isGroup && "font-medium",
              node.done && "text-text-3 line-through"
            )}
          >
            {node.url ? (
              <a
                href={node.url}
                target="_blank"
                rel="noreferrer noopener"
                className={cn("hover:underline", !node.done && "text-accent")}
              >
                {node.title} <ExternalLink className="inline h-3 w-3 opacity-60" aria-hidden />
              </a>
            ) : (
              node.title
            )}
            {isGroup ? (
              <span className="inline-block w-full text-xs font-normal tabular-nums text-text-3 sm:hidden">
                {progress.done}/{progress.total}
              </span>
            ) : null}
          </span>
        )}
        {isGroup ? (
          <span className="hidden shrink-0 text-xs tabular-nums text-text-3 sm:inline">
            {progress.done}/{progress.total}
          </span>
        ) : null}
        <div className="flex shrink-0 items-center">
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label={`Qué aprendí en ${node.title}`}
            aria-expanded={showLearned}
            onClick={() => setShowLearned((s) => !s)}
            className={node.learned ? "text-accent" : undefined}
          >
            <NotebookPen />
          </Button>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="ghost" size="icon-sm" aria-label={`Más acciones de ${node.title}`}>
                <MoreHorizontal />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" onCloseAutoFocus={menu.onCloseAutoFocus}>
              <DropdownMenuItem
                onSelect={menu.later(() => {
                  setOpen(true);
                  setAdding(true);
                })}
              >
                <FolderPlus /> Agregar dentro
              </DropdownMenuItem>
              <DropdownMenuItem onSelect={menu.later(() => setEditingUrl(true))}>
                <Link2 /> {node.url ? "Cambiar enlace" : "Agregar enlace"}
              </DropdownMenuItem>
              <DropdownMenuItem
                onSelect={menu.later(() => {
                  setTitleDraft(node.title);
                  setEditingTitle(true);
                })}
              >
                <Pencil /> Renombrar
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem className="text-danger [&_svg]:text-danger" onSelect={() => void actions.remove(node)}>
                <Trash2 /> Eliminar
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>

      {editingUrl ? (
        <form
          className="ml-[3.25rem] mt-1 space-y-2"
          onSubmit={(e) => {
            e.preventDefault();
            void actions.saveUrl(node, urlDraft).then(
              () => setEditingUrl(false),
              () => undefined // El aviso ya salió; el texto escrito se conserva.
            );
          }}
        >
          <Input
            value={urlDraft}
            autoFocus
            data-inline-edit
            inputMode="url"
            autoCapitalize="none"
            placeholder="https://…"
            aria-label={`Enlace de ${node.title}`}
            onChange={(e) => setUrlDraft(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Escape") closeUrl();
            }}
          />
          <div className="flex justify-end gap-2">
            <Button type="button" size="sm" variant="ghost" onClick={closeUrl}>
              Cancelar
            </Button>
            <Button type="submit" size="sm">
              {node.url && !urlDraft.trim() ? "Quitar enlace" : "Guardar enlace"}
            </Button>
          </div>
        </form>
      ) : null}

      {showLearned ? (
        <div className="ml-[3.25rem] mt-1 space-y-1">
          <Textarea
            value={learnedDraft}
            rows={3}
            maxLength={10000}
            autoFocus={!node.learned}
            placeholder="¿Qué aprendiste aquí?"
            data-inline-edit
            onKeyDown={(e) => {
              if (e.key === "Escape") e.currentTarget.blur(); // Guarda sin cerrar el curso.
            }}
            aria-label={`Qué aprendí en ${node.title}`}
            onChange={(e) => setLearnedDraft(e.target.value)}
            onBlur={() => {
              if (learnedDraft.trim() !== (node.learned ?? "")) {
                void actions.saveLearned(node, learnedDraft);
              }
            }}
          />
          <p className="text-xs text-text-3">Se guarda al salir del campo.</p>
        </div>
      ) : node.learned ? (
        <button
          type="button"
          onClick={() => setShowLearned(true)}
          className="ml-[3.25rem] block max-w-[calc(100%-3.25rem)] truncate py-0.5 text-left text-xs text-text-2 hover:text-text"
        >
          {node.learned}
        </button>
      ) : null}

      {open && (isGroup || adding) ? (
        <ul className="ml-1.5 mt-0.5 space-y-0.5 border-l border-border pl-1 sm:ml-3 sm:pl-3">
          {node.children.map((c) => (
            <NodeRow key={c.id} node={c} actions={actions} />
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
  const [addingRoot, setAddingRoot] = useState(false);
  const menu = useAfterMenu();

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
        mutate(() => api.patch(`/courses/${courseId}/nodes/${node.id}`, { url }), "No se pudo guardar el enlace"),
      remove: async (node) => {
        if (!(await confirmAction({ title: `¿Eliminar «${node.title}»?`, description: "Se elimina también todo lo que contiene, incluidas sus notas.", confirmLabel: "Eliminar" }))) return;
        await mutate(() => api.delete(`/courses/${courseId}/nodes/${node.id}`), "No se pudo eliminar").catch(() => undefined);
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
    if (!(await confirmAction({ title: `¿Eliminar el curso «${course.name}»?`, description: "Se pierden su contenido, avance, notas y datos de acceso.", confirmLabel: "Eliminar curso" }))) return;
    try {
      await api.delete(`/courses/${courseId}`);
      toast({ title: "Curso eliminado" });
      onChanged?.();
      if (embedded) onClose?.();
      else router.push("/courses");
    } catch (e) {
      toast({ variant: "destructive", title: "No se pudo eliminar", description: errorDescription(e) });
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
      <div className="flex flex-col items-center">
        <ErrorState
          title="No se pudo cargar el curso"
          description={loadError ?? undefined}
          onRetry={() => setAttempt((n) => n + 1)}
        />
        {embedded ? null : (
          <Button variant="ghost" size="sm" asChild>
            <Link href="/courses">Volver a cursos</Link>
          </Button>
        )}
      </div>
    );
  }

  const { done, total, percent } = course.progress;
  const next = nextPending(tree);
  const empty = tree.length === 0;

  return (
    <div className="space-y-4">
      {embedded ? null : (
        <Link href="/courses" className="inline-flex items-center gap-1.5 text-sm text-text-2 hover:text-text">
          <ArrowLeft className="h-4 w-4" /> Cursos
        </Link>
      )}

      <section className="overflow-hidden rounded-lg border border-border bg-surface">
        {course.imageUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={course.imageUrl} alt="" className="h-24 w-full object-cover sm:h-40" />
        ) : null}
        <div className="space-y-3 p-4">
          <div className={cn("flex gap-2", embedded ? "items-center" : "items-start")}>
            <div className="min-w-0 flex-1">
              {embedded ? null : (
                <h1 className="break-words text-2xl leading-tight text-text">{course.name}</h1>
              )}
              <p className="text-sm font-medium text-text">
                {total === 0
                  ? "Sin contenido todavía"
                  : done === total
                    ? `Curso completado · ${done} de ${total}`
                    : `${percent}% · ${done} de ${total} completados`}
              </p>
            </div>
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="ghost" size="icon-sm" aria-label="Opciones del curso">
                  <MoreHorizontal />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" onCloseAutoFocus={menu.onCloseAutoFocus}>
                <DropdownMenuItem onSelect={menu.later(() => setEditing(true))}>
                  <Pencil /> Editar curso
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem className="text-danger [&_svg]:text-danger" onSelect={() => void handleDelete()}>
                  <Trash2 /> Eliminar curso
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
          {total > 0 ? <Progress value={percent} aria-label="Avance del curso" /> : null}
          {next ? (
            <p className="break-words text-sm text-text-2">
              Sigue:{" "}
              {next.node.url ? (
                <a
                  href={next.node.url}
                  target="_blank"
                  rel="noreferrer noopener"
                  className="text-accent hover:underline"
                >
                  {next.node.title} <ExternalLink className="inline h-3 w-3" aria-hidden />
                </a>
              ) : (
                <span className="text-text">{next.node.title}</span>
              )}
              {next.group ? <span className="text-text-3"> · en {next.group}</span> : null}
            </p>
          ) : null}
          {course.platformUrl ? (
            <Button asChild className="w-full sm:w-auto">
              <a href={course.platformUrl} target="_blank" rel="noreferrer noopener">
                Ir a la plataforma <ExternalLink aria-hidden />
              </a>
            </Button>
          ) : null}
          {course.description ? (
            <p className="whitespace-pre-wrap break-words text-sm text-text-2">{course.description}</p>
          ) : null}
        </div>
      </section>

      <AccessData course={course} />

      <section className="space-y-3 rounded-lg border border-border bg-surface p-3 sm:p-4">
        <h2 className="text-sm font-medium text-text">Contenido</h2>
        {empty ? (
          <p className="text-sm text-text-2">
            Agrega el primer grupo o ítem (por ejemplo, «Módulo 1»). Después puedes agregar más dentro de cada uno.
          </p>
        ) : (
          <ul className="space-y-0.5">
            {tree.map((n) => (
              <NodeRow key={n.id} node={n} actions={actions} />
            ))}
          </ul>
        )}
        {empty || addingRoot ? (
          <AddForm
            placeholder="Nombre del grupo o ítem"
            onAdd={async (t) => {
              setAddingRoot(true); // Sigue abierto para agregar varios seguidos.
              await actions.add(null, t);
            }}
            onCancel={empty ? undefined : () => setAddingRoot(false)}
          />
        ) : (
          <Button variant="outline" size="sm" className="w-full sm:w-auto" onClick={() => setAddingRoot(true)}>
            <Plus aria-hidden /> Agregar grupo o ítem
          </Button>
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
