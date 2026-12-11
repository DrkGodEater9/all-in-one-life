// @vitest-environment node
import { describe, expect, it, vi } from "vitest";
import { runAgent } from "@/lib/agent";
import type { LlmProvider } from "@/lib/agent/types";
import { splitMessage } from "@/lib/telegram/client";
import { runAsUser } from "@/lib/user-context";
import { prismaMock } from "../mocks/prisma";

describe("runAgent", () => {
  it("ejecuta la herramienta pedida y devuelve la respuesta final", async () => {
    prismaMock.task.findMany.mockResolvedValue([]);
    const complete = vi
      .fn()
      .mockResolvedValueOnce({
        toolCalls: [{ id: "1", name: "list_tasks", args: { status: "pending" } }],
      })
      .mockResolvedValueOnce({ text: "No tienes tareas" });
    const reply = await runAsUser("dueno", () =>
      runAgent("¿qué tengo pendiente?", { complete } as LlmProvider)
    );

    expect(reply).toBe("No tienes tareas");
    const toolMsg = complete.mock.calls[1][0].messages.at(-1);
    expect(toolMsg).toMatchObject({ role: "tool", toolCallId: "1", content: "[]" });
    expect(prismaMock.task.findMany.mock.calls[0][0].where).toEqual({ status: "pending" });
  });

  it("corta tras el tope de vueltas", async () => {
    const complete = vi.fn().mockResolvedValue({ toolCalls: [{ id: "x", name: "nope", args: {} }] });
    await runAgent("hola", { complete } as LlmProvider);
    expect(complete).toHaveBeenCalledTimes(5);
  });
});

describe("splitMessage", () => {
  it("parte textos largos sin superar el máximo", () => {
    const chunks = splitMessage("a".repeat(25), 10);
    expect(chunks.every((c) => c.length <= 10)).toBe(true);
    expect(chunks.join("")).toBe("a".repeat(25));
  });
});
