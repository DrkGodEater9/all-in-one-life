import * as React from "react";
import { act, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeAll, describe, expect, it, vi } from "vitest";

const get = vi.hoisted(() => vi.fn());
vi.mock("@/lib/api", async (original) => ({
  ...(await original<typeof import("@/lib/api")>()),
  api: { get, post: vi.fn(), put: vi.fn(), patch: vi.fn(), delete: vi.fn() },
}));
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn() }),
  usePathname: () => "/",
  useSearchParams: () => new URLSearchParams(),
}));

import { AssetsTab } from "@/components/modules/finance/assets-tab";
import { DebtsTab } from "@/components/modules/finance/debts-tab";
import { CreditLinesTab } from "@/components/modules/finance/credit-lines-tab";
import { FinanceClient } from "@/components/modules/finance/finance-client";
import { GymClient } from "@/components/modules/gym/GymClient";
import { WorkoutsTab } from "@/components/modules/gym/WorkoutsTab";
import { MeasurementsTab } from "@/components/modules/gym/MeasurementsTab";
import { ProgressTab } from "@/components/modules/gym/ProgressTab";
import { ActiveWorkout } from "@/components/modules/gym/ActiveWorkout";
import { ApplicationsTab } from "@/components/modules/jobs/ApplicationsTab";
import { PortalsTab } from "@/components/modules/jobs/PortalsTab";
import { HackathonsClient } from "@/components/modules/hackathons/HackathonsClient";
import { TasksClient } from "@/components/modules/tasks/TasksClient";
import { PensumClient } from "@/components/modules/pensum/PensumClient";
import { ConceptsClient } from "@/components/modules/concepts/ConceptsClient";
import { BlogClient } from "@/components/modules/blog/BlogClient";
import { CoursesClient } from "@/components/modules/courses/CoursesClient";
import { CourseDetailClient } from "@/components/modules/courses/CourseDetailClient";
import { ProjectsClient } from "@/components/modules/projects/ProjectsClient";
import { ProjectDetailClient } from "@/components/modules/projects/ProjectDetailClient";
import { ConfigTab } from "@/components/modules/medications/ConfigTab";
import { TodayTab } from "@/components/modules/medications/TodayTab";
import { McpSection } from "@/components/modules/settings/McpSection";
import { AgentSection } from "@/components/modules/settings/AgentSection";
import { TelegramSection } from "@/components/modules/settings/TelegramSection";
import { BalanceWidget } from "@/components/modules/dashboard/balance-widget";
import { WidgetRetryContext } from "@/components/modules/dashboard/widget-shell";

beforeAll(() => {
  window.matchMedia ??= (query: string) =>
    ({ matches: false, media: query, addEventListener() {}, removeEventListener() {} }) as unknown as MediaQueryList;
  global.ResizeObserver ??= class {
    observe() {}
    unobserve() {}
    disconnect() {}
  };
});

const noop = () => {};
const CASES: [string, () => React.ReactElement][] = [
  ["activos", () => <AssetsTab reloadKey={0} onChanged={noop} />],
  ["deudas", () => <DebtsTab reloadKey={0} onChanged={noop} />],
  ["líneas de crédito", () => <CreditLinesTab reloadKey={0} onChanged={noop} />],
  ["finanzas", () => <FinanceClient />],
  ["gym: rutinas", () => <GymClient />],
  ["gym: entrenos", () => <WorkoutsTab />],
  ["gym: medidas", () => <MeasurementsTab />],
  ["gym: progreso", () => <ProgressTab />],
  ["gym: entreno activo", () => <ActiveWorkout workoutId={1} />],
  ["empleo: postulaciones", () => <ApplicationsTab reloadKey={0} />],
  ["empleo: portales", () => <PortalsTab />],
  ["hackatones", () => <HackathonsClient />],
  ["tareas", () => <TasksClient />],
  ["pensum", () => <PensumClient />],
  ["conceptos", () => <ConceptsClient />],
  ["blog", () => <BlogClient />],
  ["cursos", () => <CoursesClient />],
  ["curso", () => <CourseDetailClient courseId={1} />],
  ["proyectos", () => <ProjectsClient />],
  ["proyecto", () => <ProjectDetailClient projectId={1} />],
  ["medicamentos: configurar", () => <ConfigTab />],
  ["medicamentos: hoy", () => <TodayTab reloadKey={0} />],
  ["ajustes: tokens", () => <McpSection />],
  ["ajustes: modelo", () => <AgentSection />],
  ["ajustes: telegram", () => <TelegramSection />],
  [
    "home: card de saldo",
    function Widget() {
      const [n, setN] = React.useState(0);
      return (
        <WidgetRetryContext.Provider value={() => setN(n + 1)}>
          <BalanceWidget key={n} />
        </WidgetRetryContext.Provider>
      );
    } as () => React.ReactElement,
  ],
];

const settle = () => act(() => new Promise<void>((r) => setTimeout(r, 30)));

describe("si la carga falla, se ve el error y Reintentar vuelve a pedir", () => {
  it.each(CASES)("%s", async (_name, Component) => {
    const user = userEvent.setup();
    get.mockReset();
    get.mockImplementation(() => Promise.reject(new Error("caído")));
    render(<Component />);
    await settle();

    const [retry] = screen.getAllByRole("button", { name: "Reintentar" });
    const before = get.mock.calls.length;
    await settle();
    expect(get.mock.calls.length).toBe(before); // sin bucle de recargas

    await user.click(retry);
    await settle();
    expect(get.mock.calls.length).toBeGreaterThan(before);
  });
});
