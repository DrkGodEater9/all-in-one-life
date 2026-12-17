import { notFound, redirect } from "next/navigation";

/** El detalle vive en un modal de /courses; esta ruta solo redirige por si hay enlaces viejos. */
export default function CourseDetailPage({ params }: { params: { id: string } }) {
  const id = Number(params.id);
  if (!Number.isInteger(id) || id <= 0) notFound();
  redirect(`/courses?open=${id}`);
}
