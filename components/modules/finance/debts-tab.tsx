"use client";

import * as React from "react";
import { ChevronDown, HandCoins, Plus } from "lucide-react";
import { api, ApiClientError } from "@/lib/api";
import { cn, formatMoney } from "@/lib/utils";
import {
  Button,
  Card,
  CardContent,
  EmptyState,
  Progress,
  Skeleton,
  toast,
} from "@/components/ui";
import { debtProgress, formatDateLabel, pendingOf } from "./finance-utils";
import { DebtDetailDialog } from "./debt-detail-dialog";
import type { Debt } from "./types";
import { ErrorState } from "@/components/ui/error-state";

export interface DebtsTabProps {
  reloadKey: number;
  onChanged: () => void;
  /** Abre el formulario de una deuda nueva. */
  onAdd?: () => void;
}

interface DebtSectionProps {
  title: string;
  debts: Debt[];
  total: number;
  open: boolean;
  onToggle: () => void;
  onSelect: (debt: Debt) => void;
  emptyText: string;
  tone: "success" | "danger";
}

function DebtSection({
  title,
  debts,
  total,
  open,
  onToggle,
  onSelect,
  emptyText,
  tone,
}: DebtSectionProps) {
  const [showSettled, setShowSettled] = React.useState(false);
  const pendingDebts = debts.filter((d) => !d.isSettled);
  const settled = debts.filter((d) => d.isSettled);

  return (
    <Card>
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={open}
        className="flex w-full items-center justify-between gap-3 rounded-t-lg px-4 py-3 text-left transition-colors hover:bg-surface-2"
      >
        <span className="flex items-center gap-2">
          <ChevronDown
            className={cn(
              "h-4 w-4 text-text-3 transition-transform duration-150",
              open ? "" : "-rotate-90"
            )}
          />
          <span className="text-sm font-medium text-text">{title}</span>
          <span className="font-mono text-xs tabular-nums text-text-3">
            {pendingDebts.length}
          </span>
        </span>
        <span
          className={cn(
            "font-mono text-lg font-semibold tabular-nums",
            tone === "success" ? "text-success" : "text-danger"
          )}
        >
          {formatMoney(total)}
        </span>
      </button>

      {open ? (
        <CardContent className="border-t border-border pb-2 pt-0">
          {pendingDebts.length === 0 ? (
            <p className="py-4 text-center text-xs text-text-3">{emptyText}</p>
          ) : (
            <DebtList debts={pendingDebts} onSelect={onSelect} />
          )}

          {settled.length > 0 ? (
            <div className="border-t border-border">
              <Button
                variant="ghost"
                size="sm"
                className="my-1 -ml-3"
                aria-expanded={showSettled}
                onClick={() => setShowSettled((v) => !v)}
              >
                {showSettled ? "Ocultar" : "Ver"} saldadas ({settled.length})
              </Button>
              {showSettled ? <DebtList debts={settled} onSelect={onSelect} /> : null}
            </div>
          ) : null}
        </CardContent>
      ) : null}
    </Card>
  );
}

function DebtList({ debts, onSelect }: { debts: Debt[]; onSelect: (debt: Debt) => void }) {
  return (
    <ul className="divide-y divide-border">
      {debts.map((debt) => (
        <li key={debt.id}>
          <button
            type="button"
            onClick={() => onSelect(debt)}
            className="w-full space-y-2 py-3 text-left transition-colors hover:bg-surface-2/40"
          >
            <span className="flex items-start justify-between gap-3">
              <span className="min-w-0">
                <span className="line-clamp-2 break-words text-sm text-text">{debt.person}</span>
                <span className="flex gap-1 text-xs text-text-2">
                  <span className="truncate">{debt.reason}</span>
                  <span className="shrink-0">· {formatDateLabel(debt.date)}</span>
                </span>
              </span>
              <span className="shrink-0 text-right">
                <span className="block font-mono text-sm tabular-nums text-text">
                  {formatMoney(debt.isSettled ? debt.amount : pendingOf(debt))}
                </span>
                {debt.isSettled ? (
                  <span className="block text-xs text-success">Saldada</span>
                ) : debt.amountPaid > 0 ? (
                  <span className="block font-mono text-[11px] tabular-nums text-text-3">
                    de {formatMoney(debt.amount)}
                  </span>
                ) : null}
              </span>
            </span>
            {!debt.isSettled && debt.amountPaid > 0 ? (
              <Progress value={debtProgress(debt)} aria-label="Parte ya pagada" />
            ) : null}
          </button>
        </li>
      ))}
    </ul>
  );
}

export function DebtsTab({ reloadKey, onChanged, onAdd }: DebtsTabProps) {
  const [debts, setDebts] = React.useState<Debt[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [failed, setFailed] = React.useState(false);
  const [attempt, setAttempt] = React.useState(0);
  const [selected, setSelected] = React.useState<Debt | null>(null);
  const [openSections, setOpenSections] = React.useState({
    they_owe_me: true,
    i_owe: true,
  });

  React.useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setFailed(false);

    api
      .get<Debt[]>("/finance/debts")
      .then((data) => {
        if (!cancelled) setDebts(data);
      })
      .catch((error: unknown) => {
        if (cancelled) return;
        setFailed(true);
        toast({
          variant: "destructive",
          title: "No se pudieron cargar las deudas",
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

  const theyOweMe = debts.filter((d) => d.direction === "they_owe_me");
  const iOwe = debts.filter((d) => d.direction === "i_owe");
  const sumPending = (list: Debt[]) =>
    Math.round(
      list.filter((d) => !d.isSettled).reduce((acc, d) => acc + pendingOf(d), 0) * 100
    ) / 100;

  if (loading && debts.length === 0) {
    return (
      <div className="space-y-3">
        <Skeleton className="h-16 w-full" />
        <Skeleton className="h-40 w-full" />
        <Skeleton className="h-40 w-full" />
      </div>
    );
  }

  if (failed && debts.length === 0) {
    return <ErrorState title="No se pudieron cargar las deudas" onRetry={() => setAttempt((n) => n + 1)} />;
  }

  if (debts.length === 0) {
    return (
      <EmptyState
        icon={HandCoins}
        title="Aún no hay deudas registradas"
        description="Anota lo que debes o te deben y ve abonando."
        action={
          onAdd ? (
            <Button variant="outline" size="sm" onClick={onAdd}>
              <Plus /> Nueva deuda
            </Button>
          ) : undefined
        }
      />
    );
  }

  return (
    <div className="space-y-3">
      <DebtSection
        title="Me deben"
        tone="success"
        debts={theyOweMe}
        total={sumPending(theyOweMe)}
        open={openSections.they_owe_me}
        onToggle={() =>
          setOpenSections((s) => ({ ...s, they_owe_me: !s.they_owe_me }))
        }
        onSelect={setSelected}
        emptyText="Nadie te debe nada"
      />

      <DebtSection
        title="Debo"
        tone="danger"
        debts={iOwe}
        total={sumPending(iOwe)}
        open={openSections.i_owe}
        onToggle={() => setOpenSections((s) => ({ ...s, i_owe: !s.i_owe }))}
        onSelect={setSelected}
        emptyText="No debes nada"
      />

      <DebtDetailDialog
        debt={selected}
        onOpenChange={(open) => {
          if (!open) setSelected(null);
        }}
        onPaid={() => {
          setSelected(null);
          onChanged();
        }}
      />
    </div>
  );
}
