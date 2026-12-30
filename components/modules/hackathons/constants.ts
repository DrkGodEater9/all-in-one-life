export const HACKATHON_STATUSES = [
  "aun_no_abre",
  "inscrito",
  "en_curso",
  "entregado",
  "finalizado",
  "descartado",
] as const;
export type HackathonStatus = (typeof HACKATHON_STATUSES)[number];

export const HACKATHON_STATUS_LABEL: Record<HackathonStatus, string> = {
  aun_no_abre: "Aún no abre",
  inscrito: "Inscrito",
  en_curso: "En curso",
  entregado: "Entregado",
  finalizado: "Finalizado",
  descartado: "Descartado",
};

export type BadgeTone = "default" | "neutral" | "success" | "warning" | "danger";

export const HACKATHON_STATUS_TONE: Record<HackathonStatus, BadgeTone> = {
  aun_no_abre: "neutral",
  inscrito: "default",
  en_curso: "warning",
  entregado: "success",
  finalizado: "neutral",
  descartado: "danger",
};

export const MODALITIES = ["online", "presencial", "hibrida"] as const;
export type Modality = (typeof MODALITIES)[number];

export const MODALITY_LABEL: Record<Modality, string> = {
  online: "Online",
  presencial: "Presencial",
  hibrida: "Híbrida",
};

export const HACKATHON_RESULTS = ["ganador", "finalista", "participe", "no_entregue"] as const;
export type HackathonResult = (typeof HACKATHON_RESULTS)[number];

export const HACKATHON_RESULT_LABEL: Record<HackathonResult, string> = {
  ganador: "Ganador",
  finalista: "Finalista",
  participe: "Participé",
  no_entregue: "No entregué",
};

export const HACKATHON_RESULT_TONE: Record<HackathonResult, BadgeTone> = {
  ganador: "success",
  finalista: "default",
  participe: "neutral",
  no_entregue: "warning",
};

export const DATES_CONFIDENCE = ["confirmada", "estimada", "incierta"] as const;
export type DatesConfidence = (typeof DATES_CONFIDENCE)[number];

export const DATES_CONFIDENCE_LABEL: Record<DatesConfidence, string> = {
  confirmada: "Fechas confirmadas",
  estimada: "Fechas estimadas",
  incierta: "Fechas inciertas",
};

/** Zona horaria con la que se muestran y se interpretan las fechas sin hora. */
export const HACKATHON_TZ = "America/Bogota";
