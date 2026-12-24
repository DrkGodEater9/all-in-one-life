"use client";

import * as React from "react";
import { Button } from "./button";
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "./dialog";

export interface ConfirmOptions {
  /** Pregunta que nombra lo que se afecta: `¿Eliminar la tarea «X»?` */
  title: string;
  /** Qué se pierde o qué cambia. */
  description?: string;
  /** Verbo del resultado. Por defecto "Eliminar". */
  confirmLabel?: string;
  /** "danger" (por defecto) para lo irreversible. */
  tone?: "danger" | "default";
}

type Request = ConfirmOptions & { resolve: (ok: boolean) => void };

let show: ((request: Request) => void) | null = null;

/**
 * Reemplazo de `window.confirm` con el diseño de la app: botón con nombre
 * claro, foco atrapado y en "Cancelar". Sin `<ConfirmHost />` montado (tests
 * de un componente suelto) cae al diálogo nativo.
 */
export function confirmAction(options: ConfirmOptions): Promise<boolean> {
  if (!show) {
    const text = [options.title, options.description].filter(Boolean).join("\n\n");
    return Promise.resolve(window.confirm(text));
  }
  return new Promise((resolve) => show!({ ...options, resolve }));
}

export function ConfirmHost() {
  const [request, setRequest] = React.useState<Request | null>(null);
  const cancelRef = React.useRef<HTMLButtonElement>(null);

  React.useEffect(() => {
    show = setRequest;
    return () => {
      show = null;
    };
  }, []);

  const close = (ok: boolean) => {
    request?.resolve(ok);
    setRequest(null);
  };

  return (
    <Dialog open={request !== null} onOpenChange={(open) => !open && close(false)}>
      {request ? (
        <DialogContent
          className="max-w-sm"
          hideClose
          onOpenAutoFocus={(e) => {
            e.preventDefault();
            cancelRef.current?.focus();
          }}
          {...(request.description ? {} : { "aria-describedby": undefined })}
        >
          <DialogHeader className="border-b-0 pb-2 pr-5">
            <DialogTitle className="break-words">{request.title}</DialogTitle>
          </DialogHeader>
          {request.description ? (
            <DialogBody className="py-0 pb-3">
              <DialogDescription className="text-sm">{request.description}</DialogDescription>
            </DialogBody>
          ) : null}
          <DialogFooter>
            <Button ref={cancelRef} variant="ghost" onClick={() => close(false)}>
              Cancelar
            </Button>
            <Button variant={request.tone === "default" ? "default" : "danger"} onClick={() => close(true)}>
              {request.confirmLabel ?? "Eliminar"}
            </Button>
          </DialogFooter>
        </DialogContent>
      ) : null}
    </Dialog>
  );
}
