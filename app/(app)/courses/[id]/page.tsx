import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { CourseDetailClient } from "@/components/modules/courses/CourseDetailClient";

export const metadata: Metadata = { title: "Curso" };

export default function CourseDetailPage({ params }: { params: { id: string } }) {
  const id = Number(params.id);
  if (!Number.isInteger(id) || id <= 0) notFound();

  return <CourseDetailClient courseId={id} />;
}
