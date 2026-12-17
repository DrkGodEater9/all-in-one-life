import type { Metadata } from "next";
import { PageHeader } from "@/components/layout/PageHeader";
import { CoursesClient } from "@/components/modules/courses/CoursesClient";

export const metadata: Metadata = { title: "Cursos" };

export default function CoursesPage({
  searchParams,
}: {
  searchParams: { open?: string };
}) {
  const open = Number(searchParams.open);
  return (
    <>
      <PageHeader
        title="Cursos"
        description="Becas y cursos con grupos, avance y lo que vas aprendiendo."
      />
      <CoursesClient initialOpenId={Number.isInteger(open) && open > 0 ? open : null} />
    </>
  );
}
