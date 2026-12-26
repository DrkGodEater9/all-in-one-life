"use client";

import * as React from "react";
import { useTheme } from "next-themes";
import { Moon, Sun } from "lucide-react";
import { Button } from "@/components/ui/button";
import { LIGHT_THEME_DISABLED_TITLE, LIGHT_THEME_ENABLED } from "@/lib/theme";
import { cn } from "@/lib/utils";

export function ThemeToggle({ className }: { className?: string }) {
  const { theme, setTheme } = useTheme();
  const [mounted, setMounted] = React.useState(false);

  React.useEffect(() => setMounted(true), []);

  const isLight = LIGHT_THEME_ENABLED && theme === "light";

  return (
    <Button
      variant="ghost"
      size="icon-sm"
      // Deshabilitado pero con puntero activo, para que se vea el título.
      className={cn(
        !LIGHT_THEME_ENABLED && "disabled:pointer-events-auto disabled:cursor-not-allowed disabled:hover:bg-transparent",
        className
      )}
      disabled={!LIGHT_THEME_ENABLED}
      onClick={() => setTheme(isLight ? "dark" : "light")}
      aria-label={
        !LIGHT_THEME_ENABLED ? LIGHT_THEME_DISABLED_TITLE : isLight ? "Activar tema oscuro" : "Activar tema claro"
      }
      title={!LIGHT_THEME_ENABLED ? LIGHT_THEME_DISABLED_TITLE : isLight ? "Tema oscuro" : "Tema claro"}
    >
      {/* Sin icono hasta montar: evita el mismatch de hidratación. */}
      {mounted ? (
        isLight ? (
          <Moon className="h-4 w-4" />
        ) : (
          <Sun className="h-4 w-4" />
        )
      ) : (
        <span className="h-4 w-4" />
      )}
    </Button>
  );
}
