import { z } from "zod";

/**
 * Zod → JSON Schema para el subconjunto que usan los esquemas de la API
 * (objetos, textos, números, enums, arrays, uniones, opcionales, refine/
 * transform). Lo usan la especificación OpenAPI y las herramientas del agente;
 * así ambos describen exactamente lo que valida cada ruta.
 *
 * Los `transform`/`refine` se describen por su entrada (lo que el cliente
 * envía), no por su salida.
 */
export type JsonSchema = Record<string, unknown>;

export function toJsonSchema(schema: z.ZodTypeAny): JsonSchema {
  const out = convert(schema);
  const description = schema.description;
  return description ? { ...out, description } : out;
}

function convert(schema: z.ZodTypeAny): JsonSchema {
  if (schema instanceof z.ZodOptional || schema instanceof z.ZodDefault) {
    const inner = toJsonSchema(schema._def.innerType);
    return schema instanceof z.ZodDefault ? { ...inner, default: schema._def.defaultValue() } : inner;
  }
  if (schema instanceof z.ZodNullable) {
    return { anyOf: [toJsonSchema(schema._def.innerType), { type: "null" }] };
  }
  if (schema instanceof z.ZodEffects) return toJsonSchema(schema._def.schema);
  if (schema instanceof z.ZodObject) {
    const properties: Record<string, JsonSchema> = {};
    const required: string[] = [];
    for (const [key, value] of Object.entries(schema.shape as z.ZodRawShape)) {
      properties[key] = toJsonSchema(value);
      if (!value.isOptional()) required.push(key);
    }
    return { type: "object", properties, ...(required.length && { required }) };
  }
  if (schema instanceof z.ZodString) {
    const out: JsonSchema = { type: "string" };
    for (const check of schema._def.checks) {
      if (check.kind === "min") out.minLength = check.value;
      else if (check.kind === "max") out.maxLength = check.value;
      else if (check.kind === "regex") out.pattern = check.regex.source;
      else if (check.kind === "url") out.format = "uri";
      else if (check.kind === "datetime") out.format = "date-time";
    }
    return out;
  }
  if (schema instanceof z.ZodNumber) {
    const out: JsonSchema = { type: "number" };
    for (const check of schema._def.checks) {
      if (check.kind === "int") out.type = "integer";
      else if (check.kind === "min") out[check.inclusive ? "minimum" : "exclusiveMinimum"] = check.value;
      else if (check.kind === "max") out[check.inclusive ? "maximum" : "exclusiveMaximum"] = check.value;
    }
    return out;
  }
  if (schema instanceof z.ZodBoolean) return { type: "boolean" };
  if (schema instanceof z.ZodEnum) return { type: "string", enum: [...schema._def.values] };
  if (schema instanceof z.ZodLiteral) return { const: schema._def.value };
  if (schema instanceof z.ZodArray) {
    const out: JsonSchema = { type: "array", items: toJsonSchema(schema._def.type) };
    if (schema._def.minLength) out.minItems = schema._def.minLength.value;
    if (schema._def.maxLength) out.maxItems = schema._def.maxLength.value;
    return out;
  }
  if (schema instanceof z.ZodUnion) {
    return { anyOf: (schema._def.options as z.ZodTypeAny[]).map(toJsonSchema) };
  }
  return {};
}

/** Las claves de un esquema de objeto, aunque venga envuelto en refine/optional. */
export function objectShape(schema: z.ZodTypeAny): z.ZodRawShape {
  if (schema instanceof z.ZodObject) return schema.shape;
  if (schema instanceof z.ZodEffects) return objectShape(schema._def.schema);
  if (schema instanceof z.ZodOptional || schema instanceof z.ZodNullable) {
    return objectShape(schema._def.innerType);
  }
  return {};
}
