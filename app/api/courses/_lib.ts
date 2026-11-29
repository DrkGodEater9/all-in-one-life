import { z } from "zod";
import { prisma } from "@/lib/db";
import { notFound } from "@/lib/http";

export { parseId, emptyToNull } from "../projects/_lib";

const optionalText = (max: number) => z.string().trim().max(max).nullable().optional();

export const courseFields = {
  name: z.string().trim().min(1, "El nombre es obligatorio").max(200),
  description: optionalText(2000),
  imageUrl: optionalText(2000),
  platformUrl: optionalText(500),
  credUser: optionalText(300),
  credPassword: optionalText(300),
  credNotes: optionalText(5000),
};

export const titleSchema = z.string().trim().min(1, "El título es obligatorio").max(300);
export const urlSchema = z.string().trim().max(2000).nullable().optional();
export const learnedSchema = z.string().trim().max(10000).nullable().optional();

export interface FlatNode {
  id: number;
  parentId: number | null;
  done: boolean;
}

/** Avance = hojas completadas / hojas totales (una hoja es un nodo sin hijos). */
export function computeProgress(nodes: FlatNode[]) {
  const parents = new Set<number>();
  for (const n of nodes) if (n.parentId !== null) parents.add(n.parentId);
  const leaves = nodes.filter((n) => !parents.has(n.id));
  const done = leaves.filter((n) => n.done).length;
  return {
    total: leaves.length,
    done,
    percent: leaves.length === 0 ? 0 : Math.round((done / leaves.length) * 100),
  };
}

/** Ids de todos los descendientes de `rootId` (sin incluirlo). */
export function descendantIds(nodes: FlatNode[], rootId: number): number[] {
  const byParent = new Map<number, number[]>();
  for (const n of nodes) {
    if (n.parentId === null) continue;
    const list = byParent.get(n.parentId) ?? [];
    list.push(n.id);
    byParent.set(n.parentId, list);
  }
  const out: number[] = [];
  const stack = [...(byParent.get(rootId) ?? [])];
  while (stack.length) {
    const id = stack.pop() as number;
    out.push(id);
    stack.push(...(byParent.get(id) ?? []));
  }
  return out;
}

/**
 * Un grupo cuenta como completo cuando todos sus hijos lo están: recalcula
 * hacia arriba desde `startParentId`.
 */
export async function syncAncestors(courseId: number, startParentId: number | null) {
  let parentId = startParentId;
  while (parentId !== null) {
    const parent = await prisma.courseNode.findFirst({
      where: { id: parentId, courseId },
      select: { id: true, parentId: true, done: true },
    });
    if (!parent) return;
    const pending = await prisma.courseNode.count({
      where: { parentId: parent.id, done: false },
    });
    const shouldBeDone = pending === 0;
    if (parent.done !== shouldBeDone) {
      await prisma.courseNode.update({ where: { id: parent.id }, data: { done: shouldBeDone } });
    }
    parentId = parent.parentId;
  }
}

/** Que el curso exista y sea del usuario (el filtro por usuario lo pone prisma). */
export async function assertCourse(id: number) {
  const found = await prisma.course.findUnique({ where: { id }, select: { id: true } });
  if (!found) throw notFound("Curso no encontrado");
}
