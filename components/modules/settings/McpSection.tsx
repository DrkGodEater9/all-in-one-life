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
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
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

function fmt(iso: string | null) {
  return iso ? new Date(iso).toLocaleString("es-CO", { dateStyle: "medium", timeStyle: "short" }) : "nunca";
}

/** Tokens personales para conectar clientes externos (servidor MCP, agentes de IA) a tu cuenta. */
export function McpSection() {
  const [tokens, setTokens] = React.useState<TokenRow[]>([]);
  const [name, setName] = React.useState("Asistente MCP");
  const [fresh, setFresh] = React.useState<string | null>(null);
  const [creating, setCreating] = React.useState(false);
  const [levels, setLevels] = React.useState<Record<TokenModule, Level>>(() => allLevels("write"));
  const [custom, setCustom] = React.useState(false);

  const [failed, setFailed] = React.useState(false);
  const load = React.useCallback(() => {
    setFailed(false);
    api.get<TokenRow[]>("/tokens").then(setTokens).catch(() => setFailed(true));
  }, []);
  React.useEffect(load, [load]);

  async function create() {
    if (!name.trim()) return;
    setCreating(true);
    try {
      // Acceso total = sin scopes. Personalizado: un scope por módulo permitido.
      const scopes = custom
        ? TOKEN_MODULES.filter((m) => levels[m] !== "none").map((m) => `${m}:${levels[m]}`)
        : [];
      if (custom && scopes.length === 0) {
        toast({ variant: "destructive", title: "Elige al menos un módulo" });
        return;
      }
      const res = await api.post<TokenRow & { token: string }>("/tokens", { name: name.trim(), scopes });
      setFresh(res.token);
      load();
    } catch (error) {
      toast({
        variant: "destructive",
        title: "No se pudo crear el token",
        description: error instanceof ApiClientError ? error.message : undefined,
      });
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

  return (
    <Card>
      <CardHeader>
        <CardTitle>Conexión con asistentes de IA (MCP y API)</CardTitle>
        <CardDescription>
          Un token le permite a un asistente de IA (por MCP o la API) leer y modificar tus datos como tú. Trátalo como
          una contraseña: se muestra una sola vez y puedes revocarlo cuando quieras.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="flex flex-col gap-2 sm:flex-row">
          <Input
            value={name}
            maxLength={60}
            onChange={(e) => setName(e.target.value)}
            placeholder="Nombre del token"
            aria-label="Nombre del token"
          />
          <Button onClick={create} disabled={creating || !name.trim()}>
            <KeyRound className="h-4 w-4" />
            {creating ? "Creando…" : "Crear token"}
          </Button>
        </div>

        <div className="space-y-2">
          <label className="flex items-center gap-2 text-xs text-text-2">
            <input type="checkbox" checked={custom} onChange={(e) => setCustom(e.target.checked)} />
            Limitar el acceso por módulo (para apps externas)
          </label>
          {custom ? (
            <div className="grid gap-2 sm:grid-cols-2">
              {TOKEN_MODULES.map((m) => (
                <div key={m} className="flex items-center justify-between gap-2">
                  <span className="text-sm text-text">{TOKEN_MODULE_LABEL[m]}</span>
                  <Select value={levels[m]} onValueChange={(v) => setLevels((p) => ({ ...p, [m]: v as Level }))}>
                    <SelectTrigger className="w-44">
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
          ) : null}
        </div>

        {fresh ? (
          <div className="space-y-2 rounded-md border border-accent/40 bg-accent-soft p-3">
            <p className="text-xs text-text-2">Cópialo ahora; no se vuelve a mostrar:</p>
            <div className="flex items-center gap-2">
              <code className="min-w-0 flex-1 break-all font-mono text-xs text-text">{fresh}</code>
              <Button variant="secondary" size="icon-sm" aria-label="Copiar token" onClick={() => void copy(fresh)}>
                <Copy className="h-3.5 w-3.5" />
              </Button>
            </div>
            <Button variant="ghost" size="sm" onClick={() => setFresh(null)}>
              Ya lo copié
            </Button>
          </div>
        ) : null}

        {failed ? <ErrorState compact title="No se pudieron cargar tus tokens" onRetry={load} /> : null}

        {tokens.length > 0 ? (
          <ul className="divide-y divide-border rounded-md border border-border">
            {tokens.map((t) => (
              <li key={t.id} className="flex items-center justify-between gap-3 px-3 py-2">
                <div className="min-w-0">
                  <p className="truncate text-sm text-text">{t.name}</p>
                  <p className="text-xs text-text-3">
                    {t.scopes.length === 0 ? "Acceso total" : `${t.scopes.length} permisos`} · creado{" "}
                    {fmt(t.createdAt)} · último uso {fmt(t.lastUsedAt)}
                  </p>
                </div>
                <Button variant="ghost" size="icon-sm" aria-label={`Revocar ${t.name}`} onClick={() => void revoke(t)}>
                  <Trash2 className="h-3.5 w-3.5" />
                </Button>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-xs text-text-3">Aún no has creado ningún token.</p>
        )}
      </CardContent>
    </Card>
  );
}
