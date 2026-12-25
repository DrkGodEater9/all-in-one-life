"use client";

import * as React from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Download, Pencil, Trash2 } from "lucide-react";
import { api, ApiClientError } from "@/lib/api";
import { cn, formatMoney, toDateKey } from "@/lib/utils";
import {
  Button,
  Dialog,
  DialogBody,
  DialogContent,
  DialogHeader,
  DialogTitle,
  Input,
  Progress,
  Skeleton,
  Stat,
  toast,
} from "@/components/ui";
import { confirmAction } from "@/components/ui/confirm";
import { ErrorState } from "@/components/ui/error-state";
import { decimalField, numberText } from "./form-fields";
import { Segmented } from "./segmented";
import { EditCreditLineForm } from "./credit-line-form";
import { DETAIL_DIALOG, Field, fieldProps } from "./field";
import { creditLineProgress, formatDateLabel } from "./finance-utils";
import type { CreditLineDetail, CreditMovement } from "./types";

const schema = z.object({
  type: z.enum(["withdrawal", "payment"]),
  amount: numberText({ label: "el monto" }),
  date: z.string().min(1, "Indica la fecha"),
  notes: z.string().max(500).optional(),
});

type Values = z.infer<typeof schema>;

export interface CreditLineDetailDialogProps {
  creditLineId: number | null;
  onOpenChange: (open: boolean) => void;
  onChanged: () => void;
}

export function CreditLineDetailDialog({
  creditLineId,
  onOpenChange,
  onChanged,
}: CreditLineDetailDialogProps) {
  return (
    <Dialog open={creditLineId !== null} onOpenChange={onOpenChange}>
      <DialogContent className={DETAIL_DIALOG} aria-describedby={undefined}>
        {creditLineId !== null ? (
          <CreditLineDetailBody key={creditLineId} creditLineId={creditLineId} onChanged={onChanged} />
        ) : null}
      </DialogContent>
    </Dialog>
  );
}

function CreditLineDetailBody({
  creditLineId,
  onChanged,
}: {
  creditLineId: number;
  onChanged: () => void;
}) {
  const [line, setLine] = React.useState<CreditLineDetail | null>(null);
  const [failed, setFailed] = React.useState(false);
  const [editing, setEditing] = React.useState(false);

  const load = React.useCallback(() => {
    setFailed(false);
    api
      .get<CreditLineDetail>(`/finance/credit-lines/${creditLineId}`)
      .then(setLine)
      .catch((error: unknown) => {
        setFailed(true);
        toast({
          variant: "destructive",
          title: "No se pudo cargar la línea de crédito",
          description: error instanceof ApiClientError ? error.message : "Inténtalo de nuevo",
        });
      });
  }, [creditLineId]);

  React.useEffect(() => {
    load();
  }, [load]);

  function refresh() {
    load();
    onChanged();
  }

  async function deleteMovement(movement: CreditMovement) {
    const kind = movement.type === "withdrawal" ? "retiro" : "pago";
    const ok = await confirmAction({
      title: `¿Eliminar el ${kind} de ${formatMoney(movement.amount)} del ${formatDateLabel(movement.date)}?`,
      description: "Se quita del historial de la línea de crédito.",
      confirmLabel: `Eliminar ${kind}`,
    });
    if (!ok) return;
    try {
      await api.delete(`/finance/credit-lines/${creditLineId}/movements/${movement.id}`);
      toast({ title: "Movimiento eliminado" });
      refresh();
    } catch (error) {
      toast({
        variant: "destructive",
        title: "No se pudo eliminar",
        description: error instanceof ApiClientError ? error.message : "Inténtalo de nuevo",
      });
    }
  }

  if (!line) {
    return (
      <>
        <DialogHeader>
          <DialogTitle>Línea de crédito</DialogTitle>
        </DialogHeader>
        <DialogBody className="space-y-3">
          {failed ? (
            <ErrorState title="No se pudo cargar la línea de crédito" onRetry={load} />
          ) : (
            <>
              <Skeleton className="h-8 w-2/3" />
              <Skeleton className="h-20 w-full" />
            </>
          )}
        </DialogBody>
      </>
    );
  }

  if (editing) {
    return (
      <>
        <DialogHeader>
          <DialogTitle className="break-words">Editar {line.name}</DialogTitle>
        </DialogHeader>
        <DialogBody>
          <EditCreditLineForm
            line={line}
            onCancel={() => setEditing(false)}
            onSaved={() => {
              setEditing(false);
              refresh();
            }}
          />
        </DialogBody>
      </>
    );
  }

  // Lo más importante primero: lo que se debe; si no se lleva, lo disponible.
  const main =
    line.owed !== null
      ? { label: "Debes", value: line.owed }
      : line.limit !== null
        ? { label: "Disponible", value: line.available ?? 0 }
        : { label: "Usado", value: line.used };

  return (
    <>
      <DialogHeader>
        <DialogTitle className="break-words">{line.name}</DialogTitle>
      </DialogHeader>

      <DialogBody className="space-y-5">
        <div className="space-y-2">
          <Stat label={main.label} value={formatMoney(main.value)} valueClassName="break-words" />
          {line.limit !== null ? (
            <>
              <Progress value={creditLineProgress(line)} aria-label="Cupo usado" />
              <p className="font-mono text-xs tabular-nums text-text-2">
                {formatMoney(line.used)} usado de {formatMoney(line.limit)}
                {line.owed !== null ? ` · ${formatMoney(line.available ?? 0)} disponible` : null}
              </p>
            </>
          ) : line.owed !== null ? (
            <p className="font-mono text-xs tabular-nums text-text-2">
              {formatMoney(line.used)} usado
            </p>
          ) : null}
        </div>

        <MovementForm line={line} onSaved={refresh} />

        <div className="space-y-1 border-t border-border pt-3">
          <h2 className="text-sm font-medium text-text">Movimientos</h2>
          {line.movements.length === 0 ? (
            <p className="py-2 text-xs text-text-3">Todavía no hay retiros ni pagos.</p>
          ) : (
            <ul className="divide-y divide-border">
              {line.movements.map((movement) => (
                <li key={movement.id} className="group flex items-center gap-3 py-2.5">
                  <div className="min-w-0 flex-1">
                    <p className="text-sm text-text">
                      {movement.type === "withdrawal" ? "Retiro" : "Pago"}
                      <span className="ml-2 text-xs text-text-3">
                        {formatDateLabel(movement.date)}
                      </span>
                    </p>
                    {movement.notes ? (
                      <p className="line-clamp-2 break-words text-xs text-text-2">
                        {movement.notes}
                      </p>
                    ) : null}
                  </div>
                  <span
                    className={cn(
                      "shrink-0 font-mono text-sm tabular-nums",
                      movement.type === "withdrawal" ? "text-danger" : "text-success"
                    )}
                  >
                    {movement.type === "withdrawal" ? "−" : "+"}
                    {formatMoney(movement.amount)}
                  </span>
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    className="hover-reveal shrink-0"
                    aria-label={`Eliminar ${movement.type === "withdrawal" ? "retiro" : "pago"} de ${formatMoney(movement.amount)}`}
                    onClick={() => deleteMovement(movement)}
                  >
                    <Trash2 />
                  </Button>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="flex flex-wrap gap-2 border-t border-border pt-3">
          <Button variant="outline" size="sm" onClick={() => setEditing(true)}>
            <Pencil /> Editar línea
          </Button>
          <Button asChild variant="ghost" size="sm">
            <a href={`/api/finance/credit-lines/${line.id}/export`}>
              <Download /> Exportar Excel
            </a>
          </Button>
        </div>
      </DialogBody>
    </>
  );
}

function MovementForm({ line, onSaved }: { line: CreditLineDetail; onSaved: () => void }) {
  const form = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: { type: "withdrawal", amount: "", date: toDateKey(), notes: "" },
  });
  const { errors, isSubmitting } = form.formState;
  const type = form.watch("type");

  async function onSubmit(values: Values) {
    try {
      await api.post(`/finance/credit-lines/${line.id}/movements`, {
        type: values.type,
        amount: Number(values.amount),
        date: values.date,
        notes: values.notes?.trim() || undefined,
      });
      toast({ title: values.type === "withdrawal" ? "Retiro registrado" : "Pago registrado" });
      form.reset({ type: values.type, amount: "", date: toDateKey(), notes: "" });
      onSaved();
    } catch (error) {
      // El servidor rechaza, p. ej., un retiro mayor que el disponible: va junto al monto.
      if (error instanceof ApiClientError && error.status === 400) {
        form.setError("amount", { message: error.message });
      }
      toast({
        variant: "destructive",
        title: "No se pudo registrar el movimiento",
        description: error instanceof ApiClientError ? error.message : "Inténtalo de nuevo",
      });
    }
  }

  const hint =
    type === "withdrawal" && line.limit !== null
      ? `Máximo disponible: ${formatMoney(line.available ?? 0)}`
      : undefined;

  return (
    <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-3" noValidate>
      <Segmented
        value={type}
        onChange={(v) => {
          form.setValue("type", v);
          form.clearErrors("amount");
        }}
        options={[
          { value: "withdrawal", label: "Retiro" },
          { value: "payment", label: "Pago" },
        ]}
        aria-label="Tipo de movimiento"
        className="w-full [&>button]:flex-1"
      />

      <div className="grid gap-3 sm:grid-cols-2">
        <Field id="mov-amount" label="Monto" error={errors.amount?.message} hint={hint}>
          <Input
            {...fieldProps("mov-amount", errors.amount?.message, Boolean(hint))}
            placeholder="0"
            className="font-mono tabular-nums"
            {...decimalField(form.register("amount"))}
          />
        </Field>
        <Field id="mov-date" label="Fecha" error={errors.date?.message}>
          <Input
            {...fieldProps("mov-date", errors.date?.message)}
            type="date"
            {...form.register("date")}
          />
        </Field>
      </div>

      <Field id="mov-notes" label="Nota" optional>
        <Input id="mov-notes" maxLength={500} placeholder="¿Para qué fue?" {...form.register("notes")} />
      </Field>

      <Button type="submit" disabled={isSubmitting} className="w-full">
        {isSubmitting ? "Guardando…" : type === "withdrawal" ? "Registrar retiro" : "Registrar pago"}
      </Button>
    </form>
  );
}
