"use client";

import * as React from "react";
import { ChevronRight, Plus } from "lucide-react";
import { api, ApiClientError } from "@/lib/api";
import { cn, formatMoney } from "@/lib/utils";
import {
  Button,
  Card,
  SectionHeader,
  Skeleton,
  Stat,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
  toast,
} from "@/components/ui";
import { DebtsTab } from "./debts-tab";
import { AssetsTab } from "./assets-tab";
import { CreditLinesTab } from "./credit-lines-tab";
import { AddDebtDialog } from "./add-debt-dialog";
import { AssetDialog } from "./asset-dialog";
import { AddCreditLineDialog } from "./add-credit-line-dialog";
import { WalletDetailDialog, type WalletSource } from "./wallet-detail-dialog";
import type { Balance } from "./types";
import { TransactionDialog } from "./transaction-form";
import { useUrlTab } from "@/lib/use-url-tab";
import { ErrorState } from "@/components/ui/error-state";

type TabValue = "wallets" | "debts" | "assets";

const ADD_LABEL: Record<TabValue, string> = {
  wallets: "Registrar movimiento",
  debts: "Nueva deuda",
  assets: "Nuevo activo",
};

/**
 * Aquí solo se listan las tarjetas; filtros, gráficas y movimientos viven en el
 * detalle de cada billetera. Registrar un gasto, lo más frecuente, es la acción
 * principal de la pantalla y no exige abrir ninguna.
 */
const TABS = ["wallets", "debts", "assets"] as const;

export function FinanceClient() {
  const [tab, setTab] = useUrlTab<TabValue>(TABS, "wallets");
  const [balance, setBalance] = React.useState<Balance | null>(null);
  const [loadingBalance, setLoadingBalance] = React.useState(true);
  const [balanceFailed, setBalanceFailed] = React.useState(false);
  const [reloadKey, setReloadKey] = React.useState(0);
  const [selectedSource, setSelectedSource] = React.useState<WalletSource | null>(null);

  const [transactionDialog, setTransactionDialog] = React.useState(false);
  const [debtDialog, setDebtDialog] = React.useState(false);
  const [assetDialog, setAssetDialog] = React.useState(false);
  const [creditLineDialog, setCreditLineDialog] = React.useState(false);

  const reload = React.useCallback(() => setReloadKey((k) => k + 1), []);

  const loadBalance = React.useCallback(() => {
    setLoadingBalance(true);
    setBalanceFailed(false);
    return api
      .get<Balance>("/finance/balance")
      .then(setBalance)
      .catch((error: unknown) => {
        setBalanceFailed(true);
        toast({
          variant: "destructive",
          title: "No se pudo cargar el saldo",
          description: error instanceof ApiClientError ? error.message : "Inténtalo de nuevo",
        });
      })
      .finally(() => setLoadingBalance(false));
  }, []);

  React.useEffect(() => {
    loadBalance();
  }, [loadBalance, reloadKey]);

  // `selectedSource` es una foto fija tomada al hacer click en la tarjeta.
  // Sin este efecto, registrar una transacción dentro del modal actualizaba
  // la lista de movimientos (que se recarga sola) pero el "Saldo" grande y
  // la gráfica de evolución seguían mostrando el balance de ANTES de esa
  // transacción hasta cerrar y reabrir el modal — `onChanged` sí llama a
  // `loadBalance()`, pero nada volvía a leer ese balance fresco hacia
  // `selectedSource`. Aquí se resincroniza cada vez que `balance` cambia.
  React.useEffect(() => {
    if (!balance || !selectedSource) return;
    const fresh = balance.sources.find((s) => s.id === selectedSource.id);
    if (fresh && fresh.balance !== selectedSource.balance) {
      setSelectedSource(fresh);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [balance]);

  function openAddForActiveTab() {
    if (tab === "debts") setDebtDialog(true);
    else if (tab === "assets") setAssetDialog(true);
    else setTransactionDialog(true);
  }

  // Sin las billeteras cargadas no hay dónde registrar un movimiento.
  const addDisabled = tab === "wallets" && !balance;

  const daily = balance?.sources.find((s) => s.name === "daily");
  const savings = balance?.sources.find((s) => s.name === "savings");

  return (
    <div className="pb-24 md:pb-8">
      <Tabs value={tab} onValueChange={setTab}>
        <div className="flex items-center justify-between gap-3">
          <TabsList className="w-full [&>button]:flex-1 sm:w-auto sm:[&>button]:flex-none">
            <TabsTrigger value="wallets">Billeteras</TabsTrigger>
            <TabsTrigger value="debts">Deudas</TabsTrigger>
            <TabsTrigger value="assets">Activos</TabsTrigger>
          </TabsList>
          <Button
            onClick={openAddForActiveTab}
            disabled={addDisabled}
            className="hidden md:inline-flex"
          >
            <Plus /> {ADD_LABEL[tab]}
          </Button>
        </div>

        <TabsContent value="wallets" className="space-y-8">
          <div className="space-y-3">
            <SectionHeader
              title="Mi dinero"
              description={balance ? `${formatMoney(balance.total)} en total` : undefined}
            />
            {balanceFailed && !balance ? (
              <ErrorState title="No se pudo cargar tu saldo" onRetry={() => void loadBalance()} />
            ) : loadingBalance && !balance ? (
              <div className="grid gap-3 sm:grid-cols-2 md:grid-cols-1 lg:grid-cols-2">
                <Skeleton className="h-28 w-full" />
                <Skeleton className="h-28 w-full" />
              </div>
            ) : (
              <div className="grid gap-3 sm:grid-cols-2 md:grid-cols-1 lg:grid-cols-2">
                {[
                  { source: daily, label: "Diario" },
                  { source: savings, label: "Ahorros" },
                ].map(({ source, label }) => (
                  <Card key={label}>
                    <button
                      type="button"
                      disabled={!source}
                      onClick={() => source && setSelectedSource(source)}
                      className="w-full space-y-2 rounded-lg p-4 text-left disabled:opacity-50"
                    >
                      <span className="flex items-center justify-between gap-2">
                        <span className="text-sm font-medium text-text">{label}</span>
                        <span className="flex items-center gap-1 text-xs text-text-3">
                          Ver movimientos <ChevronRight className="h-4 w-4 shrink-0" aria-hidden />
                        </span>
                      </span>
                      <Stat
                        value={formatMoney(source?.balance ?? 0)}
                        valueClassName={cn(
                          "break-words text-3xl",
                          (source?.balance ?? 0) < 0 && "text-danger"
                        )}
                      />
                    </button>
                  </Card>
                ))}
              </div>
            )}
          </div>

          <CreditLinesTab
            reloadKey={reloadKey}
            onChanged={reload}
            onAdd={() => setCreditLineDialog(true)}
          />
        </TabsContent>

        <TabsContent value="debts">
          <DebtsTab reloadKey={reloadKey} onChanged={reload} onAdd={() => setDebtDialog(true)} />
        </TabsContent>

        <TabsContent value="assets">
          <AssetsTab reloadKey={reloadKey} onChanged={reload} onAdd={() => setAssetDialog(true)} />
        </TabsContent>
      </Tabs>

      {/* En celular, la acción de la pestaña queda al alcance del pulgar. */}
      <Button
        onClick={openAddForActiveTab}
        disabled={addDisabled}
        className="fixed bottom-[calc(5rem+env(safe-area-inset-bottom))] right-4 z-40 h-12 rounded-full px-5 md:hidden"
      >
        <Plus className="h-5 w-5" /> {ADD_LABEL[tab]}
      </Button>

      <TransactionDialog
        open={transactionDialog}
        onOpenChange={setTransactionDialog}
        sources={balance?.sources ?? []}
        onSaved={reload}
      />
      <WalletDetailDialog
        source={selectedSource}
        onOpenChange={(open) => {
          if (!open) setSelectedSource(null);
        }}
        onChanged={reload}
      />
      <AddDebtDialog
        open={debtDialog}
        onOpenChange={setDebtDialog}
        balance={balance}
        onCreated={reload}
      />
      <AssetDialog open={assetDialog} onOpenChange={setAssetDialog} onSaved={reload} />
      <AddCreditLineDialog
        open={creditLineDialog}
        onOpenChange={setCreditLineDialog}
        onCreated={reload}
      />
    </div>
  );
}
