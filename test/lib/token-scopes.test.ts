import { describe, expect, it } from "vitest";
import { SCOPE_PATTERN, scopeAllows } from "@/lib/token-scopes";

describe("scopeAllows", () => {
  it("vacío = todo", () => expect(scopeAllows([], "/api/anything", "DELETE")).toBe(true));
  it("read solo permite métodos de lectura", () => {
    expect(scopeAllows(["tasks:read"], "/api/tasks/matrix", "GET")).toBe(true);
    expect(scopeAllows(["tasks:read"], "/api/tasks", "PATCH")).toBe(false);
  });
  it("write permite leer y escribir", () => {
    expect(scopeAllows(["courses:write"], "/api/courses/3/nodes", "POST")).toBe(true);
    expect(scopeAllows(["courses:write"], "/api/courses", "GET")).toBe(true);
  });
  it("no cruza módulos ni acepta prefijos parecidos", () => {
    expect(scopeAllows(["task:write"], "/api/tasks", "GET")).toBe(false);
    expect(scopeAllows(["tasks:write"], "/api/tasksX", "GET")).toBe(false);
  });
  it("valida el formato", () => {
    expect(SCOPE_PATTERN.test("finance:write")).toBe(true);
    expect(SCOPE_PATTERN.test("finance:admin")).toBe(false);
    expect(SCOPE_PATTERN.test("secret:read")).toBe(false);
  });
});
