"use client";

import { useRef, useState } from "react";
import { ExternalLink, Plus, Trash2 } from "lucide-react";
import { ApiClientError } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { hostnameOf } from "@/components/modules/projects/utils";
import type { BlogLink } from "./types";

/** Acepta "drive.google.com/…" sin esquema. Devuelve null si no es un enlace. */
function normalizeUrl(raw: string) {
  const value = raw.trim();
  const hasScheme = /^[a-z][a-z0-9+.-]*:\/\//i.test(value);
  if (!hasScheme && !/^[^\s/]+\.[^\s/]+/.test(value)) return null;
  const full = hasScheme ? value : `https://${value}`;
  try {
    new URL(full);
    return full;
  } catch {
    return null;
  }
}

export function DocumentsSection({
  links,
  onAdd,
  onDelete,
}: {
  links: BlogLink[];
  onAdd: (values: { title: string | null; url: string }) => Promise<void>;
  onDelete: (link: BlogLink) => void;
}) {
  const [adding, setAdding] = useState(false);
  const [url, setUrl] = useState("");
  const [name, setName] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const urlRef = useRef<HTMLInputElement>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const normalized = normalizeUrl(url);
    if (!normalized) {
      setError("Pega un enlace completo, por ejemplo https://drive.google.com/…");
      urlRef.current?.focus();
      return;
    }
    setSaving(true);
    try {
      await onAdd({ title: name.trim() || null, url: normalized });
      setUrl("");
      setName("");
      setError(null);
      setAdding(false);
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : "No se pudo agregar. Intenta de nuevo.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <section aria-labelledby="blog-docs-title" className="space-y-3 border-t border-border pt-5">
      <h2 id="blog-docs-title" className="text-base font-medium text-text">
        Documentos{links.length > 0 ? ` (${links.length})` : ""}
      </h2>

      {links.length > 0 ? (
        <ul className="divide-y divide-border rounded-lg border border-border bg-surface">
          {links.map((link) => {
            const label = link.title || hostnameOf(link.url);
            return (
              <li key={link.id} className="flex items-center gap-2 py-1 pl-3 pr-1">
                <a
                  href={link.url}
                  target="_blank"
                  rel="noreferrer noopener"
                  className="group min-w-0 flex-1 py-1.5"
                >
                  <span className="flex items-center gap-1.5 text-sm text-text group-hover:text-accent">
                    <span className="truncate">{label}</span>
                    <ExternalLink aria-hidden className="h-3 w-3 shrink-0 text-text-3" />
                  </span>
                  <span className="block truncate text-[11px] text-text-3">{link.url}</span>
                </a>
                <Button
                  variant="ghost"
                  size="icon-sm"
                  aria-label={`Quitar documento ${label}`}
                  onClick={() => onDelete(link)}
                  className="shrink-0"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </Button>
              </li>
            );
          })}
        </ul>
      ) : !adding ? (
        <p className="text-sm text-text-3">Guarda aquí enlaces a PDF, Drive, Notion o artículos.</p>
      ) : null}

      {adding ? (
        <form onSubmit={handleSubmit} noValidate className="space-y-3 rounded-lg border border-border bg-surface p-3">
          <div className="space-y-1.5">
            <Label htmlFor="doc-url">Enlace</Label>
            <Input
              ref={urlRef}
              id="doc-url"
              type="url"
              autoFocus
              required
              value={url}
              maxLength={2000}
              placeholder="https://…"
              autoCapitalize="none"
              autoCorrect="off"
              autoComplete="off"
              spellCheck={false}
              aria-invalid={error !== null}
              aria-describedby={error ? "doc-url-error" : undefined}
              onChange={(e) => {
                setUrl(e.target.value);
                setError(null);
              }}
            />
            {error ? (
              <p id="doc-url-error" role="alert" className="text-xs text-danger">
                {error}
              </p>
            ) : null}
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="doc-name">
              Nombre <span className="font-normal text-text-3">(opcional)</span>
            </Label>
            <Input id="doc-name" value={name} maxLength={120} onChange={(e) => setName(e.target.value)} />
          </div>
          <div className="flex justify-end gap-2">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              disabled={saving}
              onClick={() => {
                setAdding(false);
                setError(null);
              }}
            >
              Cancelar
            </Button>
            <Button type="submit" variant="secondary" size="sm" disabled={saving}>
              {saving ? "Agregando..." : "Agregar documento"}
            </Button>
          </div>
        </form>
      ) : (
        <Button variant="outline" size="sm" onClick={() => setAdding(true)}>
          <Plus className="h-4 w-4" />
          Agregar documento
        </Button>
      )}
    </section>
  );
}
