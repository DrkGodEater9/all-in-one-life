"use client";

import * as React from "react";
import { Wallet } from "lucide-react";
import { api, ApiClientError } from "@/lib/api";
import { cn, formatMoney } from "@/lib/utils";
import { Stat } from "@/components/ui";
import type { Balance } from "@/components/modules/finance/types";
import { WidgetError, WidgetShell, WidgetSkeleton } from "./widget-shell";

type State =
  | { status: "loading" }
  | { status: "error"; message: string }
  | { status: "ready"; data: Balance };

/** Saldo: el diario es la cifra principal; los ahorros, de apoyo. */
export function BalanceWidget() {
  const [state, setState] = React.useState<State>({ status: "loading" });

  React.useEffect(() => {
    let cancelled = false;

    api
      .get<Balance>("/finance/balance")
      .then((data) => {
        if (!cancelled) setState({ status: "ready", data });
      })
      .catch((error: unknown) => {
        if (cancelled) return;
        setState({
          status: "error",
          message: error instanceof ApiClientError ? error.message : "No se pudo cargar el saldo",
        });
      });

    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <WidgetShell href="/finance" title="Saldo" icon={Wallet}>
      {state.status === "loading" && <WidgetSkeleton />}
      {state.status === "error" && <WidgetError message={state.message} />}
      {state.status === "ready" && (
        <div className="space-y-3 [container-type:inline-size]">
          <Stat
            label="Diario"
            value={formatMoney(state.data.daily)}
            valueClassName={cn("text-[clamp(1.125rem,9cqw,1.875rem)]", state.data.daily < 0 && "text-danger")}
          />
          <p className="flex flex-wrap items-baseline justify-between gap-x-2 border-t border-border pt-2 text-sm">
            <span className="text-text-3">Ahorros</span>
            <span className="font-mono tabular-nums text-text-2">{formatMoney(state.data.savings)}</span>
          </p>
        </div>
      )}
    </WidgetShell>
  );
}
