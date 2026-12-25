"use client";

import * as React from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { api, ApiClientError } from "@/lib/api";
import {
  Button,
  Dialog,
  DialogBody,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  Input,
  Textarea,
  toast,
} from "@/components/ui";
import { MAX_QUANTITY, decimalField, numberText } from "./form-fields";
import type { Asset } from "./types";
import { DIALOG_FORM, Field, fieldProps } from "./field";

const schema = z.object({
  title: z.string().trim().min(1, "Ponle un nombre").max(160),
  quantity: numberText({ label: "la cantidad", decimals: 4, max: MAX_QUANTITY }),
  unit: z.string().max(32).optional(),
  priceEach: numberText({ label: "el precio", required: false, positive: false }),
  notes: z.string().max(500).optional(),
});

type Values = z.infer<typeof schema>;

export interface AssetDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Si viene, el diálogo edita en lugar de crear. */
  asset?: Asset | null;
  onSaved: () => void;
}

export function AssetDialog({ open, onOpenChange, asset, onSaved }: AssetDialogProps) {
  const defaults = React.useMemo<Values>(
    () => ({
      title: asset?.title ?? "",
      quantity: asset ? String(asset.quantity) : "",
      unit: asset?.unit ?? "",
      priceEach: asset?.priceEach != null ? String(asset.priceEach) : "",
      notes: asset?.notes ?? "",
    }),
    [asset]
  );

  const form = useForm<Values>({ resolver: zodResolver(schema), defaultValues: defaults });
  const { errors, isSubmitting } = form.formState;

  React.useEffect(() => {
    if (open) form.reset(defaults);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, defaults]);

  async function onSubmit(values: Values) {
    const payload = {
      title: values.title,
      quantity: Number(values.quantity),
      unit: values.unit?.trim() || null,
      priceEach: values.priceEach?.trim() ? Number(values.priceEach) : null,
      notes: values.notes?.trim() || null,
    };

    try {
      if (asset) {
        await api.put(`/finance/assets/${asset.id}`, payload);
        toast({ title: "Activo actualizado" });
      } else {
        await api.post("/finance/assets", payload);
        toast({ title: "Activo agregado" });
      }
      onOpenChange(false);
      onSaved();
    } catch (error) {
      toast({
        variant: "destructive",
        title: "No se pudo guardar",
        description:
          error instanceof ApiClientError ? error.message : "Inténtalo de nuevo",
      });
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent aria-describedby={undefined}>
        <DialogHeader>
          <DialogTitle>{asset ? "Editar activo" : "Nuevo activo"}</DialogTitle>
        </DialogHeader>

        <form onSubmit={form.handleSubmit(onSubmit)} className={DIALOG_FORM} noValidate>
          <DialogBody className="space-y-4">
            <Field id="asset-title" label="Nombre" error={errors.title?.message}>
              <Input
                {...fieldProps("asset-title", errors.title?.message)}
                placeholder="Ej: Bicicleta"
                {...form.register("title")}
              />
            </Field>

            <div className="grid grid-cols-2 gap-3">
              <Field id="asset-quantity" label="Cantidad" error={errors.quantity?.message}>
                <Input
                  {...fieldProps("asset-quantity", errors.quantity?.message)}
                  placeholder="1"
                  className="font-mono tabular-nums"
                  {...decimalField(form.register("quantity"), 4, 8)}
                />
              </Field>
              <Field id="asset-unit" label="Unidad" optional>
                <Input
                  id="asset-unit"
                  maxLength={32}
                  placeholder="g, u, m²…"
                  {...form.register("unit")}
                />
              </Field>
            </div>

            <Field
              id="asset-price"
              label="Precio por unidad"
              optional
              error={errors.priceEach?.message}
              hint="Un estimado; sirve para calcular cuánto vale."
            >
              <Input
                {...fieldProps("asset-price", errors.priceEach?.message, true)}
                placeholder="0"
                className="font-mono tabular-nums"
                {...decimalField(form.register("priceEach"))}
              />
            </Field>

            <Field id="asset-notes" label="Notas" optional>
              <Textarea id="asset-notes" rows={2} maxLength={500} {...form.register("notes")} />
            </Field>
          </DialogBody>

          <DialogFooter>
            <Button
              type="button"
              variant="ghost"
              onClick={() => onOpenChange(false)}
              disabled={isSubmitting}
            >
              Cancelar
            </Button>
            <Button type="submit" disabled={isSubmitting}>
              {isSubmitting ? "Guardando…" : asset ? "Guardar cambios" : "Agregar activo"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
