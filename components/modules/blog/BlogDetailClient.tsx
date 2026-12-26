"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, MoreHorizontal, NotebookPen, Pencil, Pin, PinOff, Trash2 } from "lucide-react";
import { api, ApiClientError } from "@/lib/api";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { confirmAction } from "@/components/ui/confirm";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { EmptyState } from "@/components/ui/empty-state";
import { ErrorState } from "@/components/ui/error-state";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "@/components/ui/use-toast";
import { TagPicker } from "@/components/modules/projects/TagPicker";
import { formatDateTime, hostnameOf } from "@/components/modules/projects/utils";
import { DocumentsSection } from "./DocumentsSection";
import { listQuery } from "./list-query";
import type { BlogLink, BlogPost } from "./types";

function errorDescription(e: unknown) {
  return e instanceof ApiClientError ? e.message : "Intenta de nuevo";
}

/** Nombres largos no caben en el título de un diálogo en celular. */
function shorten(text: string) {
  return text.length > 60 ? `${text.slice(0, 60).trimEnd()}…` : text;
}

function BackLink() {
  return (
    <Link
      href={`/blog${listQuery.current}`}
      className="inline-flex min-h-9 items-center gap-1.5 text-sm text-text-2 transition-colors hover:text-text"
    >
      <ArrowLeft aria-hidden className="h-4 w-4" />
      Blog
    </Link>
  );
}

export function BlogDetailClient({ postId }: { postId: number }) {
  const router = useRouter();

  const [post, setPost] = useState<BlogPost | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [missing, setMissing] = useState(false);
  const [attempt, setAttempt] = useState(0);

  const [editing, setEditing] = useState(false);
  const [draftTitle, setDraftTitle] = useState("");
  const [draftContent, setDraftContent] = useState("");
  const [draftTags, setDraftTags] = useState<string[]>([]);
  const [titleError, setTitleError] = useState(false);
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setLoadError(null);
    setMissing(false);
    api
      .get<BlogPost>(`/blog/${postId}`)
      .then((data) => {
        if (!cancelled) setPost(data);
      })
      .catch((e: unknown) => {
        if (cancelled) return;
        if (e instanceof ApiClientError && e.status === 404) setMissing(true);
        else setLoadError(e instanceof ApiClientError ? e.message : "Revisa tu conexión.");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [postId, attempt]);

  function startEditing() {
    if (!post) return;
    setDraftTitle(post.title);
    setDraftContent(post.content);
    setDraftTags(post.tags);
    setTitleError(false);
    setEditing(true);
  }

  async function cancelEditing() {
    if (!post) return;
    const dirty =
      draftTitle !== post.title ||
      draftContent !== post.content ||
      JSON.stringify(draftTags) !== JSON.stringify(post.tags);
    if (
      dirty &&
      !(await confirmAction({
        title: "¿Descartar los cambios?",
        description: "Se perderá lo que editaste desde la última vez que guardaste.",
        confirmLabel: "Descartar cambios",
      }))
    )
      return;
    setEditing(false);
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    if (!draftTitle.trim()) {
      setTitleError(true);
      const field = document.getElementById("edit-title");
      field?.focus({ preventScroll: true });
      // Al centro: el encabezado fijo taparía el campo y su aviso.
      field?.scrollIntoView({ block: "center" });
      return;
    }
    setSaving(true);
    try {
      const updated = await api.patch<BlogPost>(`/blog/${postId}`, {
        title: draftTitle,
        content: draftContent,
        tags: draftTags,
      });
      setPost(updated);
      setEditing(false);
      toast({ title: "Entrada guardada" });
    } catch (err) {
      toast({
        variant: "destructive",
        title: "No se pudieron guardar los cambios",
        description: errorDescription(err),
      });
    } finally {
      setSaving(false);
    }
  }

  async function handleTogglePin() {
    if (!post) return;
    const snapshot = post;
    setPost({ ...post, pinned: !post.pinned });
    try {
      const updated = await api.patch<BlogPost>(`/blog/${postId}`, { pinned: !snapshot.pinned });
      setPost(updated);
    } catch (e) {
      setPost(snapshot);
      toast({
        variant: "destructive",
        title: snapshot.pinned ? "No se pudo desfijar la entrada" : "No se pudo fijar la entrada",
        description: errorDescription(e),
      });
    }
  }

  async function handleDelete() {
    if (!post) return;
    const docs = post.links.length;
    const ok = await confirmAction({
      title: `¿Borrar la entrada «${shorten(post.title)}»?`,
      description:
        docs > 0
          ? `También se borran sus ${docs === 1 ? "enlace a 1 documento" : `enlaces a ${docs} documentos`}. No se puede deshacer.`
          : "No se puede deshacer.",
      confirmLabel: "Borrar entrada",
    });
    if (!ok) return;
    setDeleting(true);
    try {
      await api.delete(`/blog/${postId}`);
      toast({ title: "Entrada borrada" });
      router.push("/blog");
      router.refresh();
    } catch (e) {
      toast({
        variant: "destructive",
        title: "No se pudo borrar la entrada",
        description: errorDescription(e),
      });
      setDeleting(false);
    }
  }

  async function handleAddLink(values: { title: string | null; url: string }) {
    // El error se muestra junto al campo, en DocumentsSection.
    const link = await api.post<BlogLink>(`/blog/${postId}/links`, values);
    setPost((current) => (current ? { ...current, links: [...current.links, link] } : current));
    toast({ title: "Documento agregado" });
  }

  async function handleDeleteLink(link: BlogLink) {
    const ok = await confirmAction({
      title: `¿Quitar el documento «${shorten(link.title || hostnameOf(link.url))}»?`,
      description: "Se borra el enlace de esta entrada; el documento original no se toca.",
      confirmLabel: "Quitar documento",
    });
    if (!ok || !post) return;
    const snapshot = post;
    setPost({ ...post, links: post.links.filter((l) => l.id !== link.id) });
    try {
      await api.delete(`/blog/${postId}/links/${link.id}`);
      toast({ title: "Documento quitado" });
    } catch (e) {
      setPost(snapshot);
      toast({
        variant: "destructive",
        title: "No se pudo quitar el documento",
        description: errorDescription(e),
      });
    }
  }

  if (loading) {
    return (
      <div aria-busy="true" aria-label="Cargando entrada" className="max-w-3xl space-y-4">
        <Skeleton className="h-4 w-24" />
        <Skeleton className="h-9 w-2/3" />
        <Skeleton className="h-4 w-40" />
        <Skeleton className="h-64 w-full" />
      </div>
    );
  }

  if (loadError) {
    return (
      <div className="max-w-3xl">
        <BackLink />
        <ErrorState
          title="No se pudo cargar la entrada"
          description={loadError}
          onRetry={() => setAttempt((n) => n + 1)}
        />
      </div>
    );
  }

  if (missing || !post) {
    return (
      <EmptyState
        icon={NotebookPen}
        title="Esta entrada ya no existe"
        description="Puede que la hayas borrado."
        action={
          <Button variant="secondary" size="sm" asChild>
            <Link href="/blog">Volver al blog</Link>
          </Button>
        }
      />
    );
  }

  if (editing) {
    return (
      <form onSubmit={handleSave} noValidate className="max-w-3xl space-y-4">
        <h1 className="text-xl font-semibold tracking-tight text-text">Editar entrada</h1>
        <div className="space-y-1.5">
          <Label htmlFor="edit-title">Título</Label>
          <Input
            id="edit-title"
            required
            value={draftTitle}
            maxLength={200}
            aria-invalid={titleError}
            aria-describedby={titleError ? "edit-title-error" : undefined}
            onChange={(e) => {
              setDraftTitle(e.target.value);
              setTitleError(false);
            }}
          />
          {titleError ? (
            <p id="edit-title-error" role="alert" className="text-xs text-danger">
              La entrada necesita un título.
            </p>
          ) : null}
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="edit-content">
            Contenido <span className="font-normal text-text-3">(opcional)</span>
          </Label>
          <Textarea
            id="edit-content"
            rows={18}
            value={draftContent}
            maxLength={50000}
            onChange={(e) => setDraftContent(e.target.value)}
            className="min-h-[45dvh] leading-relaxed"
          />
        </div>
        <div role="group" aria-labelledby="edit-tags-label" className="space-y-1.5">
          <p id="edit-tags-label" className="text-xs font-medium uppercase tracking-wide text-text-2">
            Etiquetas <span className="font-normal text-text-3">(opcional)</span>
          </p>
          <TagPicker value={draftTags} onChange={setDraftTags} maxTags={10} />
        </div>
        {/* Siempre a la vista: en celular queda sobre la barra de navegación. */}
        <div data-liquid="bar" className="sticky bottom-[calc(3.5rem+env(safe-area-inset-bottom))] z-20 -mx-4 flex justify-end gap-2 border-t border-border bg-bg px-4 py-3 md:bottom-0 md:mx-0 md:px-0">
          <Button type="button" variant="secondary" onClick={() => void cancelEditing()} disabled={saving}>
            Cancelar
          </Button>
          <Button type="submit" disabled={saving} className="flex-1 sm:flex-none">
            {saving ? "Guardando..." : "Guardar cambios"}
          </Button>
        </div>
      </form>
    );
  }

  return (
    <article className="max-w-3xl space-y-5">
      <div className="flex items-center justify-between gap-3">
        <BackLink />
        <div className="flex items-center gap-1">
          <Button size="sm" onClick={startEditing} disabled={deleting}>
            <Pencil className="h-4 w-4" />
            Editar
          </Button>
          <DropdownMenu modal={false}>
            <DropdownMenuTrigger asChild>
              <Button variant="ghost" size="icon" aria-label="Más acciones" disabled={deleting}>
                <MoreHorizontal className="h-4 w-4" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem onSelect={() => void handleTogglePin()} className="min-h-10">
                {post.pinned ? <PinOff /> : <Pin />}
                {post.pinned ? "Quitar de fijadas" : "Fijar entrada"}
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem onSelect={() => void handleDelete()} className="min-h-10 text-danger [&_svg]:text-danger">
                <Trash2 />
                Borrar entrada
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>

      <header className="space-y-2">
        <h1 className="break-words text-2xl font-semibold leading-tight tracking-tight text-text sm:text-3xl">
          {post.title}
        </h1>
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2 text-xs text-text-3">
          {post.pinned ? (
            <span className="inline-flex items-center gap-1 text-accent">
              <Pin aria-hidden className="h-3.5 w-3.5" />
              Fijada
            </span>
          ) : null}
          <span>Actualizada {formatDateTime(post.updatedAt)}</span>
        </div>
        {post.tags.length > 0 ? (
          <div className="flex flex-wrap gap-1.5">
            {post.tags.map((t) => (
              <Badge key={t} variant="neutral" className="max-w-full break-all">
                {t}
              </Badge>
            ))}
          </div>
        ) : null}
      </header>

      {post.content ? (
        <p className="max-w-[70ch] whitespace-pre-wrap break-words text-base leading-relaxed text-text">
          {post.content}
        </p>
      ) : (
        <div className="space-y-2">
          <p className="text-sm text-text-3">Esta entrada no tiene contenido todavía.</p>
          <Button variant="secondary" size="sm" onClick={startEditing}>
            Escribir contenido
          </Button>
        </div>
      )}

      <DocumentsSection links={post.links} onAdd={handleAddLink} onDelete={(l) => void handleDeleteLink(l)} />
    </article>
  );
}
