"use client";

import * as React from "react";
import { api, ApiClientError } from "@/lib/api";
import {
  Button,
  Dialog,
  DialogBody,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  toast,
} from "@/components/ui";
import { CreditLineFields, creditLinePayload, useCreditLineForm } from "./credit-line-form";
import { DIALOG_FORM } from "./field";

export interface AddCreditLineDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onCreated: () => void;
}

export function AddCreditLineDialog({ open, onOpenChange, onCreated }: AddCreditLineDialogProps) {
  const form = useCreditLineForm();
  const { isSubmitting } = form.formState;

  React.useEffect(() => {
    if (open) form.reset();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const onSubmit = form.handleSubmit(async (values) => {
    try {
      await api.post("/finance/credit-lines", creditLinePayload(values));
      toast({ title: "Línea de crédito creada" });
      onOpenChange(false);
      onCreated();
    } catch (error) {
      toast({
        variant: "destructive",
        title: "No se pudo crear la línea de crédito",
        description: error instanceof ApiClientError ? error.message : "Inténtalo de nuevo",
      });
    }
  });

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent aria-describedby={undefined}>
        <DialogHeader>
          <DialogTitle>Nueva línea de crédito</DialogTitle>
        </DialogHeader>
        <form onSubmit={onSubmit} className={DIALOG_FORM} noValidate>
          <DialogBody className="space-y-4">
            <CreditLineFields form={form} />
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
              {isSubmitting ? "Creando…" : "Crear línea"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
