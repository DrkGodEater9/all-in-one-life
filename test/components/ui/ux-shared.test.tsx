import * as React from "react";
import { act, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { ConfirmHost, confirmAction } from "@/components/ui/confirm";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { ErrorState } from "@/components/ui/error-state";
import { useUrlTab } from "@/lib/use-url-tab";

function ask() {
  let result!: Promise<boolean>;
  act(() => {
    result = confirmAction({ title: "¿Eliminar la nota?", confirmLabel: "Eliminar nota" });
  });
  return result;
}

describe("confirmAction", () => {
  it("resuelve true al confirmar y false al cancelar", async () => {
    const user = userEvent.setup();
    render(<ConfirmHost />);

    const yes = ask();
    await user.click(screen.getByRole("button", { name: "Eliminar nota" }));
    await expect(yes).resolves.toBe(true);

    const no = ask();
    await user.click(screen.getByRole("button", { name: "Cancelar" }));
    await expect(no).resolves.toBe(false);
  });

  it("Escape cancela y el foco empieza en Cancelar", async () => {
    const user = userEvent.setup();
    render(<ConfirmHost />);
    const result = ask();
    expect(screen.getByRole("button", { name: "Cancelar" })).toHaveFocus();
    await user.keyboard("{Escape}");
    await expect(result).resolves.toBe(false);
  });

  it("sobre un diálogo abierto, confirmar no cierra el diálogo de atrás", async () => {
    const user = userEvent.setup();
    const onOpenChange = vi.fn();
    render(
      <>
        <Dialog open onOpenChange={onOpenChange}>
          <DialogContent>
            <DialogTitle>Detalle</DialogTitle>
            <DialogDescription>Movimientos</DialogDescription>
          </DialogContent>
        </Dialog>
        <ConfirmHost />
      </>
    );
    const result = ask();
    await user.click(screen.getByRole("button", { name: "Eliminar nota" }));
    await expect(result).resolves.toBe(true);
    expect(onOpenChange).not.toHaveBeenCalled();
    expect(screen.getByText("Movimientos")).toBeInTheDocument();
  });

  it("abierto desde un menú, la pantalla queda usable al cerrar", async () => {
    const user = userEvent.setup();
    const onDone = vi.fn();
    render(
      <>
        <DropdownMenu>
          <DropdownMenuTrigger>Opciones</DropdownMenuTrigger>
          <DropdownMenuContent>
            <DropdownMenuItem
              onSelect={() => void confirmAction({ title: "¿Eliminar este evento?" }).then(onDone)}
            >
              Borrar
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
        <ConfirmHost />
      </>
    );
    await user.click(screen.getByRole("button", { name: "Opciones" }));
    await user.click(screen.getByRole("menuitem", { name: "Borrar" }));
    await user.click(await screen.findByRole("button", { name: "Eliminar" }));
    expect(onDone).toHaveBeenCalledWith(true);
    await waitFor(() => expect(document.body.style.pointerEvents).not.toBe("none"));
  });
});

describe("DialogContent: no perder lo escrito", () => {
  function Form({ onOpenChange }: { onOpenChange: (open: boolean) => void }) {
    return (
      <Dialog open onOpenChange={onOpenChange}>
        <DialogContent>
          <DialogTitle>Nuevo</DialogTitle>
          <DialogDescription>Formulario</DialogDescription>
          <input aria-label="Nombre" />
        </DialogContent>
      </Dialog>
    );
  }
  const clickOutside = async (user: ReturnType<typeof userEvent.setup>) => {
    // Radix registra el listener de "fuera" en el siguiente tick.
    await act(() => new Promise((r) => setTimeout(r, 0)));
    await user.click(document.querySelector("[data-state=open].fixed.inset-0") as Element);
  };

  it("sin escribir nada, tocar fuera cierra", async () => {
    const user = userEvent.setup();
    const onOpenChange = vi.fn();
    render(<Form onOpenChange={onOpenChange} />);
    await clickOutside(user);
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });

  it("después de escribir, tocar fuera no cierra pero Escape sí", async () => {
    const user = userEvent.setup();
    const onOpenChange = vi.fn();
    render(<Form onOpenChange={onOpenChange} />);
    await user.type(screen.getByLabelText("Nombre"), "abc");
    await clickOutside(user);
    expect(onOpenChange).not.toHaveBeenCalled();
    await user.keyboard("{Escape}");
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });
});

describe("useUrlTab", () => {
  function Tabs() {
    const [tab, setTab] = useUrlTab(["a", "b"] as const, "a");
    return (
      <>
        <p>activa: {tab}</p>
        <button onClick={() => setTab("b")}>b</button>
        <button onClick={() => setTab("a")}>a</button>
      </>
    );
  }

  it("lee ?tab=, ignora valores desconocidos y conserva otros parámetros", async () => {
    const user = userEvent.setup();
    window.history.replaceState(null, "", "/x?q=1&tab=zzz");
    const first = render(<Tabs />);
    expect(screen.getByText("activa: a")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "b" }));
    expect(window.location.search).toBe("?q=1&tab=b");
    first.unmount();

    render(<Tabs />);
    expect(screen.getByText("activa: b")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "a" }));
    expect(window.location.search).toBe("?q=1");
  });
});

describe("ErrorState", () => {
  it("anuncia el error y reintenta", async () => {
    const user = userEvent.setup();
    const retry = vi.fn();
    render(<ErrorState title="No se pudo cargar" onRetry={retry} />);
    expect(screen.getByRole("alert")).toHaveTextContent("No se pudo cargar");
    await user.click(screen.getByRole("button", { name: "Reintentar" }));
    expect(retry).toHaveBeenCalledOnce();
  });
});
