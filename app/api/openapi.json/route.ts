import { withRoute } from "@/lib/auth";
import { ok } from "@/lib/http";
import { buildOpenApiSpec } from "@/lib/openapi";

/**
 * GET /api/openapi.json — especificación OpenAPI de la API externa, para que
 * un agente descubra las operaciones. Pública: describe la forma de la API,
 * no expone datos (cada operación sigue exigiendo token).
 */
export const GET = withRoute(async ({ req }) => {
  return ok(buildOpenApiSpec(new URL(req.url).origin));
});
