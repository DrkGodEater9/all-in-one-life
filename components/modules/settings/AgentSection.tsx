"use client";

import * as React from "react";
import { ExternalLink, Sparkles } from "lucide-react";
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
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Skeleton,
  toast,
} from "@/components/ui";
import { LLM_PROVIDERS, LLM_PROVIDER_IDS, type LlmProviderId } from "@/lib/agent/providers";
import { confirmAction } from "@/components/ui/confirm";
import { ErrorState } from "@/components/ui/error-state";

type Config =
  | { configured: false }
  | { configured: true; provider: LlmProviderId; model: string; keyHint: string };

function errorMessage(e: unknown) {
  return e instanceof ApiClientError ? e.message : "Inténtalo de nuevo";
}

/**
 * Modelo de IA del asistente: cada usuario elige proveedor y modelo y pega su
 * propia API key (se guarda cifrada y no se vuelve a mostrar).
 */
export function AgentSection() {
  const [config, setConfig] = React.useState<Config | null>(null);
  const [provider, setProvider] = React.useState<LlmProviderId>("gemini");
  const [model, setModel] = React.useState<string>(LLM_PROVIDERS.gemini.defaultModel);
  const [apiKey, setApiKey] = React.useState("");
  const [busy, setBusy] = React.useState(false);
  const [editing, setEditing] = React.useState(false);
  const [saveError, setSaveError] = React.useState<string | null>(null);

  const apply = (c: Config) => {
    setConfig(c);
    if (c.configured) {
      setProvider(c.provider);
      setModel(c.model);
    }
  };

  const [failed, setFailed] = React.useState(false);
  const load = () => {
    setFailed(false);
    api.get<Config>("/agent/config").then(apply).catch(() => setFailed(true));
  };

  React.useEffect(() => {
    load();
    // Solo al montar.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const sameProvider = config?.configured && config.provider === provider;
  const needsKey = !sameProvider;

  const changeProvider = (id: LlmProviderId) => {
    setProvider(id);
    setSaveError(null);
    setModel(config?.configured && config.provider === id ? config.model : LLM_PROVIDERS[id].defaultModel);
  };

  const cancel = () => {
    if (config) apply(config);
    setApiKey("");
    setSaveError(null);
    setEditing(false);
  };

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (needsKey && !apiKey.trim()) return;
    setBusy(true);
    setSaveError(null);
    try {
      const c = await api.put<Config>("/agent/config", {
        provider,
        model: model.trim(),
        ...(apiKey.trim() ? { apiKey: apiKey.trim() } : {}),
      });
      apply(c);
      setApiKey("");
      setEditing(false);
      toast({ title: "Modelo de IA guardado", description: `${LLM_PROVIDERS[provider].label} · ${model.trim()}` });
    } catch (err) {
      setSaveError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  async function remove() {
    if (!(await confirmAction({ title: "¿Quitar tu API key?", description: "El asistente dejará de responder hasta que pongas otra.", confirmLabel: "Quitar API key" }))) return;
    setBusy(true);
    try {
      await api.delete("/agent/config");
      setConfig({ configured: false });
      setApiKey("");
      setEditing(false);
    } catch (err) {
      toast({ variant: "destructive", title: "No se pudo quitar", description: errorMessage(err) });
    } finally {
      setBusy(false);
    }
  }

  const showForm = config !== null && (!config.configured || editing);

  return (
    <Card>
      <CardHeader>
        <CardTitle role="heading" aria-level={2} className="flex items-center gap-2">
          <Sparkles className="h-4 w-4" /> Modelo de IA
        </CardTitle>
        <CardDescription>
          Lo que hace responder a tu asistente en Telegram. Usas tu propia API key y el uso se cobra en tu cuenta del
          proveedor.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {failed ? (
          <ErrorState compact title="No se pudo cargar la configuración del modelo" onRetry={load} />
        ) : config === null ? (
          <Skeleton className="h-16 w-full" />
        ) : null}

        {!failed && config?.configured && !editing ? (
          <div className="space-y-3">
            <div className="space-y-1">
              <Badge variant="success">Configurado</Badge>
              <p className="text-sm text-text">
                {LLM_PROVIDERS[config.provider].label} · <span className="break-all font-mono">{config.model}</span>
              </p>
              <p className="text-xs text-text-3">API key terminada en {config.keyHint}</p>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <Button type="button" size="sm" variant="secondary" onClick={() => setEditing(true)}>
                Cambiar modelo o API key
              </Button>
              <Button type="button" size="sm" variant="danger" onClick={remove} disabled={busy}>
                Quitar API key
              </Button>
            </div>
          </div>
        ) : null}

        {!failed && showForm ? (
          <form onSubmit={save} className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="ai-provider">Proveedor</Label>
                <Select value={provider} onValueChange={(v) => changeProvider(v as LlmProviderId)}>
                  <SelectTrigger id="ai-provider">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {LLM_PROVIDER_IDS.map((id) => (
                      <SelectItem key={id} value={id}>
                        {LLM_PROVIDERS[id].label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="ai-model">Modelo</Label>
                <Input
                  id="ai-model"
                  value={model}
                  onChange={(e) => {
                    setModel(e.target.value);
                    setSaveError(null);
                  }}
                  className="font-mono"
                  spellCheck={false}
                />
                <p className="text-xs text-text-3">Puedes escribir cualquiera que ofrezca tu proveedor.</p>
              </div>
            </div>

            <div className="space-y-1.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <Label htmlFor="ai-key">{sameProvider ? "API key (opcional)" : "API key"}</Label>
                <a
                  href={LLM_PROVIDERS[provider].keyUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex min-h-6 items-center gap-1 text-xs text-accent hover:underline"
                >
                  Conseguir una API key <ExternalLink className="h-3 w-3" />
                </a>
              </div>
              <Input
                id="ai-key"
                type="password"
                autoComplete="off"
                spellCheck={false}
                value={apiKey}
                onChange={(e) => {
                  setApiKey(e.target.value);
                  setSaveError(null);
                }}
                placeholder={sameProvider ? "Déjala vacía para conservar la guardada" : "Pega tu API key"}
                aria-describedby="ai-key-help"
                className="font-mono"
              />
              <p id="ai-key-help" className="text-xs text-text-3">
                Se guarda cifrada y no se vuelve a mostrar. Al guardar se comprueba con el proveedor, sin gastar saldo.
              </p>
              {saveError ? (
                <p role="alert" className="text-xs text-danger">
                  No se pudo guardar: {saveError}
                </p>
              ) : null}
            </div>

            <div className="flex flex-col gap-2 sm:flex-row">
              <Button type="submit" disabled={busy || !model.trim() || (needsKey && !apiKey.trim())}>
                {busy ? "Comprobando…" : "Guardar modelo"}
              </Button>
              {config?.configured && (
                <Button type="button" variant="ghost" onClick={cancel} disabled={busy}>
                  Cancelar
                </Button>
              )}
            </div>
          </form>
        ) : null}
      </CardContent>
    </Card>
  );
}
