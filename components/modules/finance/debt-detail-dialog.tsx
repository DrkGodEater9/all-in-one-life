"use client";

import * as React from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { api, ApiClientError } from "@/lib/api";
import { formatMoney, toDateKey } from "@/lib/utils";
import {
  Button,
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  Input,
  Progress,
  Skeleton,
  Stat,
  toast,
} from "@/components/ui";
import { decimalField, numberText } from "./form-fields";
import { Field, fieldProps } from "./field";
import { ErrorState } from "@/components/ui/error-state";
import { debtProgress, formatDateLabel, pendingOf, sourceLabel } from "./finance-utils";
import type { Debt, DebtPayment } from "./types";

const schema = z.object({
  amount: numberText({ label: "el monto" }),
  date: z.string().min(1, "Indica la fecha"),
});

type Values = z.infer<typeof schema>;

export interface DebtDetailDialogProps {
  debt: Debt | null;
  onOpenChange: (open: boolean) => void;
  onPaid: () => void;
}

export function DebtDetailDialog({ debt, onOpenChange, onPaid }: DebtDetailDialogProps) {
  const [payments, setPayments] = React.useState<DebtPayment[]>([]);
  const [loading, setLoading] = React.useState(false);
  const [failed, setFailed] = React.useState(false);
  const [attempt, setAttempt] = React.useState(0);

  const form = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: { amount: "", date: toDateKey() },
  });
  const { errors, isSubmitting } = form.formState;

  const debtId = debt?.id ?? null;
  const pending = debt ? pendingOf(debt) : 0;
  const progress = debt ? debtProgress(debt) : 0;

  React.useEffect(() => {
    if (debtId === null) return;
    let cancelled = false;
    setLoading(true);
    setFailed(false);
    setPayments([]);

    api
      .get<DebtPayment[]>(`/finance/debts/${debtId}/payments`)
      .then((data) => {
        if (!cancelled) setPayments(data);
      })
      .catch((error: unknown) => {
        if (cancelled) return;
        setFailed(true);
        toast({
          variant: "destructive",
          title: "No se pudo cargar el historial",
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
  }, [debtId, attempt]);

  React.useEffect(() => {
    if (debtId !== null) form.reset({ amount: "", date: toDateKey() });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [debtId]);

  async function onSubmit(values: Values) {
    if (!debt) return;
    if (Number(values.amount) > pending) {
      form.setError("amount", { message: `No puede superar lo pendiente (${formatMoney(pending)})` });
      return;
    }
    try {
      await api.post(`/finance/debts/${debt.id}/pay`, {
        amount: Number(values.amount),
        date: values.date,
      });
      toast({ title: "Pago registrado" });
      onOpenChange(false);
      onPaid();
    } catch (error) {
      toast({
        variant: "destructive",
        title: "No se pudo registrar el pago",
        description:
          error instanceof ApiClientError ? error.message : "Inténtalo de nuevo",
      });
    }
  }

  return (
    <Dialog open={debt !== null} onOpenChange={onOpenChange}>
      <DialogContent>
        {debt ? (
          <>
            <DialogHeader>
              <DialogTitle className="break-words">{debt.person}</DialogTitle>
              <DialogDescription>
                {debt.direction === "i_owe" ? "Le debes" : "Te debe"} · {debt.reason}
              </DialogDescription>
            </DialogHeader>

            <DialogBody className="space-y-5">
              <div className="space-y-2">
                <Stat
                  label={debt.isSettled ? "Saldada" : "Pendiente"}
                  value={formatMoney(debt.isSettled ? debt.amount : pending)}
                  valueClassName="break-words"
                />
                <Progress
                  value={progress}
                  aria-label="Parte ya pagada"
                  indicatorClassName={debt.isSettled ? "bg-success" : undefined}
                />
                <p className="text-xs text-text-2">
                  <span className="font-mono tabular-nums">
                    {formatMoney(debt.amountPaid)} pagado de {formatMoney(debt.amount)}
                  </span>
                  {" · "}
                  {sourceLabel(debt.source.name)} · {formatDateLabel(debt.date)}
                </p>
              </div>

              {debt.isSettled ? null : (
                <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-3" noValidate>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <Field id="pay-amount" label="Monto del pago" error={errors.amount?.message}>
                      <Input
                        {...fieldProps("pay-amount", errors.amount?.message)}
                        placeholder="0"
                        className="font-mono tabular-nums"
                        {...decimalField(form.register("amount"))}
                      />
                    </Field>
                    <Field id="pay-date" label="Fecha" error={errors.date?.message}>
                      <Input
                        {...fieldProps("pay-date", errors.date?.message)}
                        type="date"
                        {...form.register("date")}
                      />
                    </Field>
                  </div>
                  <Button type="submit" disabled={isSubmitting} className="w-full">
                    {isSubmitting ? "Guardando…" : "Registrar pago"}
                  </Button>
                  <p className="text-xs text-text-3">No cambia el saldo de tus billeteras.</p>
                </form>
              )}

              <div className="space-y-1 border-t border-border pt-3">
                <h3 className="text-sm font-medium text-text">Pagos</h3>
                {failed ? (
                  <ErrorState
                    compact
                    title="No se pudo cargar el historial"
                    onRetry={() => setAttempt((n) => n + 1)}
                  />
                ) : loading ? (
                  <div className="space-y-2">
                    <Skeleton className="h-8 w-full" />
                    <Skeleton className="h-8 w-full" />
                  </div>
                ) : payments.length === 0 ? (
                  <p className="py-2 text-xs text-text-3">Todavía no hay pagos registrados.</p>
                ) : (
                  <ul className="divide-y divide-border">
                    {payments.map((payment) => (
                      <li key={payment.id} className="flex items-center justify-between py-2 text-sm">
                        <span className="text-text-2">{formatDateLabel(payment.date)}</span>
                        <span className="font-mono tabular-nums text-text">
                          {formatMoney(payment.amount)}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </DialogBody>
          </>
        ) : null}
      </DialogContent>
    </Dialog>
  );
}
