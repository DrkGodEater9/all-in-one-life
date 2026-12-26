"use client";

import * as React from "react";
import { CreditCard, Download, MoreVertical, Plus, Trash2 } from "lucide-react";
import { api, ApiClientError } from "@/lib/api";
import { formatMoney } from "@/lib/utils";
import {
  Button,
  Card,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
  EmptyState,
  Progress,
  SectionHeader,
  Skeleton,
  Stat,
  toast,
} from "@/components/ui";
import { confirmAction } from "@/components/ui/confirm";
import { ErrorState } from "@/components/ui/error-state";
import { creditLineProgress } from "./finance-utils";
import { CreditLineDetailDialog } from "./credit-line-detail-dialog";
import type { CreditLine } from "./types";

export interface CreditLinesTabProps {
  reloadKey: number;
  onChanged: () => void;
  /** Abre el formulario de una línea nueva. */
  onAdd?: () => void;
}

export function CreditLinesTab({ reloadKey, onChanged, onAdd }: CreditLinesTabProps) {
  const [lines, setLines] = React.useState<CreditLine[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [failed, setFailed] = React.useState(false);
  const [selected, setSelected] = React.useState<number | null>(null);

  const load = React.useCallback(() => {
    setLoading(true);
    setFailed(false);
    api
      .get<CreditLine[]>("/finance/credit-lines")
      .then(setLines)
      .catch((error: unknown) => {
        setFailed(true);
        toast({
          variant: "destructive",
          title: "No se pudieron cargar las líneas de crédito",
          description: error instanceof ApiClientError ? error.message : "Inténtalo de nuevo",
        });
      })
      .finally(() => setLoading(false));
  }, []);

  React.useEffect(() => {
    load();
  }, [load, reloadKey]);

  async function deleteLine(line: CreditLine) {
    const ok = await confirmAction({
      title: `¿Eliminar la línea de crédito «${line.name}»?`,
      description: "Se borran también todos sus movimientos.",
      confirmLabel: "Eliminar línea",
    });
    if (!ok) return;
    try {
      await api.delete(`/finance/credit-lines/${line.id}`);
      toast({ title: "Línea de crédito eliminada" });
      load();
      onChanged();
    } catch (error) {
      toast({
        variant: "destructive",
        title: "No se pudo eliminar",
        description: error instanceof ApiClientError ? error.message : "Inténtalo de nuevo",
      });
    }
  }

  const addButton = onAdd ? (
    <Button variant="outline" size="sm" onClick={onAdd}>
      <Plus /> Nueva línea
    </Button>
  ) : undefined;

  let content: React.ReactNode;
  // Solo en la primera carga: recargar no desmonta las tarjetas ni el detalle abierto.
  if (loading && lines.length === 0) {
    content = (
      <div className="grid gap-3 sm:grid-cols-2 md:grid-cols-1 lg:grid-cols-2">
        <Skeleton className="h-32 w-full" />
        <Skeleton className="h-32 w-full" />
      </div>
    );
  } else if (failed && lines.length === 0) {
    content = <ErrorState title="No se pudieron cargar las líneas de crédito" onRetry={load} />;
  } else if (lines.length === 0) {
    content = (
      <EmptyState
        icon={CreditCard}
        title="Aún no hay líneas de crédito"
        description="Agrega una tarjeta o crédito para anotar retiros y pagos."
        action={addButton}
        className="py-8"
      />
    );
  } else {
    content = (
      <div className="grid gap-3 sm:grid-cols-2 md:grid-cols-1 lg:grid-cols-2">
        {lines.map((line) => (
          <CreditLineCard
            key={line.id}
            line={line}
            onOpen={() => setSelected(line.id)}
            onDelete={() => deleteLine(line)}
          />
        ))}
      </div>
    );
  }

  return (
    <div className="space-y-3">
      <SectionHeader title="Créditos" action={lines.length > 0 ? addButton : undefined} />
      {content}
      <CreditLineDetailDialog
        creditLineId={selected}
        onOpenChange={(open) => {
          if (!open) setSelected(null);
        }}
        onChanged={() => {
          load();
          onChanged();
        }}
      />
    </div>
  );
}

function CreditLineCard({
  line,
  onOpen,
  onDelete,
}: {
  line: CreditLine;
  onOpen: () => void;
  onDelete: () => void;
}) {
  // Una sola cifra grande: lo que se debe; si no se lleva, lo disponible.
  const main =
    line.owed !== null
      ? { label: "Debes", value: line.owed }
      : line.limit !== null
        ? { label: "Disponible", value: line.available ?? 0 }
        : { label: "Usado", value: line.used };

  return (
    <Card className="relative">
      <button type="button" onClick={onOpen} className="w-full space-y-3 rounded-lg p-4 text-left">
        <p className="line-clamp-2 break-words pr-10 text-sm font-medium text-text">{line.name}</p>
        <Stat
          label={main.label}
          value={formatMoney(main.value)}
          valueClassName="break-words text-2xl"
        />
        {line.limit !== null ? (
          <div className="space-y-1.5">
            <Progress value={creditLineProgress(line)} aria-label="Cupo usado" />
            <p className="font-mono text-[11px] tabular-nums text-text-3">
              {formatMoney(line.used)} usado de {formatMoney(line.limit)}
              {line.owed !== null ? ` · ${formatMoney(line.available ?? 0)} disponible` : null}
            </p>
          </div>
        ) : line.owed !== null ? (
          <p className="font-mono text-[11px] tabular-nums text-text-3">
            {formatMoney(line.used)} usado
          </p>
        ) : null}
      </button>

      <DropdownMenu modal={false}>
        <DropdownMenuTrigger asChild>
          <Button
            variant="ghost"
            size="icon-sm"
            className="absolute right-2 top-2"
            aria-label={`Opciones de ${line.name}`}
          >
            <MoreVertical />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          <DropdownMenuItem asChild>
            <a href={`/api/finance/credit-lines/${line.id}/export`}>
              <Download /> Exportar Excel
            </a>
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem onSelect={onDelete} className="text-danger">
            <Trash2 /> Eliminar línea
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </Card>
  );
}
