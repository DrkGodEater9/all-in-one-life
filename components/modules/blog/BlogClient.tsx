"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { ChevronRight, NotebookPen, Pin, Plus, Search, X } from "lucide-react";
import { api, ApiClientError } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { ErrorState } from "@/components/ui/error-state";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import { formatDate } from "@/components/modules/projects/utils";
import { BlogFormDialog } from "./BlogFormDialog";
import { listQuery } from "./list-query";
import type { BlogPost } from "./types";

/** Sin tildes ni mayúsculas: "reunion" encuentra "Reunión". */
const fold = (s: string) => s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();

const MAX_ROW_TAGS = 3;

function ListSkeleton() {
  return (
    <div aria-busy="true" aria-label="Cargando entradas" className="divide-y divide-border rounded-lg border border-border bg-surface">
      {Array.from({ length: 5 }).map((_, i) => (
        <div key={i} className="p-4">
          <Skeleton className="h-5 w-1/2" />
          <Skeleton className="mt-2 h-3 w-full" />
          <Skeleton className="mt-1.5 h-3 w-1/3" />
        </div>
      ))}
    </div>
  );
}

function PostRow({ post }: { post: BlogPost }) {
  const extraTags = post.tags.length - MAX_ROW_TAGS;
  return (
    <li>
      <Link
        href={`/blog/${post.id}`}
        className="group flex items-center gap-3 px-4 py-3.5 transition-colors hover:bg-surface-2 focus-visible:bg-surface-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-accent/60"
      >
        <div className="min-w-0 flex-1">
          <h3 className="line-clamp-2 break-words text-base font-medium leading-snug text-text">
            {post.title}
          </h3>
          {post.content ? (
            <p className="mt-1 line-clamp-2 break-words text-sm text-text-2">{post.content}</p>
          ) : null}
          <p className="mt-1.5 text-[11px] text-text-3">
            {formatDate(post.updatedAt)}
            {post.links.length > 0
              ? ` · ${post.links.length} ${post.links.length === 1 ? "documento" : "documentos"}`
              : ""}
          </p>
          {post.tags.length > 0 ? (
            <p className="mt-0.5 flex gap-1 text-[11px] text-text-3">
              <span className="truncate">{post.tags.slice(0, MAX_ROW_TAGS).join(", ")}</span>
              {extraTags > 0 ? <span className="shrink-0">+{extraTags}</span> : null}
            </p>
          ) : null}
        </div>
        <ChevronRight aria-hidden className="h-4 w-4 shrink-0 text-text-3 group-hover:text-accent" />
      </Link>
    </li>
  );
}

function PostGroup({ title, pinned, posts }: { title: string | null; pinned?: boolean; posts: BlogPost[] }) {
  if (posts.length === 0) return null;
  return (
    <section aria-label={title ?? "Entradas"}>
      {title ? (
        <h2 className="mb-2 flex items-center gap-1.5 text-sm font-medium text-text-2">
          {pinned ? <Pin aria-hidden className="h-3.5 w-3.5 text-accent" /> : null}
          {title}
        </h2>
      ) : null}
      <ul className="divide-y divide-border overflow-hidden rounded-lg border border-border bg-surface">
        {posts.map((post) => (
          <PostRow key={post.id} post={post} />
        ))}
      </ul>
    </section>
  );
}

export function BlogClient() {
  const [posts, setPosts] = useState<BlogPost[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [search, setSearch] = useState("");
  const [tag, setTag] = useState<string | null>(null);
  const [dialogOpen, setDialogOpen] = useState(false);

  // Se lee la URL después de montar, para no exigir Suspense.
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    setSearch(params.get("q") ?? "");
    setTag(params.get("tag"));
    listQuery.current = window.location.search;
  }, []);

  function applyFilters(nextSearch: string, nextTag: string | null) {
    setSearch(nextSearch);
    setTag(nextTag);
    const url = new URL(window.location.href);
    if (nextSearch) url.searchParams.set("q", nextSearch);
    else url.searchParams.delete("q");
    if (nextTag) url.searchParams.set("tag", nextTag);
    else url.searchParams.delete("tag");
    window.history.replaceState(window.history.state, "", url);
    listQuery.current = url.search;
  }

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setLoadError(null);
    api
      .get<BlogPost[]>("/blog")
      .then((data) => {
        if (!cancelled) setPosts(data);
      })
      .catch((e: unknown) => {
        if (!cancelled)
          setLoadError(e instanceof ApiClientError ? e.message : "No se pudo cargar el blog");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [attempt]);

  const allTags = useMemo(() => {
    const set = new Map<string, string>();
    for (const p of posts) for (const t of p.tags) set.set(t.toLowerCase(), t);
    return Array.from(set.values()).sort((a, b) => a.localeCompare(b));
  }, [posts]);

  const visible = useMemo(() => {
    const term = fold(search.trim());
    return posts.filter((p) => {
      if (tag && !p.tags.some((t) => t.toLowerCase() === tag.toLowerCase())) return false;
      if (!term) return true;
      return fold(`${p.title} ${p.content} ${p.tags.join(" ")}`).includes(term);
    });
  }, [posts, search, tag]);

  const term = search.trim();
  const hasFilters = tag !== null || term !== "";
  const ready = !loading && !loadError;
  const pinned = visible.filter((p) => p.pinned);
  const others = visible.filter((p) => !p.pinned);
  const clearFilters = () => applyFilters("", null);

  return (
    // El margen inferior evita que el botón flotante del celular tape la última entrada.
    <div className="max-w-3xl space-y-4 pb-16 md:pb-0">
      {ready && posts.length > 0 ? (
        <>
          <div className="flex items-center gap-2">
            <div className="relative min-w-0 flex-1">
              <Search aria-hidden className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-text-3" />
              <Input
                type="search"
                value={search}
                onChange={(e) => applyFilters(e.target.value, tag)}
                maxLength={200}
                placeholder="Buscar por título, texto o etiqueta"
                className="pl-9"
                aria-label="Buscar en el blog"
              />
            </div>
            <Button onClick={() => setDialogOpen(true)} className="hidden shrink-0 md:inline-flex">
              <Plus className="h-4 w-4" />
              Nueva entrada
            </Button>
          </div>

          {allTags.length > 0 ? (
            <div
              role="group"
              aria-label="Filtrar por etiqueta"
              className="-mx-4 flex gap-1.5 overflow-x-auto px-4 pb-1 md:mx-0 md:flex-wrap md:px-0"
            >
              {allTags.map((t) => {
                const active = tag?.toLowerCase() === t.toLowerCase();
                return (
                  <button
                    key={t}
                    type="button"
                    aria-pressed={active}
                    onClick={() => applyFilters(search, active ? null : t)}
                    className={cn(
                      "inline-flex shrink-0 items-center gap-1 rounded-sm border px-2.5 py-1 text-xs transition-colors [@media(pointer:coarse)]:min-h-9",
                      active
                        ? "border-accent/50 bg-accent-soft text-accent"
                        : "border-border text-text-2 hover:text-text"
                    )}
                  >
                    {t}
                    {active ? <X aria-hidden className="h-3 w-3" /> : null}
                  </button>
                );
              })}
            </div>
          ) : null}

          {hasFilters && visible.length > 0 ? (
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p role="status" className="text-xs text-text-2">
                {visible.length} de {posts.length} {posts.length === 1 ? "entrada" : "entradas"}
                {tag ? ` con la etiqueta ${tag}` : ""}
              </p>
              <Button variant="ghost" size="sm" onClick={clearFilters}>
                Quitar filtros
              </Button>
            </div>
          ) : null}
        </>
      ) : null}

      {loading ? (
        <ListSkeleton />
      ) : loadError ? (
        <ErrorState title="No se pudo cargar el blog" description={loadError} onRetry={() => setAttempt((n) => n + 1)} />
      ) : posts.length === 0 ? (
        <EmptyState
          icon={NotebookPen}
          title="Aún no hay entradas"
          description="Guarda aquí notas, actas, ideas y los documentos que no quieras perder."
          action={
            <Button onClick={() => setDialogOpen(true)}>
              <Plus className="h-4 w-4" />
              Nueva entrada
            </Button>
          }
        />
      ) : visible.length === 0 ? (
        <EmptyState
          icon={Search}
          title={
            term
              ? `Nada coincide con «${term}»${tag ? ` en ${tag}` : ""}`
              : `No hay entradas con la etiqueta ${tag}`
          }
          description="Prueba con menos palabras o quita los filtros."
          action={
            <Button variant="secondary" size="sm" onClick={clearFilters}>
              Ver todas las entradas
            </Button>
          }
        />
      ) : (
        <div className="space-y-5">
          <PostGroup title="Fijadas" pinned posts={pinned} />
          <PostGroup title={pinned.length > 0 ? "Demás entradas" : null} posts={others} />
        </div>
      )}

      {ready && posts.length > 0 ? (
        <Button
          onClick={() => setDialogOpen(true)}
          className="fixed bottom-[calc(4.5rem+env(safe-area-inset-bottom))] right-4 z-30 h-12 rounded-full px-5 md:hidden"
        >
          <Plus className="h-4 w-4" />
          Nueva entrada
        </Button>
      ) : null}

      <BlogFormDialog
        open={dialogOpen}
        onOpenChange={setDialogOpen}
        tagSuggestions={allTags}
        onCreated={(post) => {
          setPosts((prev) => [post, ...prev]);
          clearFilters(); // Que la entrada recién creada se vea.
        }}
      />
    </div>
  );
}
