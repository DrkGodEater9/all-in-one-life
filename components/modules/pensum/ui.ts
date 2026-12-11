"use client";

import { KeyboardSensor, MouseSensor, TouchSensor, useSensor, useSensors } from "@dnd-kit/core";
import { PASSING_GRADE } from "./catalog";

/** Color de una nota o promedio: verde si aprueba, rojo si no, gris sin nota. */
export const gradeTone = (n: number | null) =>
  n === null ? "text-text-3" : n >= PASSING_GRADE ? "text-success" : "text-danger";

/** Sensores de arrastre: ratón tras 6 px, táctil manteniendo 200 ms, y teclado. */
export function usePensumSensors() {
  return useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 6 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 200, tolerance: 8 } }),
    useSensor(KeyboardSensor)
  );
}
