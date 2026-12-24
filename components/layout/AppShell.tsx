"use client";

import * as React from "react";
import { Sidebar } from "@/components/layout/Sidebar";
import { BottomNav } from "@/components/layout/BottomNav";
import { Header } from "@/components/layout/Header";
import { usePathname } from "next/navigation";
import { ModulePrefsProvider } from "@/components/layout/ModulePrefs";
import { cn } from "@/lib/utils";

export interface AppShellProps {
  children: React.ReactNode;
}

const STORAGE_KEY = "sidebar-collapsed";

export function AppShell({ children }: AppShellProps) {
  const [collapsed, setCollapsed] = React.useState(false);
  // El tablero del Home aprovecha todo el ancho; el resto de módulos se queda legible.
  const wide = usePathname() === "/";

  React.useEffect(() => {
    try {
      setCollapsed(localStorage.getItem(STORAGE_KEY) === "1");
    } catch {}
  }, []);

  const toggle = React.useCallback(() => {
    setCollapsed((prev) => {
      const next = !prev;
      try {
        localStorage.setItem(STORAGE_KEY, next ? "1" : "0");
      } catch {}
      return next;
    });
  }, []);

  return (
    <ModulePrefsProvider>
    <div className="app-shell min-h-screen min-h-[100dvh] bg-bg text-text">
      <Sidebar collapsed={collapsed} onToggle={toggle} />
      <main
        className={cn(
          "min-h-screen min-h-[100dvh] pb-[calc(5rem+env(safe-area-inset-bottom))] transition-[padding] duration-200 md:pb-0",
          collapsed ? "md:pl-[68px]" : "md:pl-[240px]"
        )}
      >
        <Header />
        <div className={cn("mx-auto overflow-x-clip px-4 py-6 md:px-8", wide ? "max-w-[1800px]" : "max-w-6xl")}>{children}</div>
      </main>
      <BottomNav />
    </div>
    </ModulePrefsProvider>
  );
}

export default AppShell;
