/**
 * Proveedores de IA que el usuario puede elegir para su asistente. Todos
 * exponen la API de chat compatible con OpenAI (`/chat/completions` con
 * herramientas), así que un solo cliente (`openai-compatible.ts`) sirve para
 * todos. OpenRouter además da acceso a modelos de muchos otros proveedores.
 *
 * `defaultModel` es solo la sugerencia inicial: el usuario puede escribir el
 * modelo que quiera de su proveedor.
 */
export const LLM_PROVIDERS = {
  openai: {
    label: "OpenAI",
    baseUrl: "https://api.openai.com/v1",
    defaultModel: "gpt-4.1-mini",
    keyUrl: "https://platform.openai.com/api-keys",
  },
  gemini: {
    label: "Google Gemini",
    baseUrl: "https://generativelanguage.googleapis.com/v1beta/openai",
    defaultModel: "gemini-2.5-flash",
    keyUrl: "https://aistudio.google.com/apikey",
  },
  groq: {
    label: "Groq",
    baseUrl: "https://api.groq.com/openai/v1",
    defaultModel: "llama-3.3-70b-versatile",
    keyUrl: "https://console.groq.com/keys",
  },
  openrouter: {
    label: "OpenRouter (muchos modelos)",
    baseUrl: "https://openrouter.ai/api/v1",
    defaultModel: "openai/gpt-4.1-mini",
    keyUrl: "https://openrouter.ai/keys",
  },
  mistral: {
    label: "Mistral",
    baseUrl: "https://api.mistral.ai/v1",
    defaultModel: "mistral-small-latest",
    keyUrl: "https://console.mistral.ai/api-keys",
  },
  deepseek: {
    label: "DeepSeek",
    baseUrl: "https://api.deepseek.com/v1",
    defaultModel: "deepseek-chat",
    keyUrl: "https://platform.deepseek.com/api_keys",
  },
} as const;

export type LlmProviderId = keyof typeof LLM_PROVIDERS;

export const LLM_PROVIDER_IDS = Object.keys(LLM_PROVIDERS) as [LlmProviderId, ...LlmProviderId[]];

export const isLlmProviderId = (v: string): v is LlmProviderId => v in LLM_PROVIDERS;
