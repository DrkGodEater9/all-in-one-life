export interface CourseProgress {
  total: number;
  done: number;
  percent: number;
}

export interface CourseSummary {
  id: number;
  name: string;
  description: string | null;
  imageUrl: string | null;
  platformUrl: string | null;
  credUser: string | null;
  credNotes: string | null;
  hasCredentials: boolean;
  progress: CourseProgress;
}

export interface CourseNode {
  id: number;
  courseId: number;
  parentId: number | null;
  title: string;
  done: boolean;
  learned: string | null;
  url: string | null;
  position: number;
}

export interface CourseDetail {
  id: number;
  name: string;
  description: string | null;
  imageUrl: string | null;
  platformUrl: string | null;
  credUser: string | null;
  credPassword: string | null;
  credNotes: string | null;
  nodes: CourseNode[];
  progress: CourseProgress;
}

export interface CourseFormValues {
  name: string;
  description: string | null;
  imageUrl: string | null;
  platformUrl: string | null;
  credUser: string | null;
  credPassword: string | null;
  credNotes: string | null;
}

export function errorDescription(e: unknown) {
  return e instanceof Error && e.message ? e.message : "Intenta de nuevo";
}
