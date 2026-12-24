"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  BookOpen,
  Briefcase,
  Calendar,
  CircleCheck,
  Dumbbell,
  GraduationCap,
  Home,
  Lightbulb,
  Pill,
  Library,
  NotebookPen,
  PanelLeftClose,
  PanelLeftOpen,
  Salad,
  Settings,
  Trophy,
  Wallet,
  type LucideIcon,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { ThemeToggle } from "@/components/theme-toggle";
import { useModulePrefs } from "@/components/layout/ModulePrefs";

export interface NavItem {
  href: string;
  label: string;
  icon: LucideIcon;
}

/** Navegación principal. La reutilizan BottomNav y Header. */
export const NAV_ITEMS: NavItem[] = [
  { href: "/", label: "Home", icon: Home },
  { href: "/finance", label: "Finanzas", icon: Wallet },
  { href: "/nutrition", label: "Nutrición", icon: Salad },
  { href: "/gym", label: "Gym", icon: Dumbbell },
  { href: "/medications", label: "Medicamentos", icon: Pill },
  { href: "/calendar", label: "Calendario", icon: Calendar },
  { href: "/tasks", label: "Tareas", icon: CircleCheck },
  { href: "/projects", label: "Proyectos", icon: Lightbulb },
  { href: "/blog", label: "Blog", icon: NotebookPen },
  { href: "/concepts", label: "Conceptos", icon: BookOpen },
  { href: "/courses", label: "Cursos", icon: GraduationCap },
  { href: "/jobs", label: "Empleo", icon: Briefcase },
  { href: "/hackathons", label: "Hackatones", icon: Trophy },
  { href: "/pensum", label: "Pensum", icon: Library },
];

export const SETTINGS_ITEM: NavItem = {
  href: "/settings",
  label: "Configuración",
  icon: Settings,
};

/** Los items del menú sin los módulos que el usuario apagó (Home y Configuración nunca se ocultan). */
export function useVisibleNavItems(): NavItem[] {
  const { isHidden } = useModulePrefs();
  return React.useMemo(
    () => NAV_ITEMS.filter((item) => item.href === "/" || !isHidden(item.href.slice(1))),
    [isHidden]
  );
}

/** `/` exige coincidencia exacta; el resto usa prefijo. */
export function isNavItemActive(pathname: string | null, href: string) {
  if (!pathname) return false;
  return href === "/" ? pathname === "/" : pathname.startsWith(href);
}

function NavLink({
  item,
  active,
  collapsed = false,
}: {
  item: NavItem;
  active: boolean;
  collapsed?: boolean;
}) {
  const Icon = item.icon;
  return (
    <Link
      href={item.href}
      aria-current={active ? "page" : undefined}
      title={collapsed ? item.label : undefined}
      aria-label={collapsed ? item.label : undefined}
      className={cn(
        "flex items-center gap-2.5 rounded-md px-2.5 py-2 text-sm transition-colors",
        collapsed && "justify-center",
        active
          ? "bg-accent-soft text-accent"
          : "text-text-2 hover:bg-surface-2 hover:text-text"
      )}
    >
      <Icon className="h-4 w-4 shrink-0" strokeWidth={1.75} />
      {!collapsed && <span className="truncate">{item.label}</span>}
    </Link>
  );
}

export interface SidebarProps {
  collapsed?: boolean;
  onToggle?: () => void;
}

export function Sidebar({ collapsed = false, onToggle }: SidebarProps) {
  const pathname = usePathname();
  const items = useVisibleNavItems();

  return (
    <aside
      data-glass="bar"
      className={cn(
        "fixed inset-y-0 left-0 z-40 hidden flex-col border-r border-border bg-surface transition-[width] duration-200 md:flex",
        collapsed ? "w-[68px]" : "w-[240px]"
      )}
    >
      <div
        className={cn(
          "flex h-14 shrink-0 items-center",
          collapsed ? "justify-center px-3" : "px-5"
        )}
      >
        <Link
          href="/"
          title="Personal OS"
          className="text-xl tracking-tight text-text transition-colors hover:text-accent"
        >
          {collapsed ? "P" : "Personal OS"}
        </Link>
      </div>

      <nav className="flex-1 space-y-0.5 overflow-y-auto overflow-x-hidden px-3 py-2">
        {items.map((item) => (
          <NavLink
            key={item.href}
            item={item}
            collapsed={collapsed}
            active={isNavItemActive(pathname, item.href)}
          />
        ))}
      </nav>

      <div className="shrink-0 border-t border-border px-3 py-3">
        <NavLink
          item={SETTINGS_ITEM}
          collapsed={collapsed}
          active={isNavItemActive(pathname, SETTINGS_ITEM.href)}
        />
        <div
          className={cn(
            "mt-2 flex items-center gap-2 px-2.5 pt-2",
            collapsed ? "flex-col" : "justify-between"
          )}
        >
          {!collapsed && (
            <span className="truncate text-xs text-text-3">Cuenta personal</span>
          )}
          <ThemeToggle />
        </div>
        {onToggle && (
          <button
            type="button"
            onClick={onToggle}
            aria-label={collapsed ? "Expandir menú" : "Contraer menú"}
            title={collapsed ? "Expandir menú" : "Contraer menú"}
            className={cn(
              "mt-2 flex w-full items-center gap-2.5 rounded-md px-2.5 py-2 text-sm text-text-2 transition-colors hover:bg-surface-2 hover:text-text",
              collapsed && "justify-center"
            )}
          >
            {collapsed ? (
              <PanelLeftOpen className="h-4 w-4 shrink-0" strokeWidth={1.75} />
            ) : (
              <>
                <PanelLeftClose className="h-4 w-4 shrink-0" strokeWidth={1.75} />
                <span className="truncate">Contraer</span>
              </>
            )}
          </button>
        )}
      </div>
    </aside>
  );
}
