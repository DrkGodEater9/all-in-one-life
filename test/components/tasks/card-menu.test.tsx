import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { TaskCard } from "@/components/modules/tasks/TaskCard";
import type { TaskDTO } from "@/components/modules/tasks/constants";

const task: TaskDTO = {
  id: 1,
  title: "Pagar luz",
  description: null,
  urgent: true,
  important: true,
  status: "pending",
  date: null,
  time: null,
  quadrant: "do",
  recurrence: null,
  calendarEventId: null,
  doneAt: null,
  createdAt: "2026-01-01T00:00:00.000Z",
  labels: [],
};

describe("menú de la card de tarea", () => {
  it("marca, mueve y elimina sin abrir el editor", async () => {
    const user = userEvent.setup();
    const onOpen = vi.fn();
    const onSetStatus = vi.fn();
    const onDelete = vi.fn();
    const onSelect = vi.fn();
    render(
      <TaskCard
        task={task}
        onOpen={onOpen}
        onSetStatus={onSetStatus}
        onDelete={onDelete}
        moveTargets={[{ key: "schedule", label: "Agendar", onSelect }]}
      />
    );
    const choose = async (name: string) => {
      await user.click(screen.getByRole("button", { name: "Acciones de «Pagar luz»" }));
      await user.click(await screen.findByRole("menuitem", { name }));
    };

    await choose("Marcar como hecha");
    await choose("Agendar");
    await choose("Eliminar tarea");
    expect(onSetStatus).toHaveBeenCalledWith(task, "done");
    expect(onSelect).toHaveBeenCalledOnce();
    expect(onDelete).toHaveBeenCalledWith(task);
    expect(onOpen).not.toHaveBeenCalled();

    await choose("Editar");
    expect(onOpen).toHaveBeenCalledOnce();
  });
});
