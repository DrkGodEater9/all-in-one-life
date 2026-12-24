"use client";

import { Suspense, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { api } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Eye, EyeOff } from "lucide-react";

const schema = z.object({
  email: z.string().trim().min(1, "Ingresa tu email").email("Email inválido").max(254, "Email demasiado largo"),
  password: z.string().min(1, "Ingresa tu contraseña").max(256, "Contraseña demasiado larga"),
});

type FormValues = z.infer<typeof schema>;

/**
 * `useSearchParams()` obliga a Next a renderizar el árbol bajo un límite de
 * Suspense (si no, el build falla al prerenderizar /login). Separamos el
 * formulario del wrapper por eso, no por preferencia de estilo.
 */
function LoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [authError, setAuthError] = useState<string | null>(null);
  const [showPassword, setShowPassword] = useState(false);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<FormValues>({ resolver: zodResolver(schema) });

  async function onSubmit(values: FormValues) {
    setAuthError(null);
    try {
      await api.post("/auth/login", values);
      router.replace(searchParams.get("next") || "/");
      router.refresh();
    } catch (e) {
      setAuthError(e instanceof Error ? e.message : "No se pudo iniciar sesión");
    }
  }

  return (
    <main className="flex min-h-dvh items-center justify-center px-4">
      <div className="w-full max-w-sm">
        <div className="mb-8">
          <h1 className="text-4xl leading-none">Personal OS</h1>
          <p className="mt-2 text-sm text-text-2">
            Finanzas, salud, productividad y proyectos en un solo lugar.
          </p>
        </div>

        <form
          onSubmit={handleSubmit(onSubmit)}
          className="space-y-4 rounded-lg border border-border bg-surface p-6"
        >
          <div className="space-y-1.5">
            <Label htmlFor="email">Email</Label>
            <Input
              id="email"
              type="email"
              aria-invalid={Boolean(errors.email)}
              autoComplete="email"
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck={false}
              maxLength={254}
              placeholder="tu@email.com"
              {...register("email")}
            />
            {errors.email && (
              <p role="alert" className="text-xs text-danger">{errors.email.message}</p>
            )}
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="password">Contraseña</Label>
            <div className="relative">
              <Input
                id="password"
                type={showPassword ? "text" : "password"}
                className="pr-11"
                aria-invalid={Boolean(errors.password)}
                autoComplete="current-password"
                maxLength={256}
                placeholder="••••••••"
                {...register("password")}
              />
              <button
                type="button"
                onClick={() => setShowPassword((v) => !v)}
                aria-label={showPassword ? "Ocultar contraseña" : "Mostrar contraseña"}
                aria-pressed={showPassword}
                className="absolute inset-y-0 right-0 flex w-10 items-center justify-center rounded-md text-text-3 hover:text-text"
              >
                {showPassword ? <EyeOff className="h-4 w-4" aria-hidden /> : <Eye className="h-4 w-4" aria-hidden />}
              </button>
            </div>
            {errors.password && (
              <p role="alert" className="text-xs text-danger">{errors.password.message}</p>
            )}
          </div>

          {authError && (
            <p role="alert" className="rounded-md border border-danger/30 bg-danger/10 px-3 py-2 text-xs text-danger">
              {authError}
            </p>
          )}

          <Button type="submit" className="w-full" disabled={isSubmitting}>
            {isSubmitting ? "Entrando…" : "Entrar"}
          </Button>
        </form>

        <p className="mt-4 text-center text-xs text-text-3">
          No hay registro público. El usuario se crea desde Supabase.
        </p>
      </div>
    </main>
  );
}

export default function LoginPage() {
  return (
    <Suspense fallback={null}>
      <LoginForm />
    </Suspense>
  );
}
