import type { Metadata, Viewport } from "next";
import { Inter, JetBrains_Mono } from "next/font/google";
import { ThemeProvider } from "@/components/theme-provider";
import { Toaster } from "@/components/ui/toaster";
import { ConfirmHost } from "@/components/ui/confirm";
import { PALETTE_INIT_SCRIPT } from "@/lib/palette";
import { LIGHT_THEME_ENABLED } from "@/lib/theme";
import "./globals.css";

const inter = Inter({
  subsets: ["latin"],
  variable: "--font-inter",
  display: "swap",
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ["latin"],
  variable: "--font-jetbrains-mono",
  display: "swap",
});

export const metadata: Metadata = {
  title: "Personal OS",
  description: "Finanzas, salud, productividad y proyectos en un solo lugar.",
  manifest: "/manifest.webmanifest",
  icons: {
    // iOS ignora el SVG: necesita un PNG para el ícono de la pantalla de inicio.
    apple: "/icons/apple-touch-icon.png",
  },
  appleWebApp: {
    capable: true,
    title: "Personal OS",
    statusBarStyle: "black-translucent",
  },
};

export const viewport: Viewport = {
  themeColor: "#0F0F11",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html
      lang="es"
      suppressHydrationWarning
      className={`${inter.variable} ${jetbrainsMono.variable}`}
    >
      <head>
        {/* Aplica la paleta elegida antes de pintar, para que no parpadee la clásica. */}
        <script dangerouslySetInnerHTML={{ __html: PALETTE_INIT_SCRIPT }} />
        {/*
          Favicon fijo en el <head> del layout raíz, fuera del API de metadata.
          Con `app/icon.svg` o `metadata.icons`, Next re-escribe esas etiquetas
          en cada navegación entre páginas con su propio `metadata` (cada
          módulo tiene el suyo) y el navegador termina mostrando la pestaña sin
          ícono. Estas etiquetas las renderiza solo el layout, que no se
          vuelve a montar al navegar.
        */}
        <link rel="icon" href="/icons/icon.svg" type="image/svg+xml" />
        <link rel="icon" href="/icons/icon-192.png" type="image/png" sizes="192x192" />
        <link rel="shortcut icon" href="/icons/icon-192.png" />
      </head>
      <body>
        <ThemeProvider
          attribute="class"
          defaultTheme="dark"
          enableSystem={false}
          forcedTheme={LIGHT_THEME_ENABLED ? undefined : "dark"}
          disableTransitionOnChange
        >
          {children}
          <ConfirmHost />
          <Toaster />
        </ThemeProvider>
      </body>
    </html>
  );
}
