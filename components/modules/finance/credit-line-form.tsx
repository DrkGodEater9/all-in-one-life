"use client";

import * as React from "react";
import { useForm, type UseFormReturn } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { api, ApiClientError } from "@/lib/api";
import { Button, Input, toast } from "@/components/ui";
import { Field, fieldProps } from "./field";
import { decimalField, numberText } from "./form-fields";
import type { CreditLineDetail } from "./types";

const schema = z.object({
  name: z.string().trim().min(1, "Ponle un nombre").max(80),
  creditLimit: numberText({ label: "el cupo", required: false }),
  totalDebt: numberText({ label: "el total", required: false, positive: false }),
});

type Values = z.infer<typeof schema>;

export function useCreditLineForm(line?: CreditLineDetail) {
  return useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: {
      name: line?.name ?? "",
      creditLimit: line?.creditLimit != null ? String(line.creditLimit) : "",
      totalDebt: line?.totalDebt != null ? String(line.totalDebt) : "",
    },
  });
}

/** Texto del formulario → cuerpo que espera la API (vacío = null). */
export function creditLinePayload(values: Values) {
  return {
    name: values.name,
    creditLimit: values.creditLimit.trim() === "" ? null : Number(values.creditLimit),
    totalDebt: values.totalDebt.trim() === "" ? null : Number(values.totalDebt),
  };
}

export function CreditLineFields({ form }: { form: UseFormReturn<Values> }) {
  const { errors } = form.formState;
  const id = React.useId();
  return (
    <>
      <Field id={`${id}name`} label="Nombre" error={errors.name?.message}>
        <Input
          {...fieldProps(`${id}name`, errors.name?.message)}
          placeholder="Ej: Bancolombia, Nu…"
          {...form.register("name")}
        />
      </Field>
      <Field
        id={`${id}limit`}
        label="Cupo total"
        optional
        error={errors.creditLimit?.message}
        hint="Con cupo verás cuánto te queda disponible."
      >
        <Input
          {...fieldProps(`${id}limit`, errors.creditLimit?.message, true)}
          placeholder="0"
          className="font-mono tabular-nums"
          {...decimalField(form.register("creditLimit"))}
        />
      </Field>
      <Field
        id={`${id}debt`}
        label="Total a pagar"
        optional
        error={errors.totalDebt?.message}
        hint="Con este dato verás cuánto debes: el total menos tus pagos. No cambia el cupo."
      >
        <Input
          {...fieldProps(`${id}debt`, errors.totalDebt?.message, true)}
          placeholder="0"
          className="font-mono tabular-nums"
          {...decimalField(form.register("totalDebt"))}
        />
      </Field>
    </>
  );
}

export interface EditCreditLineFormProps {
  line: CreditLineDetail;
  onCancel: () => void;
  onSaved: () => void;
}

/** Se muestra dentro del detalle de la línea, en vez de apilar otro diálogo. */
export function EditCreditLineForm({ line, onCancel, onSaved }: EditCreditLineFormProps) {
  const form = useCreditLineForm(line);
  const { isSubmitting } = form.formState;

  async function onSubmit(values: Values) {
    try {
      await api.put(`/finance/credit-lines/${line.id}`, creditLinePayload(values));
      toast({ title: "Línea de crédito actualizada" });
      onSaved();
    } catch (error) {
      toast({
        variant: "destructive",
        title: "No se pudo actualizar la línea de crédito",
        description: error instanceof ApiClientError ? error.message : "Inténtalo de nuevo",
      });
    }
  }

  return (
    <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4" noValidate>
      <CreditLineFields form={form} />
      <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        <Button type="button" variant="ghost" onClick={onCancel} disabled={isSubmitting}>
          Cancelar
        </Button>
        <Button type="submit" disabled={isSubmitting}>
          {isSubmitting ? "Guardando…" : "Guardar cambios"}
        </Button>
      </div>
    </form>
  );
}
