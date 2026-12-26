"use client";

import * as React from "react";
import { Copy, KeyRound, Trash2 } from "lucide-react";
import { api, ApiClientError } from "@/lib/api";
import {
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  Input,
  Label,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Skeleton,
  toast,
} from "@/components/ui";
import { TOKEN_MODULES, TOKEN_MODULE_LABEL, type TokenModule } from "@/lib/token-scopes";
import { confirmAction } from "@/components/ui/confirm";
import { ErrorState } from "@/components/ui/error-state";

type Level = "none" | "read" | "write";
const LEVEL_LABEL: Record<Level, string> = {
  none: "Sin acceso",
  read: "Solo lectura",
  write: "Lectura y escritura",
};
const allLevels = (level: Level) =>
  Object.fromEntries(TOKEN_MODULES.map((m) => [m, level])) as Record<TokenModule, Level>;

interface TokenRow {
  id: number;
  name: string;
  scopes: string[];
  createdAt: string;
  lastUsedAt: string | null;
}

const fmtDate = (iso: string) => new Date(iso).toLocaleDateString("es-CO", { dateStyle: "medium" });
const fmtLastUse = (iso: string | null) =>
  iso ? new Date(iso).toLocaleString("es-CO", { dateStyle: "medium", timeStyle: "short" }) : "nunca";

/** "finance:read" → "Finanzas (solo lectura)". */
function scopeText(scope: string) {
  const [mod, level] = scope.split(":");
  const label = TOKEN_MODULE_LABEL[mod as TokenModule] ?? mod;
  return `${label} (${LEVEL_LABEL[level as Level]?.toLowerCase() ?? level})`;
}

/** Si todos los módulos tienen el mismo nivel se resume; si no, se listan. */
function scopesText(scopes: string[]) {
  if (scopes.length === 0) return "Acceso total";
  for (const level of ["read", "write"] as const) {
    if (scopes.length === TOKEN_MODULES.length && TOKEN_MODULES.every((m) => scopes.includes(`${m}:${level}`))) {
      return `${LEVEL_LABEL[level]} en todos los módulos`;
    }
  }
  return scopes.map(scopeText).join(", ");
}

/** Tokens personales para conectar clientes externos (servidor MCP, agentes de IA) a tu cuenta. */
export function McpSection() {
  const [tokens, setTokens] = React.useState<TokenRow[] | null>(null);
  const [open, setOpen] = React.useState(false);
  const [createError, setCreateError] = React.useState<string | null>(null);
  const [name, setName] = React.useState("Asistente MCP");
  const [fresh, setFresh] = React.useState<string | null>(null);
  const [creating, setCreating] = React.useState(false);
  const [levels, setLevels] = React.useState<Record<TokenModule, Level>>(() => allLevels("write"));
  const [custom, setCustom] = React.useState(false);

  // El botón "Nuevo token" queda debajo de la lista: hay que llevar la vista al token recién creado.
  const freshRef = React.useRef<HTMLDivElement>(null);
  React.useEffect(() => {
    if (fresh) freshRef.current?.scrollIntoView?.({ block: "center" });
  }, [fresh]);

  const [failed, setFailed] = React.useState(false);
  const load = React.useCallback(() => {
    setFailed(false);
    api.get<TokenRow[]>("/tokens").then(setTokens).catch(() => setFailed(true));
  }, []);
  React.useEffect(load, [load]);

  async function create(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim()) return;
    setCreating(true);
    setCreateError(null);
    try {
      // Acceso total = sin scopes. Personalizado: un scope por módulo permitido.
      const scopes = custom
        ? TOKEN_MODULES.filter((m) => levels[m] !== "none").map((m) => `${m}:${levels[m]}`)
        : [];
      if (custom && scopes.length === 0) {
        setCreateError("Da acceso a al menos un módulo.");
        return;
      }
      const res = await api.post<TokenRow & { token: string }>("/tokens", { name: name.trim(), scopes });
      setFresh(res.token);
      setOpen(false);
      load();
    } catch (error) {
      setCreateError(
        `No se pudo crear el token. ${error instanceof ApiClientError ? error.message : "Inténtalo de nuevo."}`
      );
    } finally {
      setCreating(false);
    }
  }

  async function revoke(t: TokenRow) {
    if (!(await confirmAction({ title: `¿Revocar «${t.name}»?`, description: "Lo que use este token dejará de funcionar.", confirmLabel: "Revocar token" }))) return;
    try {
      await api.delete(`/tokens/${t.id}`);
      load();
    } catch (error) {
      toast({
        variant: "destructive",
        title: "No se pudo revocar",
        description: error instanceof ApiClientError ? error.message : undefined,
      });
    }
  }

  async function copy(text: string) {
    try {
      await navigator.clipboard.writeText(text);
      toast({ title: "Copiado" });
    } catch {
      toast({ variant: "destructive", title: "No se pudo copiar, selecciónalo a mano" });
    }
  }

  const allowed = TOKEN_MODULES.filter((m) => levels[m] !== "none").length;

  return (
    <Card>
      <CardHeader>
        <CardTitle role="heading" aria-level={2}>Apps externas (MCP y API)</CardTitle>
        <CardDescription>
          Un token deja que otra app o asistente de IA lea y modifique tus datos como tú. Trátalo como una contraseña.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {fresh ? (
          <div ref={freshRef} role="status" className="space-y-2 rounded-md border border-accent/40 bg-accent-soft p-3">
            <p className="text-sm text-text">Token creado. Cópialo ahora: no se vuelve a mostrar.</p>
            <code className="block select-all break-all font-mono text-xs text-text">{fresh}</code>
            <div className="flex flex-wrap gap-2">
              <Button size="sm" onClick={() => void copy(fresh)}>
                <Copy /> Copiar token
              </Button>
              <Button variant="ghost" size="sm" onClick={() => setFresh(null)}>
                Ya lo copié
              </Button>
            </div>
          </div>
        ) : null}

        {failed ? (
          <ErrorState compact title="No se pudieron cargar tus tokens" onRetry={load} />
        ) : tokens === null ? (
          <Skeleton className="h-14 w-full" />
        ) : tokens.length === 0 ? (
          <p className="text-sm text-text-2">
            Aún no tienes tokens. Crea uno para conectar el servidor MCP u otra app.
          </p>
        ) : (
          <ul className="divide-y divide-border rounded-md border border-border">
            {tokens.map((t) => (
              <li key={t.id} className="flex items-start justify-between gap-3 px-3 py-2.5">
                <div className="min-w-0 space-y-0.5">
                  <p className="break-words text-sm font-medium text-text">{t.name}</p>
                  <p className="text-xs text-text-2">
                    {scopesText(t.scopes)}
                  </p>
                  <p className="text-xs text-text-3">
                    Último uso: {fmtLastUse(t.lastUsedAt)} · Creado: {fmtDate(t.createdAt)}
                  </p>
                </div>
                <Button
                  variant="ghost"
                  size="sm"
                  className="shrink-0 text-danger"
                  aria-label={`Revocar ${t.name}`}
                  onClick={() => void revoke(t)}
                >
                  <Trash2 /> Revocar
                </Button>
              </li>
            ))}
          </ul>
        )}

        {open ? (
          <form onSubmit={create} className="space-y-4 rounded-md border border-border p-3">
            <div className="space-y-1.5">
              <Label htmlFor="token-name">Nombre del token</Label>
              <Input
                id="token-name"
                value={name}
                maxLength={60}
                autoFocus
                onChange={(e) => setName(e.target.value)}
                placeholder="Para qué lo vas a usar"
              />
            </div>

            <fieldset className="space-y-1">
              <legend className="mb-1 text-xs text-text-2">Acceso</legend>
              {[
                { value: false, label: "Todo (para tu propio asistente)" },
                { value: true, label: "Limitado por módulo (para apps externas)" },
              ].map((o) => (
                <label key={o.label} className="flex min-h-10 cursor-pointer items-center gap-2 text-sm text-text">
                  <input
                    type="radio"
                    name="token-access"
                    checked={custom === o.value}
                    onChange={() => {
                      setCustom(o.value);
                      setCreateError(null);
                    }}
                  />
                  {o.label}
                </label>
              ))}
            </fieldset>

            {custom ? (
              <div className="space-y-2">
                <p className="text-xs text-text-3">
                  Con acceso: {allowed} de {TOKEN_MODULES.length} módulos.
                </p>
                <div className="grid gap-2 sm:grid-cols-2">
                  {TOKEN_MODULES.map((m) => (
                    <div key={m} className="flex items-center justify-between gap-2">
                      <span className="min-w-0 truncate text-sm text-text">{TOKEN_MODULE_LABEL[m]}</span>
                      <Select
                        value={levels[m]}
                        onValueChange={(v) => {
                          setLevels((p) => ({ ...p, [m]: v as Level }));
                          setCreateError(null);
                        }}
                      >
                        <SelectTrigger className="w-44 shrink-0" aria-label={`Acceso a ${TOKEN_MODULE_LABEL[m]}`}>
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          {(Object.keys(LEVEL_LABEL) as Level[]).map((l) => (
                            <SelectItem key={l} value={l}>
                              {LEVEL_LABEL[l]}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                  ))}
                </div>
              </div>
            ) : null}

            {createError ? (
              <p role="alert" className="text-xs text-danger">
                {createError}
              </p>
            ) : null}

            <div className="flex flex-col gap-2 sm:flex-row">
              <Button type="submit" disabled={creating || !name.trim()}>
                <KeyRound />
                {creating ? "Creando…" : "Crear token"}
              </Button>
              <Button
                type="button"
                variant="ghost"
                onClick={() => {
                  setOpen(false);
                  setCreateError(null);
                }}
              >
                Cancelar
              </Button>
            </div>
          </form>
        ) : (
          <Button type="button" variant="secondary" className="w-full sm:w-auto" onClick={() => setOpen(true)}>
            <KeyRound /> Nuevo token
          </Button>
        )}
      </CardContent>
    </Card>
  );
}
