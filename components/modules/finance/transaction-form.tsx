"use client";

import * as React from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { api, ApiClientError } from "@/lib/api";
import { toDateKey } from "@/lib/utils";
import {
  Button,
  Dialog,
  DialogBody,
  DialogContent,
  DialogHeader,
  DialogTitle,
  Input,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  toast,
} from "@/components/ui";
import { FINANCE_CATEGORIES } from "./constants";
import { Field, fieldProps } from "./field";
import { sourceLabel } from "./finance-utils";
import { decimalField, numberText } from "./form-fields";
import { Segmented } from "./segmented";

const schema = z.object({
  type: z.enum(["expense", "income"]),
  amount: numberText({ label: "el monto" }),
  category: z.enum(FINANCE_CATEGORIES),
  sourceId: z.string().min(1, "Elige una billetera"),
  date: z.string().min(1, "Indica la fecha"),
  notes: z.string().max(500).optional(),
});

type Values = z.infer<typeof schema>;

export interface TransactionFormProps {
  /** Billeteras entre las que elegir. Con una sola, no se pregunta. */
  sources: Array<{ id: number; name: string }>;
  onSaved: () => void;
}

/** Registrar un gasto o ingreso, en el orden en que se piensa: qué, cuánto, en qué, de dónde. */
export function TransactionForm({ sources, onSaved }: TransactionFormProps) {
  const idPrefix = React.useId();
  const initialSource = sources.find((s) => s.name === "daily") ?? sources[0];

  const form = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: {
      type: "expense",
      amount: "",
      category: "alimentación",
      sourceId: initialSource ? String(initialSource.id) : "",
      date: toDateKey(),
      notes: "",
    },
  });
  const { errors, isSubmitting } = form.formState;
  const type = form.watch("type");

  async function onSubmit(values: Values) {
    try {
      await api.post("/finance/transactions", {
        type: values.type,
        amount: Number(values.amount),
        category: values.category,
        sourceId: Number(values.sourceId),
        date: values.date,
        notes: values.notes?.trim() || null,
      });
      toast({ title: values.type === "income" ? "Ingreso registrado" : "Gasto registrado" });
      form.reset({ ...values, amount: "", date: toDateKey(), notes: "" });
      onSaved();
    } catch (error) {
      toast({
        variant: "destructive",
        title: "No se pudo guardar",
        description: error instanceof ApiClientError ? error.message : "Inténtalo de nuevo",
      });
    }
  }

  const amountId = `${idPrefix}amount`;
  const categoryId = `${idPrefix}category`;
  const dateId = `${idPrefix}date`;
  const notesId = `${idPrefix}notes`;

  return (
    <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-3" noValidate>
      <Segmented
        aria-label="Tipo de movimiento"
        value={type}
        onChange={(v) => form.setValue("type", v)}
        options={[
          { value: "expense", label: "Gasto" },
          { value: "income", label: "Ingreso" },
        ]}
        className="w-full [&>button]:flex-1"
      />

      <Field id={amountId} label="Monto" error={errors.amount?.message}>
        <Input
          {...fieldProps(amountId, errors.amount?.message)}
          autoFocus
          placeholder="0"
          className="h-11 font-mono text-lg tabular-nums"
          {...decimalField(form.register("amount"))}
        />
      </Field>

      <div className="grid gap-3 sm:grid-cols-2">
        <Field id={categoryId} label="Categoría">
          <Select
            value={form.watch("category")}
            onValueChange={(v) => form.setValue("category", v as Values["category"])}
          >
            <SelectTrigger id={categoryId} className="capitalize">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {FINANCE_CATEGORIES.map((category) => (
                <SelectItem key={category} value={category}>
                  <span className="capitalize">{category}</span>
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Field>

        <Field id={dateId} label="Fecha" error={errors.date?.message}>
          <Input {...fieldProps(dateId, errors.date?.message)} type="date" {...form.register("date")} />
        </Field>
      </div>

      {sources.length > 1 ? (
        <div className="space-y-1.5">
          <p className="text-xs font-medium text-text-2" aria-hidden>
            Billetera
          </p>
          <Segmented
            aria-label="Billetera"
            value={form.watch("sourceId")}
            onChange={(v) => form.setValue("sourceId", v)}
            options={sources.map((s) => ({ value: String(s.id), label: sourceLabel(s.name) }))}
            className="w-full [&>button]:flex-1"
          />
        </div>
      ) : null}

      <Field id={notesId} label="Nota" optional>
        <Input id={notesId} maxLength={500} placeholder="¿En qué fue?" {...form.register("notes")} />
      </Field>

      <Button type="submit" disabled={isSubmitting} className="h-11 w-full">
        {isSubmitting ? "Guardando…" : type === "income" ? "Registrar ingreso" : "Registrar gasto"}
      </Button>
    </form>
  );
}

export interface TransactionDialogProps extends TransactionFormProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

/** Atajo desde la pestaña Billeteras: registra sin tener que abrir una billetera. */
export function TransactionDialog({ open, onOpenChange, sources, onSaved }: TransactionDialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent aria-describedby={undefined}>
        <DialogHeader>
          <DialogTitle>Registrar movimiento</DialogTitle>
        </DialogHeader>
        <DialogBody>
          <TransactionForm
            sources={sources}
            onSaved={() => {
              onOpenChange(false);
              onSaved();
            }}
          />
        </DialogBody>
      </DialogContent>
    </Dialog>
  );
}
