# Fase 2 — Agente de Telegram

```
Telegram ──POST──▶ /api/telegram/bot/<id> ──▶ runAgent() ──▶ LlmProvider
              (bot propio: secreto + chat vinculado)  │  ▲
                                                 ▼  │ resultado
                                              TOOLS (lib/agent/tools.ts) ──▶ API routes en proceso ──▶ Prisma
Vercel Cron ──▶ /api/cron/reminders ──▶ sendMessage()  (avisos salientes)
```

| Pieza | Dónde | Estado |
|---|---|---|
| Cliente Bot API (`sendMessage`, `setWebhook`, validación de secreto/chat) | `lib/telegram/client.ts` | listo |
| Bot propio por usuario: conectar, vincular chat, desconectar | `app/api/telegram/bot/**`, Configuración → *Bot de Telegram* | listo |
| Token del bot cifrado (AES-256-GCM) | `lib/secret-box.ts` | listo |
| Webhook por bot (`/api/telegram/bot/[webhookId]`) | `app/api/telegram/bot/[webhookId]/route.ts` | listo |
| Webhook del bot global (variables de entorno, legado) | `app/api/telegram/webhook/route.ts` | listo |
| Avisos de calendario por Telegram | `dispatchNotification` en `app/api/cron/reminders/route.ts` | listo (no-op sin token) |
| Loop del agente (modelo ↔ herramientas, tope de 5 vueltas) | `lib/agent/index.ts` | listo |
| Herramientas | `lib/agent/tools.ts` ← `lib/api-catalog.ts` | CRUD de finanzas, tareas, calendario, conceptos, empleo y hackatones (una por operación de `docs/API.md`) |
| Proveedor de IA por usuario (API key propia, cifrada) | `lib/agent/llm.ts`, `lib/agent/openai-compatible.ts`, `lib/agent/providers.ts`, Configuración → *Modelo de IA* | listo: OpenAI, Gemini, Groq, OpenRouter, Mistral y DeepSeek (API compatible con OpenAI) |
| Memoria de conversación | — | pendiente (requiere tabla nueva) |
| Confirmación antes de herramientas que escriben (`mutates`) | `execute()` en `lib/agent/index.ts` | pendiente |

## Puesta en marcha (cada usuario, desde la app)

1. En Telegram, `@BotFather` → `/newbot` → copia el token.
2. En la app: Configuración → *Bot de Telegram* → pega el token → **Conectar bot**. La app valida el token (`getMe`), registra el webhook (`setWebhook` con URL y secreto propios) y guarda el token cifrado.
3. **Vincular mi chat** → abre el enlace `t.me/<tu_bot>?start=<código>` (vence en 10 min).
4. Configuración → *Modelo de IA*: elige proveedor y modelo y pega **tu API key**. La app la comprueba contra el proveedor (sin gastar saldo: `/models`, o `/key` en OpenRouter) y la guarda cifrada. El uso se cobra a tu cuenta del proveedor.
5. Listo: el bot responde solo a ese chat, con tu modelo, y los recordatorios del calendario llegan ahí.

Si un usuario no configura su modelo, se usa el global de las variables de entorno (`AGENT_LLM_API_KEY`, `AGENT_LLM_PROVIDER`, `AGENT_MODEL`), si existe; si no, el bot responde que falta configurarlo.

Requisitos del servidor: la app debe estar en https (Vercel) y tener `SUPABASE_SERVICE_ROLE_KEY` o, mejor, `SECRET_BOX_KEY` (32 bytes en base64: `openssl rand -base64 32`) para cifrar los tokens. Si cambias esa clave, cada usuario debe volver a conectar su bot y su API key.

### Bot global (legado)

Sigue disponible con variables de entorno (`TELEGRAM_BOT_TOKEN`, `TELEGRAM_WEBHOOK_SECRET`, `TELEGRAM_CHAT_ID`, `TELEGRAM_USER_ID`) y `npm run telegram:webhook`. Si un usuario tiene bot propio, sus recordatorios van a ese y no al global.

## Seguridad

- El webhook no usa sesión: el bot se identifica por la parte aleatoria de la URL y se autentica con su `secret_token`, comparado en tiempo constante contra el hash guardado. Solo atiende chats privados y el chat vinculado; los demás se ignoran sin responder.
- El token del bot y la API key del modelo se guardan cifrados (AES-256-GCM) y nunca vuelven al navegador; de la key solo se muestran los últimos 4 caracteres. El código de vinculación es de un solo uso, vence en 10 minutos y solo se guarda su hash.
- Conectar o desconectar el bot y cambiar el modelo/API key exige sesión de navegador: un token de la API no puede hacerlo. Un bot solo puede estar en una cuenta (`botId` único).
- Las herramientas invocan las API routes en proceso (`lib/agent/api-tools.ts`), con la misma validación y reglas que la API externa. El usuario es el dueño del bot, que el webhook fija con `runAsUser` y `withAuth` reconoce; ese es su único control de acceso: no relajarlo.
- Las herramientas con `mutates: true` deben pedir confirmación antes de ejecutarse (pendiente).

## Siguientes pasos sugeridos

1. Confirmación antes de ejecutar herramientas de escritura (`mutates`).
2. Historial de conversación en base de datos.
3. Resumen diario proactivo (otro cron).
