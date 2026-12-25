"use client";

import * as React from "react";
import { Bot, ExternalLink, Link2, Unlink } from "lucide-react";
import { api, ApiClientError } from "@/lib/api";
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  Input,
  Label,
  Skeleton,
  toast,
} from "@/components/ui";
import { confirmAction } from "@/components/ui/confirm";
import { ErrorState } from "@/components/ui/error-state";

interface BotStatus {
  connected: boolean;
  username?: string;
  chatLinked?: boolean;
  linkExpiresAt?: string | null;
}

interface LinkInfo {
  code: string;
  url: string;
  expiresAt: string;
}

/** Mientras hay un código vigente se consulta el estado para notar la vinculación. */
const POLL_MS = 3000;

function errorMessage(e: unknown) {
  return e instanceof ApiClientError ? e.message : "Inténtalo de nuevo";
}

/**
 * Bot de Telegram propio: el usuario pega el token de su bot de @BotFather y
 * vincula su chat con un enlace de un solo uso. El token nunca vuelve al navegador.
 */
export function TelegramSection() {
  const [status, setStatus] = React.useState<BotStatus | null>(null);
  const [token, setToken] = React.useState("");
  const [busy, setBusy] = React.useState(false);
  const [link, setLink] = React.useState<LinkInfo | null>(null);
  const [expired, setExpired] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  const load = React.useCallback(async () => {
    const s = await api.get<BotStatus>("/telegram/bot");
    setStatus(s);
    if (s.chatLinked) setLink(null);
    return s;
  }, []);

  const [failed, setFailed] = React.useState(false);
  const loadFirst = React.useCallback(() => {
    setFailed(false);
    load().catch(() => setFailed(true));
  }, [load]);

  React.useEffect(() => {
    loadFirst();
  }, [loadFirst]);

  // Espera a que el usuario abra el enlace en Telegram.
  React.useEffect(() => {
    if (!link || status?.chatLinked) return;
    const expires = new Date(link.expiresAt).getTime();
    const id = window.setInterval(() => {
      if (Date.now() > expires) {
        setLink(null);
        setExpired(true);
        return;
      }
      load()
        .then((s) => s.chatLinked && toast({ title: "Chat vinculado", description: "Ya puedes escribirle a tu bot." }))
        .catch(() => undefined);
    }, POLL_MS);
    return () => window.clearInterval(id);
  }, [link, status?.chatLinked, load]);

  async function run<T>(fn: () => Promise<T>, done?: (r: T) => void) {
    setBusy(true);
    setError(null);
    try {
      const r = await fn();
      done?.(r);
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  }

  const connect = (e: React.FormEvent) => {
    e.preventDefault();
    if (!token.trim()) return;
    run(
      () => api.post<BotStatus>("/telegram/bot", { token: token.trim() }),
      (s) => {
        setStatus(s);
        setToken("");
        setLink(null);
        toast({ title: "Bot conectado", description: `@${s.username}` });
      }
    );
  };

  const createLink = () => {
    setExpired(false);
    run(() => api.post<LinkInfo>("/telegram/bot/link"), setLink);
  };
  const unlinkChat = () => run(() => api.delete<BotStatus>("/telegram/bot/link"), setStatus);
  const disconnect = async () => {
    if (!(await confirmAction({ title: "¿Desconectar tu bot?", description: "Dejará de responder y de mandarte recordatorios.", confirmLabel: "Desconectar bot" }))) return;
    run(
      () => api.delete("/telegram/bot"),
      () => {
        setStatus({ connected: false });
        setLink(null);
      }
    );
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle role="heading" aria-level={2} className="flex items-center gap-2">
          <Bot className="h-4 w-4" /> Bot de Telegram
        </CardTitle>
        <CardDescription>
          Háblale a tu asistente y recibe los recordatorios del calendario. Solo responde a tu chat y solo ve tus datos.
          Para que conteste, configura también el modelo de IA.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {failed ? (
          <ErrorState compact title="No se pudo consultar tu bot" onRetry={loadFirst} />
        ) : status === null ? (
          <Skeleton className="h-16 w-full" />
        ) : !status.connected ? (
          <form onSubmit={connect} className="space-y-3">
            <ol className="list-decimal space-y-1 pl-5 text-sm text-text-2">
              <li>
                En Telegram abre <span className="font-mono">@BotFather</span>, envía{" "}
                <span className="font-mono">/newbot</span> y sigue los pasos.
              </li>
              <li>Copia el token que te da.</li>
              <li>Pégalo aquí abajo y conecta.</li>
            </ol>
            <div className="space-y-1.5">
              <Label htmlFor="tg-token">Token del bot</Label>
              <Input
                id="tg-token"
                type="password"
                autoComplete="off"
                spellCheck={false}
                value={token}
                onChange={(e) => {
                  setToken(e.target.value);
                  setError(null);
                }}
                placeholder="123456789:AA…"
                aria-describedby="tg-token-help"
                className="font-mono"
              />
              <p id="tg-token-help" className="text-xs text-text-3">Se guarda cifrado y no se vuelve a mostrar.</p>
              {error ? (
                <p role="alert" className="text-xs text-danger">
                  No se pudo conectar: {error}
                </p>
              ) : null}
            </div>
            <Button type="submit" className="w-full sm:w-auto" disabled={busy || !token.trim()}>
              {busy ? "Conectando…" : "Conectar bot"}
            </Button>
          </form>
        ) : (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center gap-2 text-sm">
              <span className="min-w-0 break-all font-mono text-text">@{status.username}</span>
              <Badge variant={status.chatLinked ? "success" : "warning"}>
                {status.chatLinked ? "Chat vinculado" : "Falta vincular tu chat"}
              </Badge>
            </div>

            {!status.chatLinked &&
              (link ? (
                <div className="space-y-2 rounded-md border border-border bg-surface-2 p-3 text-sm">
                  <p className="text-text-2">
                    Abre el enlace en tu Telegram y toca <span className="font-mono">Iniciar</span>. Vence en 10 minutos.
                  </p>
                  <Button asChild className="w-full sm:w-auto">
                    <a href={link.url} target="_blank" rel="noopener noreferrer">
                      <ExternalLink /> Abrir @{status.username}
                    </a>
                  </Button>
                  <p className="break-all text-xs text-text-3">
                    O envíale al bot: <span className="select-all font-mono">/start {link.code}</span>
                  </p>
                  <p role="status" className="text-xs text-text-3">
                    Esperando a que se vincule…
                  </p>
                </div>
              ) : (
                <div className="space-y-2">
                  {expired ? (
                    <p role="status" className="text-xs text-warning">
                      El enlace venció sin vincularse. Genera uno nuevo.
                    </p>
                  ) : null}
                  <Button className="w-full sm:w-auto" onClick={createLink} disabled={busy}>
                    <Link2 /> Vincular mi chat
                  </Button>
                </div>
              ))}

            {error ? (
              <p role="alert" className="text-xs text-danger">
                No se pudo completar: {error}
              </p>
            ) : null}

            <div className="space-y-2 border-t border-border pt-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                {status.chatLinked && (
                  <Button size="sm" variant="outline" onClick={unlinkChat} disabled={busy}>
                    <Unlink /> Desvincular chat
                  </Button>
                )}
                <Button size="sm" variant="danger" onClick={disconnect} disabled={busy}>
                  Desconectar bot
                </Button>
              </div>
              <p className="text-xs text-text-3">Para cambiar de bot, desconéctalo y conecta el token del nuevo.</p>
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
