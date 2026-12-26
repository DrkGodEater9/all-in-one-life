"use client";

import * as React from "react";
import { Boxes, MoreVertical, Pencil, Plus, Trash2 } from "lucide-react";
import { api, ApiClientError } from "@/lib/api";
import { formatMoney, formatNumber } from "@/lib/utils";
import {
  Button,
  Card,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
  EmptyState,
  Skeleton,
  Stat,
  toast,
} from "@/components/ui";
import { AssetDialog } from "./asset-dialog";
import type { Asset } from "./types";
import { confirmAction } from "@/components/ui/confirm";
import { ErrorState } from "@/components/ui/error-state";

export interface AssetsTabProps {
  reloadKey: number;
  onChanged: () => void;
  /** Abre el formulario de un activo nuevo. */
  onAdd?: () => void;
}

/** Formatea la cantidad quitando decimales inútiles (Decimal(12,4)). */
function quantityLabel(asset: Asset) {
  const decimals = Number.isInteger(asset.quantity) ? 0 : 2;
  const value = formatNumber(asset.quantity, decimals);
  return asset.unit ? `${value} ${asset.unit}` : value;
}

export function AssetsTab({ reloadKey, onChanged, onAdd }: AssetsTabProps) {
  const [assets, setAssets] = React.useState<Asset[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [failed, setFailed] = React.useState(false);
  const [attempt, setAttempt] = React.useState(0);
  const [editing, setEditing] = React.useState<Asset | null>(null);
  const [deletingId, setDeletingId] = React.useState<number | null>(null);

  React.useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setFailed(false);

    api
      .get<Asset[]>("/finance/assets")
      .then((data) => {
        if (!cancelled) setAssets(data);
      })
      .catch((error: unknown) => {
        if (cancelled) return;
        setFailed(true);
        toast({
          variant: "destructive",
          title: "No se pudieron cargar los activos",
          description:
            error instanceof ApiClientError ? error.message : "Inténtalo de nuevo",
        });
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [reloadKey, attempt]);

  async function handleDelete(asset: Asset) {
    if (!(await confirmAction({ title: `¿Eliminar «${asset.title}»?`, description: "Se quita de tus activos. No se puede deshacer.", confirmLabel: "Eliminar activo" }))) return;
    setDeletingId(asset.id);
    try {
      await api.delete(`/finance/assets/${asset.id}`);
      toast({ title: "Activo eliminado" });
      onChanged();
    } catch (error) {
      toast({
        variant: "destructive",
        title: "No se pudo eliminar",
        description:
          error instanceof ApiClientError ? error.message : "Inténtalo de nuevo",
      });
    } finally {
      setDeletingId(null);
    }
  }

  // El total estimado solo se muestra si TODOS los activos tienen precio.
  const unpriced = assets.filter((a) => a.priceEach == null).length;
  const allPriced = assets.length > 0 && unpriced === 0;
  const estimatedTotal = allPriced
    ? Math.round(
        assets.reduce((acc, a) => acc + a.quantity * (a.priceEach ?? 0), 0) * 100
      ) / 100
    : null;

  if (loading && assets.length === 0) {
    return (
      <div className="space-y-2">
        {[0, 1, 2].map((i) => (
          <Skeleton key={i} className="h-16 w-full" />
        ))}
      </div>
    );
  }

  if (failed && assets.length === 0) {
    return <ErrorState title="No se pudieron cargar los activos" onRetry={() => setAttempt((n) => n + 1)} />;
  }

  if (assets.length === 0) {
    return (
      <EmptyState
        icon={Boxes}
        title="Aún no hay activos"
        description="Anota lo que tienes y cuánto vale."
        action={
          onAdd ? (
            <Button variant="outline" size="sm" onClick={onAdd}>
              <Plus /> Nuevo activo
            </Button>
          ) : undefined
        }
      />
    );
  }

  return (
    <div className="space-y-3">
      {estimatedTotal !== null ? (
        <Stat
          label="Valor estimado de tus activos"
          value={formatMoney(estimatedTotal)}
          valueClassName="break-words text-3xl"
        />
      ) : (
        <p className="text-xs text-text-2">
          Falta el precio de {unpriced === 1 ? "1 activo" : `${unpriced} activos`} para ver el valor
          total.
        </p>
      )}

      <Card>
        <ul className="divide-y divide-border">
          {assets.map((asset) => (
            <li key={asset.id} className="flex items-center gap-1 pr-2">
              <button
                type="button"
                onClick={() => setEditing(asset)}
                className="flex min-w-0 flex-1 items-start justify-between gap-3 py-3 pl-4 text-left"
              >
                <span className="min-w-0">
                  <span className="line-clamp-2 break-words text-sm text-text">{asset.title}</span>
                  <span className="block font-mono text-xs tabular-nums text-text-2">
                    {quantityLabel(asset)}
                    {asset.priceEach != null ? (
                      <>
                        {" · "}
                        <span className="whitespace-nowrap">{formatMoney(asset.priceEach)} c/u</span>
                      </>
                    ) : null}
                  </span>
                  {asset.notes ? (
                    <span className="block truncate text-xs text-text-3">{asset.notes}</span>
                  ) : null}
                </span>
                {asset.priceEach != null ? (
                  <span className="shrink-0 font-mono text-sm tabular-nums text-text">
                    {formatMoney(asset.quantity * asset.priceEach)}
                  </span>
                ) : (
                  <span className="shrink-0 text-xs text-text-3">Sin precio</span>
                )}
              </button>

              <DropdownMenu modal={false}>
                <DropdownMenuTrigger asChild>
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    className="shrink-0"
                    aria-label={`Opciones de ${asset.title}`}
                    disabled={deletingId === asset.id}
                  >
                    <MoreVertical />
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end">
                  <DropdownMenuItem onSelect={() => setEditing(asset)}>
                    <Pencil /> Editar
                  </DropdownMenuItem>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem onSelect={() => handleDelete(asset)} className="text-danger">
                    <Trash2 /> Eliminar
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            </li>
          ))}
        </ul>
      </Card>

      <AssetDialog
        open={editing !== null}
        asset={editing}
        onOpenChange={(open) => {
          if (!open) setEditing(null);
        }}
        onSaved={() => {
          setEditing(null);
          onChanged();
        }}
      />
    </div>
  );
}
