import crypto from "node:crypto";
import type { NextRequest } from "next/server";
import type { User } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/server";
import { forbidden, toErrorResponse, unauthorized } from "@/lib/http";
import { currentUserId, runAsUser } from "@/lib/user-context";
import { prismaAdmin } from "@/lib/db";
import { scopeAllows } from "@/lib/token-scopes";

/** Usuario autenticado o null. Para Server Components. */
export async function getUser(): Promise<User | null> {
  const supabase = createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  return user;
}

/** Usuario autenticado; lanza 401 si no hay sesión. */
export async function requireUser(): Promise<User> {
  const user = await getUser();
  if (!user) throw unauthorized();
  return user;
}

/** Prefijo de los tokens personales; permite reconocerlos y filtrar ruido. */
export const API_TOKEN_PREFIX = "pos_";

export function hashApiToken(token: string): string {
  return crypto.createHash("sha256").update(token).digest("hex");
}

/**
 * Usuario dueño del token `Authorization: Bearer pos_…`, o null si no viene
 * uno válido. Busca con `prismaAdmin` porque aún no hay usuario en contexto
 * (justo eso es lo que se está resolviendo).
 */
async function userFromBearer(req: NextRequest): Promise<User | null> {
  const match = /^Bearer\s+(pos_[A-Za-z0-9_-]{20,200})$/.exec(req.headers.get("authorization") ?? "");
  if (!match) return null;
  const row = await prismaAdmin.apiToken.findUnique({
    where: { tokenHash: hashApiToken(match[1]) },
    select: { id: true, userId: true, scopes: true },
  });
  if (!row?.userId) return null;
  if (!scopeAllows(row.scopes, new URL(req.url).pathname, req.method)) {
    throw forbidden("Este token no tiene permiso para esta operación");
  }
  void prismaAdmin.apiToken
    .update({ where: { id: row.id }, data: { lastUsedAt: new Date() } })
    .catch(() => undefined);
  return { id: row.userId } as User;
}

type RouteContext<P> = {
  req: NextRequest;
  user: User;
  params: P;
  searchParams: URLSearchParams;
};

/**
 * Envoltura estándar para toda API route: exige sesión, captura ZodError/ApiError
 * y devuelve el error en el formato común { error, details }.
 *
 *   export const GET = withAuth(async ({ searchParams }) => ok(await ...));
 */
export function withAuth<P extends Record<string, string | string[]> = Record<string, string>>(
  handler: (ctx: RouteContext<P>) => Promise<Response>,
  /** `sessionOnly`: solo sesión de navegador, nunca token (gestión de tokens). */
  options: { sessionOnly?: boolean } = {}
) {
  return async (req: NextRequest, segment?: { params: P }): Promise<Response> => {
    try {
      // Llamada interna (el agente de Telegram invoca las rutas en proceso):
      // ya hay dueño en contexto porque el servidor lo fijó con `runAsUser`.
      // Una petición HTTP nunca llega con contexto, así que esto no abre nada.
      const internal = !options.sessionOnly ? currentUserId() : undefined;
      const user =
        (internal ? ({ id: internal } as User) : null) ||
        (!options.sessionOnly && (await userFromBearer(req))) ||
        (await requireUser());
      const searchParams = new URL(req.url).searchParams;
      // Todo lo que el handler haga con `prisma` queda limitado a este usuario.
      return await runAsUser(user.id, () =>
        handler({
          req,
          user,
          params: (segment?.params ?? {}) as P,
          searchParams,
        })
      );
    } catch (error) {
      return toErrorResponse(error);
    }
  };
}

/** Igual que withAuth pero sin exigir sesión (cron, login). */
export function withRoute<P extends Record<string, string | string[]> = Record<string, string>>(
  handler: (ctx: Omit<RouteContext<P>, "user">) => Promise<Response>
) {
  return async (req: NextRequest, segment?: { params: P }): Promise<Response> => {
    try {
      const searchParams = new URL(req.url).searchParams;
      return await handler({
        req,
        params: (segment?.params ?? {}) as P,
        searchParams,
      });
    } catch (error) {
      return toErrorResponse(error);
    }
  };
}

/** Valida el header Authorization de los cron jobs de Vercel. */
export function assertCronSecret(req: NextRequest) {
  const expected = process.env.CRON_SECRET;
  // Genérico y sin exponer si CRON_SECRET está configurado o no: esta ruta
  // es la única que no exige sesión, así que la responde cualquiera y no
  // conviene que el mensaje delate detalles de configuración del servidor.
  const unauthorizedResponse = () => unauthorized("No autorizado");
  if (!expected) throw unauthorizedResponse();

  const provided = req.headers.get("authorization") ?? "";
  const expectedHeader = `Bearer ${expected}`;
  const a = Buffer.from(provided);
  const b = Buffer.from(expectedHeader);
  // Comparación en tiempo constante: un `!==` normal corta en la primera
  // diferencia de byte, filtrando por temporización cuánto del secreto
  // acertó un intento. timingSafeEqual exige igual longitud, así que se
  // compara el largo aparte (eso sí es seguro de filtrar).
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    throw unauthorizedResponse();
  }
}
