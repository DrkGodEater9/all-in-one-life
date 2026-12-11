import { z } from "zod";
import {
  API_CATALOG,
  CATALOG_MODULES,
  MODULE_TITLE,
  pathParamSchema,
  pathParams,
  requiredScope,
  type ApiEndpoint,
} from "@/lib/api-catalog";
import { objectShape, toJsonSchema, type JsonSchema } from "@/lib/zod-json-schema";

const errorResponse = (description: string) => ({
  description,
  content: { "application/json": { schema: { $ref: "#/components/schemas/Error" } } },
});

function operation(e: ApiEndpoint) {
  const scope = requiredScope(e);
  const parameters = [
    ...pathParams(e.path).map((name) => ({
      name,
      in: "path",
      required: true,
      schema: toJsonSchema(pathParamSchema(name)),
    })),
    ...Object.entries(e.query ? objectShape(e.query) : {}).map(([name, schema]) => ({
      name,
      in: "query",
      required: !(schema as z.ZodTypeAny).isOptional(),
      schema: toJsonSchema(schema as z.ZodTypeAny),
    })),
  ];

  return {
    operationId: e.name,
    summary: e.summary,
    description: `Scope requerido: \`${scope}\`.`,
    tags: [MODULE_TITLE[e.module]],
    "x-scope": scope,
    ...(parameters.length && { parameters }),
    ...(e.body && {
      requestBody: {
        required: true,
        content: { "application/json": { schema: toJsonSchema(e.body) } },
      },
    }),
    responses: {
      [e.method === "POST" ? "201" : "200"]: {
        description: "OK",
        content: { "application/json": { schema: { type: "object" } as JsonSchema } },
      },
      "400": errorResponse("Datos inválidos (`details` trae los errores de validación por campo)"),
      "401": errorResponse("Sin token o token inválido"),
      "403": errorResponse(`El token no tiene el scope \`${scope}\``),
      ...(pathParams(e.path).length && { "404": errorResponse("No existe (o no es tuyo)") }),
    },
  };
}

/** Especificación OpenAPI 3.1 de la API externa, generada desde el catálogo. */
export function buildOpenApiSpec(serverUrl: string) {
  const paths: Record<string, Record<string, unknown>> = {};
  for (const e of API_CATALOG) {
    const key = `/api${e.path}`;
    paths[key] ??= {};
    paths[key][e.method.toLowerCase()] = operation(e);
  }

  return {
    openapi: "3.1.0",
    info: {
      title: "Personal OS API",
      version: "1.0.0",
      description: [
        "API externa de Personal OS. Autenticación: `Authorization: Bearer pos_…` (token personal creado en Configuración).",
        "Un token con scopes solo accede a sus módulos: `<módulo>:read` permite GET y `<módulo>:write` además POST/PATCH/PUT/DELETE.",
        "Fechas de día `YYYY-MM-DD`, horas `HH:mm` (24 h), montos en COP sin separadores. PATCH modifica solo los campos enviados.",
        "Errores: `{ error, details? }` con 400, 401, 403 o 404.",
      ].join("\n\n"),
    },
    servers: [{ url: serverUrl }],
    security: [{ bearerAuth: [] }],
    tags: CATALOG_MODULES.map((m) => ({ name: MODULE_TITLE[m] })),
    paths,
    components: {
      securitySchemes: {
        bearerAuth: { type: "http", scheme: "bearer", description: "Token personal `pos_…`" },
      },
      schemas: {
        Error: {
          type: "object",
          properties: { error: { type: "string" }, details: {} },
          required: ["error"],
        },
      },
    },
  };
}
