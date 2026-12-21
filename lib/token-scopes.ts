/**
 * Alcance de los tokens personales (`Authorization: Bearer pos_…`).
 *
 * Un scope es "<módulo>:read" o "<módulo>:write" (write incluye read). Un token
 * sin scopes tiene acceso total, como los que se crearon antes de existir esto.
 * Con scopes, SOLO se permiten las rutas de los módulos listados: lectura con
 * GET/HEAD/OPTIONS, escritura con cualquier otro método. Todo lo demás
 * (/api/auth, /api/tokens, cron…) queda fuera.
 */
export const TOKEN_MODULES = [
  "jobs",
  "courses",
  "calendar",
  "finance",
  "tasks",
  "hackathons",
  "pensum",
  "nutrition",
  "gym",
  "projects",
  "blog",
  "concepts",
  "streaks",
  "medications",
] as const;
export type TokenModule = (typeof TOKEN_MODULES)[number];

export const TOKEN_MODULE_LABEL: Record<TokenModule, string> = {
  jobs: "Empleo",
  courses: "Cursos",
  calendar: "Calendario",
  finance: "Finanzas",
  tasks: "Tareas",
  hackathons: "Hackatones",
  pensum: "Pensum",
  nutrition: "Nutrición",
  gym: "Gym",
  projects: "Proyectos",
  blog: "Blog",
  concepts: "Conceptos",
  streaks: "Rachas",
  medications: "Medicamentos",
};

export const SCOPE_PATTERN = new RegExp(`^(${TOKEN_MODULES.join("|")}):(read|write)$`);

const READ_METHODS = new Set(["GET", "HEAD", "OPTIONS"]);

/** ¿Este token (con estos scopes) puede hacer `method` sobre `pathname`? */
export function scopeAllows(scopes: readonly string[], pathname: string, method: string): boolean {
  if (scopes.length === 0) return true;
  const mod = /^\/api\/([^/]+)/.exec(pathname)?.[1];
  if (!mod) return false;
  const needed = READ_METHODS.has(method.toUpperCase()) ? ["read", "write"] : ["write"];
  return needed.some((level) => scopes.includes(`${mod}:${level}`));
}
