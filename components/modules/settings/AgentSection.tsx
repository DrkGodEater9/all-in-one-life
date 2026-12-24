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
    setModel(config?.configured && config.provider === id ? config.model : LLM_PROVIDERS[id].defaultModel);
  };

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (needsKey && !apiKey.trim()) return;
    setBusy(true);
    try {
      const c = await api.put<Config>("/agent/config", {
        provider,
        model: model.trim(),
        ...(apiKey.trim() ? { apiKey: apiKey.trim() } : {}),
      });
      apply(c);
      setApiKey("");
      toast({ title: "Modelo de IA guardado", description: `${LLM_PROVIDERS[provider].label} · ${model.trim()}` });
    } catch (err) {
      toast({ variant: "destructive", title: "No se pudo guardar", description: errorMessage(err) });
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
    } catch (err) {
      toast({ variant: "destructive", title: "No se pudo quitar", description: errorMessage(err) });
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Sparkles className="h-4 w-4" /> Modelo de IA
        </CardTitle>
        <CardDescription>
          El cerebro de tu asistente en Telegram. Usa tu propia API key: el uso se cobra a tu
          cuenta del proveedor. Se guarda cifrada y no se vuelve a mostrar.
        </CardDescription>
      </CardHeader>
      <CardContent>
        {failed ? (
          <ErrorState compact title="No se pudo cargar la configuración del modelo" onRetry={load} />
        ) : config === null ? (
          <p className="text-sm text-text-3">Cargando…</p>
        ) : (
          <form onSubmit={save} className="space-y-4">
            {config.configured && (
              <div className="flex flex-wrap items-center gap-2 text-sm">
                <Badge variant="success">Configurado</Badge>
                <span className="text-text-2">
                  {LLM_PROVIDERS[config.provider].label} · {config.model} · key ••••{config.keyHint}
                </span>
              </div>
            )}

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
                  onChange={(e) => setModel(e.target.value)}
                  className="font-mono"
                  spellCheck={false}
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <Label htmlFor="ai-key">API key</Label>
                <a
                  href={LLM_PROVIDERS[provider].keyUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-xs text-accent hover:underline"
                >
                  Conseguir una key <ExternalLink className="h-3 w-3" />
                </a>
              </div>
              <Input
                id="ai-key"
                type="password"
                autoComplete="off"
                spellCheck={false}
                value={apiKey}
                onChange={(e) => setApiKey(e.target.value)}
                placeholder={sameProvider ? "Déjala vacía para conservar la guardada" : "Pega tu API key"}
                className="font-mono"
              />
            </div>

            <div className="flex flex-wrap gap-2">
              <Button type="submit" disabled={busy || !model.trim() || (needsKey && !apiKey.trim())}>
                {busy ? "Comprobando…" : "Guardar"}
              </Button>
              {config.configured && (
                <Button type="button" variant="danger" onClick={remove} disabled={busy}>
                  Quitar key
                </Button>
              )}
            </div>
            <p className="text-xs text-text-3">
              Al guardar se comprueba la key con el proveedor, sin gastar saldo. Puedes escribir
              cualquier modelo que ofrezca tu proveedor.
            </p>
          </form>
        )}
      </CardContent>
    </Card>
  );
}
