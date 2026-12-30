import type { DatesConfidence, HackathonResult, HackathonStatus, Modality } from "./constants";

/** Las fechas viajan como ISO 8601 UTC (o null si no se sabe). */
export interface Hackathon {
  id: number;
  slug: string | null;
  name: string;
  organizer: string | null;
  modality: Modality;
  location: string | null;
  url: string | null;
  signupUrl: string | null;
  platform: string | null;
  status: HackathonStatus;
  applied: boolean;
  appliedAt: string | null;
  signupOpensAt: string | null;
  signupClosesAt: string | null;
  startsAt: string | null;
  endsAt: string | null;
  submissionDueAt: string | null;
  finalsStartsAt: string | null;
  finalsEndsAt: string | null;
  resultsAt: string | null;
  result: HackathonResult | null;
  projectUrl: string | null;
  repoUrl: string | null;
  demoUrl: string | null;
  teammates: string | null;
  learnings: string | null;
  teamSize: string | null;
  theme: string | null;
  prizes: string | null;
  eligibility: string | null;
  answersSent: string | null;
  pending: string[];
  datesConfidence: DatesConfidence;
  notes: string | null;
  createdAt: string;
  updatedAt: string;
}
