import { z } from "zod";
import type { AgentConfig } from "@prisma/client";
import { withAuth } from "@/lib/auth";
import { ApiError, badRequest, ok } from "@/lib/http";
import { prisma } from "@/lib/db";
import { requireUserId } from "@/lib/user-context";
import { encryptSecret } from "@/lib/secret-box";
import { LlmApiError, verifyApiKey } from "@/lib/agent/openai-compatible";
import { LLM_PROVIDERS, LLM_PROVIDER_IDS } from "@/lib/agent/providers";

// Configuración del modelo de IA: solo con sesión de navegador (`sessionOnly`).
// La API key se guarda cifrada y nunca se devuelve; solo sus últimos 4 caracteres.

const putSchema = z.object({
  provider: z.enum(LLM_PROVIDER_IDS),
  model: z.string().trim().min(1, "Escribe el modelo").max(120),
  /** Omitida = conservar la key guardada (p. ej. al cambiar solo el modelo). */
  apiKey: z.string().trim().min(8, "Esa API key es muy corta").max(500).optional(),
});

function toDTO(row: AgentConfig | null) {
  if (!row) return { configured: false as const };
  return {
    configured: true as const,
    provider: row.provider,
    model: row.model,
    keyHint: row.keyHint,
    updatedAt: row.updatedAt,
  };
}

/** GET /api/agent/config — proveedor y modelo, sin la key. */
export const GET = withAuth(async () => ok(toDTO(await prisma.agentConfig.findFirst())), {
  sessionOnly: true,
});

/**
 * PUT /api/agent/config — guarda proveedor, modelo y (si viene) la API key.
 * Una key nueva se comprueba contra el proveedor antes de guardarla.
 */
export const PUT = withAuth(
  async ({ req }) => {
    const { provider, model, apiKey } = putSchema.parse(await req.json());
    const existing = await prisma.agentConfig.findFirst();

    if (!apiKey && (!existing || existing.provider !== provider)) {
      throw badRequest("Pega la API key de ese proveedor");
    }

    if (apiKey) {
      try {
        await verifyApiKey(LLM_PROVIDERS[provider].baseUrl, apiKey);
      } catch (error) {
        if (error instanceof LlmApiError && (error.status === 401 || error.status === 403)) {
          throw badRequest("El proveedor rechazó esa API key");
        }
        throw new ApiError(502, "No se pudo comprobar la API key con el proveedor; intenta de nuevo");
      }
    }

    const data = {
      provider,
      model,
      ...(apiKey ? { apiKeyEnc: encryptSecret(apiKey), keyHint: apiKey.slice(-4) } : {}),
    };
    const row = existing
      ? await prisma.agentConfig.update({ where: { id: existing.id }, data })
      : await prisma.agentConfig.upsert({
          where: { userId: requireUserId() },
          create: { provider, model, apiKeyEnc: encryptSecret(apiKey!), keyHint: apiKey!.slice(-4) },
          update: data,
        });
    return ok(toDTO(row));
  },
  { sessionOnly: true }
);

/** DELETE /api/agent/config — borra la configuración (y la key). */
export const DELETE = withAuth(
  async () => {
    await prisma.agentConfig.deleteMany({});
    return ok({ success: true });
  },
  { sessionOnly: true }
);
