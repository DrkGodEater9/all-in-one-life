"use client";

import * as React from "react";
import dynamic from "next/dynamic";
import { ChevronDown, Download, Plus, Receipt, SlidersHorizontal, X } from "lucide-react";
import { api, ApiClientError, qs } from "@/lib/api";
import { cn, formatMoney } from "@/lib/utils";
import {
  Button,
  Dialog,
  DialogBody,
  DialogContent,
  DialogHeader,
  DialogTitle,
  EmptyState,
  Input,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Skeleton,
  Stat,
  toast,
} from "@/components/ui";
import { confirmAction } from "@/components/ui/confirm";
import { ErrorState } from "@/components/ui/error-state";
import { FINANCE_CATEGORIES } from "./constants";
import { Segmented } from "./segmented";
import { DETAIL_DIALOG, Field } from "./field";
import {
  currentMonthKey,
  dateKeyMonthsAgo,
  formatDateLabel,
  formatMonthLabel,
  signedMoney,
  sourceLabel,
} from "./finance-utils";
import { buildSingleSourceSeries } from "./chart-data";
import { TransactionForm } from "./transaction-form";
import { TransactionList } from "./transaction-list";
import type { MonthlySummary, Transaction } from "./types";

// recharts pesa ~100 kB y solo hace falta cuando se abren las gráficas.
// Cargándolo con `dynamic` sale del bundle inicial de /finance.
const SingleBalanceChart = dynamic(
  () => import("./balance-chart").then((m) => m.SingleBalanceChart),
  { ssr: false, loading: () => <Skeleton className="h-40 w-full" /> }
);
const ExpenseDonut = dynamic(
  () => import("./expense-donut").then((m) => m.ExpenseDonut),
  { ssr: false, loading: () => <Skeleton className="h-40 w-full" /> }
);

/** Forma de `balance.sources`, sin `createdAt` (no hace falta aquí). */
export interface WalletSource {
  id: number;
  name: string;
  balance: number;
}

type LocalFilters = {
  type: "all" | "expense" | "income";
  category: string;
  from: string;
  to: string;
};

const EMPTY_FILTERS: LocalFilters = { type: "all", category: "all", from: "", to: "" };

type WalletData = {
  list: Transaction[];
  summary: MonthlySummary;
  history: Transaction[];
};

export interface WalletDetailDialogProps {
  source: WalletSource | null;
  onOpenChange: (open: boolean) => void;
  onChanged: () => void;
}

/**
 * Detalle de UNA billetera. En orden de uso: saldo, registrar, movimientos
 * (con filtros) y, plegadas, las gráficas.
 */
export function WalletDetailDialog({ source, onOpenChange, onChanged }: WalletDetailDialogProps) {
  return (
    <Dialog open={source !== null} onOpenChange={onOpenChange}>
      <DialogContent className={cn("max-w-2xl", DETAIL_DIALOG)} aria-describedby={undefined}>
        {source ? <WalletDetail key={source.id} source={source} onChanged={onChanged} /> : null}
      </DialogContent>
    </Dialog>
  );
}

function WalletDetail({ source, onChanged }: { source: WalletSource; onChanged: () => void }) {
  const [filters, setFilters] = React.useState<LocalFilters>(EMPTY_FILTERS);
  const [data, setData] = React.useState<WalletData | null>(null);
  const [failed, setFailed] = React.useState(false);
  const [deletingId, setDeletingId] = React.useState<number | null>(null);
  const [adding, setAdding] = React.useState(false);
  const [showFilters, setShowFilters] = React.useState(false);
  const [showCharts, setShowCharts] = React.useState(false);
  const request = React.useRef(0);

  const sourceId = source.id;
  const month = currentMonthKey();

  const query = qs({
    sourceId,
    type: filters.type === "all" ? undefined : filters.type,
    category: filters.category === "all" ? undefined : filters.category,
    from: filters.from || undefined,
    to: filters.to || undefined,
  });

  const load = React.useCallback(() => {
    const current = ++request.current;
    setFailed(false);
    Promise.all([
      api.get<Transaction[]>(`/finance/transactions${query}`),
      api.get<MonthlySummary>(`/finance/summary/monthly${qs({ month, sourceId })}`),
      api.get<Transaction[]>(
        `/finance/transactions${qs({ sourceId, from: dateKeyMonthsAgo(6) })}`
      ),
    ])
      .then(([list, summary, history]) => {
        if (current === request.current) setData({ list, summary, history });
      })
      .catch((error: unknown) => {
        if (current !== request.current) return;
        setData(null);
        setFailed(true);
        toast({
          variant: "destructive",
          title: "No se pudieron cargar los movimientos",
          description: error instanceof ApiClientError ? error.message : "Inténtalo de nuevo",
        });
      });
  }, [sourceId, query, month]);

  React.useEffect(() => {
    load();
  }, [load]);

  const series = React.useMemo(
    () => (data ? buildSingleSourceSeries(data.history, source.balance, source.id) : []),
    [data, source]
  );

  async function handleDelete(transaction: Transaction) {
    const kind = transaction.type === "income" ? "ingreso" : "gasto";
    const ok = await confirmAction({
      title: `¿Eliminar el ${kind} de ${transaction.category} del ${formatDateLabel(transaction.date)}?`,
      description: `${signedMoney(transaction.type, transaction.amount)}. El saldo se revierte.`,
      confirmLabel: `Eliminar ${kind}`,
    });
    if (!ok) return;
    setDeletingId(transaction.id);
    try {
      await api.delete(`/finance/transactions/${transaction.id}`);
      toast({ title: "Movimiento eliminado", description: "El saldo se revirtió." });
      load();
      onChanged();
    } catch (error) {
      toast({
        variant: "destructive",
        title: "No se pudo eliminar",
        description: error instanceof ApiClientError ? error.message : "Inténtalo de nuevo",
      });
    } finally {
      setDeletingId(null);
    }
  }

  const set = (patch: Partial<LocalFilters>) => setFilters((f) => ({ ...f, ...patch }));

  // Chips de lo que está filtrado (el tipo ya se ve en el propio selector).
  const chips = [
    filters.category !== "all"
      ? { label: filters.category, clear: () => set({ category: "all" }) }
      : null,
    filters.from
      ? { label: `desde ${formatDateLabel(filters.from)}`, clear: () => set({ from: "" }) }
      : null,
    filters.to
      ? { label: `hasta ${formatDateLabel(filters.to)}`, clear: () => set({ to: "" }) }
      : null,
  ].filter((chip): chip is { label: string; clear: () => void } => chip !== null);
  const hasFilters = filters.type !== "all" || chips.length > 0;

  return (
    <>
      <DialogHeader>
        <DialogTitle>{sourceLabel(source.name)}</DialogTitle>
      </DialogHeader>

      <DialogBody className="space-y-5">
        <div className="space-y-3">
          <Stat label="Saldo" value={formatMoney(source.balance)} valueClassName="break-words" />
          {adding ? (
            <div className="space-y-3 rounded-lg border border-border p-3">
              <div className="flex items-center justify-between gap-2">
                <p className="text-sm font-medium text-text">Nuevo movimiento</p>
                <Button variant="ghost" size="sm" onClick={() => setAdding(false)}>
                  Cerrar
                </Button>
              </div>
              <TransactionForm
                sources={[source]}
                onSaved={() => {
                  load();
                  onChanged();
                }}
              />
            </div>
          ) : (
            <Button className="h-11 w-full sm:w-auto" onClick={() => setAdding(true)}>
              <Plus /> Registrar movimiento
            </Button>
          )}
        </div>

        {/* ── Movimientos ─────────────────────────── */}
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm font-medium text-text">
              Movimientos
              {data ? (
                <span className="ml-2 font-mono text-xs tabular-nums text-text-3" role="status">
                  {data.list.length}
                </span>
              ) : null}
            </h2>
            <Button asChild variant="ghost" size="sm">
              <a href={`/api/finance/export/xlsx${query}`}>
                <Download /> {hasFilters ? "Exportar filtrados (Excel)" : "Exportar Excel"}
              </a>
            </Button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Segmented
              size="sm"
              aria-label="Tipo"
              value={filters.type}
              onChange={(type) => set({ type })}
              options={[
                { value: "all", label: "Todo" },
                { value: "expense", label: "Gastos" },
                { value: "income", label: "Ingresos" },
              ]}
            />
            <Button
              variant="outline"
              size="sm"
              aria-expanded={showFilters}
              onClick={() => setShowFilters((v) => !v)}
            >
              <SlidersHorizontal /> Filtros{chips.length ? ` (${chips.length})` : ""}
            </Button>
          </div>

          {showFilters ? (
            <div className="grid grid-cols-2 gap-3 rounded-lg border border-border p-3 sm:grid-cols-3">
              <div className="col-span-2 sm:col-span-1">
                <Field id="wallet-category" label="Categoría">
                  <Select value={filters.category} onValueChange={(category) => set({ category })}>
                    <SelectTrigger id="wallet-category" className="capitalize">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">Todas</SelectItem>
                      {FINANCE_CATEGORIES.map((category) => (
                        <SelectItem key={category} value={category}>
                          <span className="capitalize">{category}</span>
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </Field>
              </div>
              <Field id="wallet-from" label="Desde">
                <Input
                  id="wallet-from"
                  type="date"
                  value={filters.from}
                  onChange={(e) => set({ from: e.target.value })}
                />
              </Field>
              <Field id="wallet-to" label="Hasta">
                <Input
                  id="wallet-to"
                  type="date"
                  value={filters.to}
                  onChange={(e) => set({ to: e.target.value })}
                />
              </Field>
            </div>
          ) : null}

          {hasFilters ? (
            <div className="flex flex-wrap items-center gap-2">
              {chips.map((chip) => (
                <button
                  key={chip.label}
                  type="button"
                  onClick={chip.clear}
                  aria-label={`Quitar filtro ${chip.label}`}
                  className="tap-target inline-flex items-center gap-1 rounded-full border border-border px-2.5 py-1 text-xs text-text-2 hover:bg-surface-2"
                >
                  {chip.label} <X className="h-3 w-3" />
                </button>
              ))}
              <Button variant="link" size="sm" onClick={() => setFilters(EMPTY_FILTERS)}>
                Limpiar filtros
              </Button>
            </div>
          ) : null}

          {failed ? (
            <ErrorState title="No se pudieron cargar los movimientos" onRetry={load} />
          ) : !data ? (
            <div className="space-y-2">
              {[0, 1, 2].map((i) => (
                <Skeleton key={i} className="h-12 w-full" />
              ))}
            </div>
          ) : data.list.length === 0 ? (
            <EmptyState
              icon={Receipt}
              title={hasFilters ? "Ningún movimiento con esos filtros" : "Aún no hay movimientos"}
              description={
                hasFilters
                  ? "Quita algún filtro o amplía las fechas."
                  : "Aquí verás tus gastos e ingresos."
              }
              action={
                hasFilters ? (
                  <Button variant="outline" size="sm" onClick={() => setFilters(EMPTY_FILTERS)}>
                    Limpiar filtros
                  </Button>
                ) : undefined
              }
              className="py-8"
            />
          ) : (
            <TransactionList
              transactions={data.list}
              deletingId={deletingId}
              onDelete={handleDelete}
            />
          )}
        </div>

        {/* ── Gráficas, a demanda ─────────────────── */}
        {data ? (
          <div className="border-t border-border pt-3">
            <button
              type="button"
              aria-expanded={showCharts}
              onClick={() => setShowCharts((v) => !v)}
              className="flex w-full items-center justify-between gap-3 py-1 text-left"
            >
              <span>
                <span className="block text-sm font-medium text-text">Gráficas</span>
                <span className="block text-xs text-text-2">
                  Gastado en {formatMonthLabel(month)}: {formatMoney(data.summary.expense)}
                </span>
              </span>
              <ChevronDown
                className={cn("h-4 w-4 shrink-0 text-text-3", showCharts && "rotate-180")}
              />
            </button>
            {showCharts ? (
              <div className="mt-3 space-y-6">
                <section className="space-y-2">
                  <h3 className="text-xs font-medium text-text-2">Gastos del mes por categoría</h3>
                  <ExpenseDonut data={data.summary.byCategory} total={data.summary.expense} />
                </section>
                <section className="space-y-2">
                  <h3 className="text-xs font-medium text-text-2">
                    Saldo en los últimos 6 meses
                  </h3>
                  <SingleBalanceChart data={series} />
                </section>
              </div>
            ) : null}
          </div>
        ) : null}
      </DialogBody>
    </>
  );
}
