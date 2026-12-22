/**
 * Módulos que el usuario puede encender o apagar desde Configuración.
 * El id coincide con la ruta (`/medications` → "medications") y con el id de
 * su card en el tablero del Home. "Home" y "Configuración" no se pueden apagar.
 * `streaks` (Rachas) no tiene página propia: solo es una card del Home.
 */
export const TOGGLEABLE_MODULES = [
  { id: "finance", label: "Finanzas", hint: "Saldo, gastos, deudas y créditos" },
  { id: "nutrition", label: "Nutrición", hint: "Calorías, recetas, agua y peso" },
  { id: "gym", label: "Gym", hint: "Rutinas, entrenamientos y medidas" },
  { id: "medications", label: "Medicamentos", hint: "Pautas y tomas del día" },
  { id: "calendar", label: "Calendario", hint: "Eventos y recordatorios" },
  { id: "tasks", label: "Tareas", hint: "Lista y matriz de Eisenhower" },
  { id: "projects", label: "Proyectos", hint: "Ideas y proyectos en curso" },
  { id: "blog", label: "Blog", hint: "Notas y enlaces" },
  { id: "concepts", label: "Conceptos", hint: "Glosario personal" },
  { id: "courses", label: "Cursos", hint: "Avance de tus cursos" },
  { id: "jobs", label: "Empleo", hint: "Postulaciones y portales" },
  { id: "hackathons", label: "Hackatones", hint: "Inscripciones y fechas" },
  { id: "pensum", label: "Pensum", hint: "Materias, notas y promedio" },
  { id: "streaks", label: "Rachas", hint: "Solo la card del Home" },
] as const;

export type ModuleId = (typeof TOGGLEABLE_MODULES)[number]["id"];

export const MODULE_IDS: string[] = TOGGLEABLE_MODULES.map((m) => m.id);

/** Descarta ids desconocidos y repetidos. */
export function sanitizeHidden(input: unknown): string[] {
  if (!Array.isArray(input)) return [];
  return [...new Set(input.filter((x): x is string => typeof x === "string" && MODULE_IDS.includes(x)))];
}
