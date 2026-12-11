/**
 * Malla de Ingeniería de Sistemas (plan 335, Resolución 077 de 2023), tal como
 * la publica https://020sistemas.vercel.app/ (js/materias.json y js/co_rf.json).
 *
 * Todo quemado aquí, sin API: el progreso del usuario (ruta y materias vistas
 * con nota) se guarda en el navegador, enlazado por `key`. Si la malla cambia,
 * las `key` de lo ya guardado deben seguir existiendo.
 *
 * Nota: la fuente suma 151 créditos por materia aunque anuncia 150 (el nivel 5
 * dice 17 y sus seis materias de 3 suman 18). Se respetan los créditos por materia.
 */

export const COURSE_TYPES = ["CB", "BI", "AI", "CO", "EX"] as const;
export type CourseType = (typeof COURSE_TYPES)[number];

export const COURSE_TYPE_LABEL: Record<CourseType, string> = {
  CB: "Ciencias básicas",
  BI: "Básicas de ingeniería",
  AI: "Aplicadas de ingeniería",
  CO: "Complementario",
  EX: "Extrínsecas",
};

/**
 * - `fixed`: materia con nombre y código propios.
 * - `rf`: obligatoria de la ruta de formación; nombre y código salen de la RF elegida.
 * - `free`: extrínseca o electiva; el usuario escribe cuál vio.
 */
export type SlotKind = "fixed" | "rf" | "free";

export interface PensumSlot {
  key: string;
  name: string;
  credits: number;
  type: CourseType;
  kind: SlotKind;
  code?: string;
  /** Solo `rf`: posición (0–3) dentro de las obligatorias de la ruta. */
  rfIndex?: number;
}

export interface PensumLevel {
  level: number;
  slots: PensumSlot[];
}

const fx = (code: string, name: string, credits: number, type: CourseType): PensumSlot => ({
  key: code,
  code,
  name,
  credits,
  type,
  kind: "fixed",
});
const free = (key: string, name: string, credits: number, type: CourseType): PensumSlot => ({
  key,
  name,
  credits,
  type,
  kind: "free",
});
const rf = (i: number): PensumSlot => ({
  key: `rf-ob-${i + 1}`,
  name: `Curso obligatorio ${["I", "II", "III", "IV"][i]} RF`,
  credits: 3,
  type: "AI",
  kind: "rf",
  rfIndex: i,
});

export const PENSUM_LEVELS: PensumLevel[] = [
  {
    level: 1,
    slots: [
      fx("25941", "Cálculo diferencial", 3, "CB"),
      fx("26130", "Matemáticas discretas", 2, "BI"),
      fx("25942", "Física newtoniana", 3, "CB"),
      fx("2", "Programación básica", 3, "BI"),
      fx("26131", "Arquitectura de computadores", 3, "BI"),
      fx("25943", "Seminario de introducción a ingeniería", 1, "BI"),
      fx("4", "Cátedra Francisco José de Caldas", 1, "CO"),
    ],
  },
  {
    level: 2,
    slots: [
      fx("7", "Cálculo integral", 3, "CB"),
      fx("9", "Álgebra lineal", 3, "CB"),
      fx("25944", "Electromagnetismo", 3, "CB"),
      fx("10", "Programación orientada a objetos", 3, "BI"),
      fx("409", "Teoría de sistemas", 2, "BI"),
      fx("8", "Historia y cultura colombiana", 2, "CO"),
      fx("12", "Cátedra democracia y ciudadanía", 1, "CO"),
    ],
  },
  {
    level: 3,
    slots: [
      fx("16", "Cálculo multivariado", 3, "CB"),
      fx("26132", "Probabilidad y estadística", 3, "BI"),
      fx("423", "Ciencias de la computación I", 3, "BI"),
      fx("410", "Programación avanzada", 3, "BI"),
      fx("26133", "Análisis y diseño de sistemas", 2, "BI"),
      free("ext-1", "Extrínseca I", 1, "EX"),
      fx("26134", "Grupo de trabajo", 1, "CO"),
    ],
  },
  {
    level: 4,
    slots: [
      fx("88", "Ecuaciones diferenciales", 3, "CB"),
      fx("26135", "Métodos numéricos", 2, "BI"),
      fx("26136", "Ciencias de la computación II", 3, "BI"),
      fx("26137", "Modelos de programación", 3, "BI"),
      fx("26138", "Investigación de operaciones I", 2, "BI"),
      free("ext-2", "Extrínseca II", 2, "EX"),
      fx("47", "Economía", 2, "CO"),
    ],
  },
  {
    level: 5,
    slots: [
      fx("415", "Matemáticas especiales", 3, "BI"),
      fx("437", "Fundamentos de ingeniería de software", 3, "BI"),
      fx("26139", "Fundamentos de redes de comunicaciones", 3, "BI"),
      fx("26140", "Bases de datos", 3, "BI"),
      fx("26141", "Fundamentos de ciencia de sistemas", 3, "BI"),
      fx("26142", "Investigación de operaciones II", 3, "BI"),
    ],
  },
  {
    level: 6,
    slots: [
      fx("26143", "Procesos estocásticos", 3, "BI"),
      rf(0),
      rf(1),
      free("flex-1", "Curso electivo flexible I RF", 4, "AI"),
      free("ext-3", "Extrínseca III", 2, "EX"),
      fx("53", "Ingeniería económica", 2, "CO"),
    ],
  },
  {
    level: 7,
    slots: [
      rf(2),
      rf(3),
      free("flex-2", "Curso electivo flexible II RF", 4, "AI"),
      fx("26148", "Sistemas operativos", 3, "BI"),
      fx("26149", "Teoría de la información", 2, "BI"),
      fx("26150", "Metodología de la investigación", 2, "CO"),
    ],
  },
  {
    level: 8,
    slots: [
      free("elec-1", "Curso electivo I RF", 4, "AI"),
      free("elec-2", "Curso electivo II RF", 4, "AI"),
      free("flex-3", "Curso electivo flexible III RF", 4, "AI"),
      fx("25956", "Formulación y evaluación de proyectos", 2, "CO"),
      fx("26151", "Grupo de investigación", 1, "CO"),
      fx("26152", "Trabajo de grado I", 1, "BI"),
    ],
  },
  {
    level: 9,
    slots: [
      free("elec-3", "Curso electivo III RF", 4, "AI"),
      free("elec-4", "Curso electivo IV RF", 4, "AI"),
      free("flex-4", "Curso electivo flexible IV RF", 4, "AI"),
      fx("18", "Ética y bioética", 2, "CO"),
      fx("26153", "Trabajo de grado II", 3, "BI"),
    ],
  },
];

export interface PensumRoute {
  id: string;
  name: string;
  /** Las 4 obligatorias de la ruta, en orden (I–IV). Vacío en "general". */
  courses: { code: string; name: string }[];
}

export const PENSUM_ROUTES: PensumRoute[] = [
  { id: "general", name: "General (sin especificar RF)", courses: [] },
  {
    id: "software",
    name: "Análisis, diseño y construcción de software",
    courses: [
      { code: "26154", name: "Ingeniería de requerimientos" },
      { code: "26155", name: "Diseño de software" },
      { code: "26156", name: "Construcción de software" },
      { code: "26157", name: "Calidad de software" },
    ],
  },
  {
    id: "datos",
    name: "Ingeniería de datos",
    courses: [
      { code: "26158", name: "Estadística multidimensional" },
      { code: "26159", name: "Bases de datos avanzadas" },
      { code: "26160", name: "Minería de datos" },
      { code: "26161", name: "Programación para análisis de datos" },
    ],
  },
  {
    id: "ciencia-sistemas",
    name: "Ciencia de sistemas",
    courses: [
      { code: "26170", name: "Inteligencia artificial I" },
      { code: "26171", name: "Cibernética I" },
      { code: "26172", name: "Inteligencia artificial II" },
      { code: "26173", name: "Cibernética II" },
    ],
  },
  {
    id: "redes",
    name: "Redes de datos",
    courses: [
      { code: "26162", name: "Redes de datos I" },
      { code: "26163", name: "Redes de datos II" },
      { code: "26164", name: "Redes de datos III" },
      { code: "26165", name: "Redes de datos IV" },
    ],
  },
  {
    id: "proyectos-ti",
    name: "Planeación y gestión de proyectos de TI",
    courses: [
      { code: "26166", name: "Planeación estratégica" },
      { code: "26167", name: "Fundamentos de arquitectura empresarial" },
      { code: "26168", name: "Gestión de proyectos informáticos" },
      { code: "26169", name: "Gobierno y gestión de TI" },
    ],
  },
];

export const ROUTE_IDS = PENSUM_ROUTES.map((r) => r.id) as [string, ...string[]];

export const PENSUM_SLOTS: PensumSlot[] = PENSUM_LEVELS.flatMap((l) => l.slots);
export const SLOT_KEYS = new Set(PENSUM_SLOTS.map((s) => s.key));
export const SLOT_LEVEL = new Map(
  PENSUM_LEVELS.flatMap((l) => l.slots.map((s) => [s.key, l.level] as const))
);
export const TOTAL_CREDITS = PENSUM_SLOTS.reduce((sum, s) => sum + s.credits, 0);

/** Escala de la Universidad Distrital: 0.0–5.0, se aprueba con 3.0. */
export const MIN_GRADE = 0;
export const MAX_GRADE = 5;
export const PASSING_GRADE = 3;
export const MAX_PERIOD = 20;

/** Nombre y código que muestra un espacio, según la ruta elegida. */
export function resolveSlot(slot: PensumSlot, routeId: string): { name: string; code?: string } {
  if (slot.kind !== "rf" || slot.rfIndex === undefined) return { name: slot.name, code: slot.code };
  const course = PENSUM_ROUTES.find((r) => r.id === routeId)?.courses[slot.rfIndex];
  return course ?? { name: slot.name };
}

/**
 * Banco de electivas para arrastrar a la malla. `group` es el id de una ruta
 * (sus electivas y electivas flexibles) o "sin-ruta" (extrínsecas y demás
 * electivas que no dependen de la RF, típicas de los primeros semestres).
 *
 * Las extrínsecas salen de la página de la malla y del listado de extrínsecas
 * de la universidad (solo las de Sistemas); las de ruta, del plan de estudios
 * en el portal OAS.
 */
export type ElectiveKind = "electivo" | "flexible" | "extrinseca";

export interface PensumElective {
  group: string;
  kind: ElectiveKind;
  name: string;
  code?: string;
  credits: number;
  /** Nivel donde la ofrece el plan (portal OAS), como referencia. */
  level?: number;
}

export const NO_ROUTE_GROUP = { id: "sin-ruta", name: "Sin ruta (extrínsecas y generales)" };

const ext = (name: string, credits: number, code?: string): PensumElective => ({
  group: NO_ROUTE_GROUP.id,
  kind: "extrinseca",
  name,
  credits,
  ...(code ? { code } : {}),
});

/** Electiva de una ruta: 4 créditos, encaja en electivo o electivo flexible. */
const el = (group: string, level: number, code: string, name: string): PensumElective => ({
  group,
  kind: "electivo",
  name,
  code,
  credits: 4,
  level,
});

export const PENSUM_ELECTIVES: PensumElective[] = [
  // Extrínsecas que ofrece el proyecto curricular de Sistemas: las de la página
  // del pensum (electiva/extrinsecas/electivas.json) más el listado de
  // extrínsecas de la universidad, filtrado a Ingeniería de Sistemas.
  ext("Introducción a la teoría de números", 1, "468"),
  ext("Humanidades digitales", 1, "26175"),
  ext("Ecología y sociedad", 1, "26174"),
  ext("Fundamentos de procesamiento distribuido y de alto desempeño", 1, "16103"),
  ext("Matemática para el cálculo", 2, "316"),
  ext("Fotografía", 2, "414"),
  ext("Realización audiovisual", 2, "433"),
  ext("Composición fotográfica", 2, "440"),
  ext("Expresión musical secuencializada", 2, "457"),
  ext("Técnicas de estudio", 2, "466"),
  ext("Introducción a la ciencia de datos en ingeniería de sistemas", 2, "16104"),
  ext("Introducción a la dirección de proyectos", 2, "16105"),
  ext("Liderazgo y desarrollo profesional", 2, "16106"),
  ext("Reconocimiento de imágenes usando redes neuronales convolucionales", 2, "16107"),

  // Electivas de ruta (4 créditos), según el plan de estudios del portal OAS.
  // RF 1 software · RF 2 datos · RF 3 redes · RF 4 proyectos de TI · RF 5 ciencia de sistemas.
  el("software", 6, "27008", "Verificación de software"),
  el("software", 7, "26188", "Ingeniería de software dirigida por modelos"),
  el("software", 8, "26189", "Ingeniería de software para la web BackEnd"),
  el("software", 8, "26190", "Ingeniería de software para la web FrontEnd"),
  el("software", 9, "26182", "Computación en la nube"),
  el("software", 9, "26191", "Ingeniería de software para videojuegos"),

  el("datos", 6, "26180", "Bases de datos NoSQL"),
  el("datos", 7, "26179", "Bases de datos distribuidas"),
  el("datos", 8, "26177", "Arquitectura y almacenamiento de datos en la nube"),
  el("datos", 8, "26193", "Inteligencia de negocios y BigData"),
  el("datos", 9, "26185", "Gestión de información en cadenas de bloques"),

  el("redes", 6, "26187", "Gestión de redes"),
  el("redes", 7, "26200", "Redes de datos inteligentes"),
  el("redes", 8, "26176", "Arquitectura de servicios en la nube"),
  el("redes", 8, "26186", "Gestión de la seguridad informática"),
  el("redes", 8, "26197", "Mecanismos de seguridad informática"),
  el("redes", 9, "27001", "Redes definidas por software (SDN)"),
  el("redes", 9, "27002", "Redes móviles, inalámbricas y tecnologías WAN"),
  el("redes", 9, "27007", "Técnicas de cifrado"),

  el("proyectos-ti", 6, "26178", "Auditoría de tecnologías de la información"),
  el("proyectos-ti", 7, "26183", "Costos y presupuestos para proyectos de TI"),
  el("proyectos-ti", 8, "26181", "Cibernética organizacional"),
  el("proyectos-ti", 8, "26195", "Legislación de tecnologías de la información"),
  el("proyectos-ti", 9, "26184", "Emprendimiento e ideas de negocio en TI"),
  el("proyectos-ti", 9, "26194", "Interventoría de tecnologías de la información"),

  el("ciencia-sistemas", 6, "26196", "Machine learning"),
  el("ciencia-sistemas", 7, "27005", "Sistemas multiagente"),
  el("ciencia-sistemas", 8, "26198", "Optimización en ingeniería"),
  el("ciencia-sistemas", 8, "27004", "Sistemas de control inteligente"),
  el("ciencia-sistemas", 8, "27006", "Sistemas no lineales"),
  el("ciencia-sistemas", 9, "26192", "Inteligencia artificial y sistemas complejos"),
  el("ciencia-sistemas", 9, "26199", "Procesamiento de lenguaje natural"),
  el("ciencia-sistemas", 9, "27003", "Redes neuronales y sistemas bioinspirados"),
  el("ciencia-sistemas", 9, "27009", "Visión artificial y modelos generativos"),
];

/** Grupos del banco: "sin ruta" (se ven primero) y las 5 rutas. */
export const ELECTIVE_GROUPS = [
  NO_ROUTE_GROUP,
  ...PENSUM_ROUTES.filter((r) => r.id !== "general").map((r) => ({ id: r.id, name: r.name })),
];

/** Casillas vacías de la malla donde puede caer cada tipo de electiva. */
export const ELECTIVE_SLOT_KEYS: Record<ElectiveKind, string[]> = {
  electivo: ["elec-1", "elec-2", "elec-3", "elec-4", "flex-1", "flex-2", "flex-3", "flex-4"],
  flexible: ["flex-1", "flex-2", "flex-3", "flex-4", "elec-1", "elec-2", "elec-3", "elec-4"],
  extrinseca: ["ext-1", "ext-2", "ext-3"],
};

export const electiveFits = (e: PensumElective, slotKey: string) =>
  ELECTIVE_SLOT_KEYS[e.kind].includes(slotKey);
