import type { Metadata } from "next";
import { PageHeader } from "@/components/layout/PageHeader";
import { TasksClient } from "@/components/modules/tasks/TasksClient";

export const metadata: Metadata = {
  title: "Tareas",
};

export default function TasksPage() {
  return (
    <>
      <PageHeader
        title="Tareas"
        description="Matriz de Eisenhower, lista completa y tablero por etiquetas. Arrastra una tarea para moverla."
      />
      <TasksClient />
    </>
  );
}
