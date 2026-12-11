# Personal OS

Web app personal para gestionar finanzas, nutrición, gym, calendario, tareas, proyectos, empleo, hackatones, pensum y más desde un solo lugar. Multiusuario (cada quien ve solo lo suyo), sin registro público.

Spec del producto: [`SPEC_FASE1.md`](SPEC_FASE1.md) · Convenciones de código: [`docs/CONVENTIONS.md`](docs/CONVENTIONS.md)

## Stack

Next.js 14 (App Router) · TypeScript · Prisma · Supabase (Postgres + Auth) · Tailwind + shadcn/ui · Vercel Cron.

## Puesta en marcha

1. **Variables de entorno** — copia la plantilla y llénala:

   ```bash
   cp .env.example .env.local
   ```

   | Variable | De dónde sale |
   |---|---|
   | `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY` | Supabase → Project Settings → API |
   | `DATABASE_URL` | Supabase → botón *Connect* → **Transaction pooler**, puerto 6543, con `?pgbouncer=true` |
   | `DIRECT_URL` | Mismo diálogo → **Session pooler**, puerto 5432 (no la "conexión directa") |
   | `CRON_SECRET` | Cualquier string aleatorio. Protege `/api/cron/reminders`. |

   > **Ojo con la "conexión directa"** (`db.<ref>.supabase.co:5432`, sin pooler): en proyectos nuevos de Supabase ese host solo resuelve por IPv6. Si tu red no tiene salida IPv6 (típico en Windows/redes domésticas), `prisma db push` falla con `P1001: Can't reach database server`. El *connection pooling* (mismo host `aws-0-<region>.pooler.supabase.com` para ambos modos) sí resuelve por IPv4 — úsalo para `DATABASE_URL` **y** `DIRECT_URL`, no solo para el primero.

   Prisma también lee `.env` (no `.env.local`) para los comandos de CLI: pon ahí `DATABASE_URL` y `DIRECT_URL`.

2. **Base de datos**

   ```bash
   npm run db:push     # crea las tablas a partir de prisma/schema.prisma
   SEED_USER_ID=<uid> npm run db:seed   # fuentes daily/savings, metas, categorías (de ese usuario)
   ```

3. **Usuario** — no hay registro público. Créalo a mano en Supabase → Authentication → Users → *Add user* (con email y contraseña, confirmado).

4. **Arrancar**

   ```bash
   npm run dev
   ```

## Scripts

| Comando | Qué hace |
|---|---|
| `npm run dev` | Servidor de desarrollo |
| `npm run build` / `npm start` | Build de producción y arranque |
| `npm run typecheck` | `tsc --noEmit` |
| `npm run lint` | ESLint |
| `npm run db:push` | Sincroniza el schema con la base sin migración |
| `npm run db:migrate` | Crea y aplica una migración |
| `npm run db:seed` | Datos base idempotentes, para el usuario de `SEED_USER_ID` |
| `npm run db:studio` | Prisma Studio |

## Deploy en Vercel

Un solo proyecto. Carga las mismas variables de entorno en el dashboard de Vercel. El cron de recordatorios está declarado en [`vercel.json`](vercel.json) y corre cada 10 minutos contra `/api/cron/reminders`; Vercel manda el header `Authorization: Bearer $CRON_SECRET`.

## Estructura

```
app/
  (app)/         páginas con shell (sidebar + bottom nav): /, /finance, /nutrition, …
  (auth)/login/  login sin shell
  api/           API routes por módulo
components/
  ui/            primitivos shadcn re-tematizados a la paleta del spec
  layout/        Sidebar, BottomNav, Header, AppShell, PageHeader
  modules/       componentes de cada módulo
lib/             db, auth, http, api (cliente), utils
prisma/          schema.prisma y seed.ts
```

## Cómo se comunica todo (flujo)

Hay **cuatro formas de entrar** a la app y todas terminan en el mismo sitio: las rutas `/api/*`, que pasan por `withAuth` y leen/escriben con un Prisma que solo ve los datos del usuario dueño.

```mermaid
flowchart LR
  subgraph Clientes
    WEB["Navegador<br/>(la web)"]
    EXT["Cliente externo<br/>(servidor MCP, scripts)"]
    TG["Telegram"]
    CRON["Vercel Cron"]
  end

  subgraph Vercel["App en Vercel (Next.js)"]
    MW["middleware.ts<br/>sesión + CSP"]
    PAGES["Páginas<br/>app/(app)/*"]
    API["Rutas /api/*<br/>withAuth"]
    HOOK["/api/telegram/webhook"]
    AGENT["Agente<br/>lib/agent"]
    REM["/api/cron/reminders"]
    DB["lib/db.ts<br/>Prisma filtrado por usuario"]
  end

  SUPA[("Supabase<br/>Postgres + Auth")]
  LLM["Modelo de IA<br/>(API key de cada usuario)"]

  WEB -- "cookie de sesión" --> MW --> PAGES
  PAGES -- "fetch /api (lib/api.ts)" --> API
  EXT -- "Authorization: Bearer pos_…" --> API
  TG -- "POST + secreto del webhook" --> HOOK --> AGENT
  AGENT <--> LLM
  AGENT -- "herramientas" --> DB
  CRON -- "Bearer CRON_SECRET" --> REM
  REM -- "avisos" --> TG
  API --> DB --> SUPA
  MW -. "valida / refresca sesión" .-> SUPA
```

### 1. La web (navegador)

1. `middleware.ts` revisa la sesión de Supabase en cada página (y la refresca en silencio). Sin sesión, redirige a `/login`. También pone la CSP.
2. La página (componente cliente) llama a la API con `lib/api.ts` (`fetch("/api/…")`), enviando la cookie.
3. La ruta está envuelta en `withAuth`, que identifica al usuario y ejecuta el handler dentro de `runAsUser(userId)`.
4. `lib/db.ts` es un Prisma extendido que **en toda consulta** agrega `where userId = <usuario>` y le pone el `userId` a lo que crea. Ninguna ruta filtra a mano, y ninguna puede olvidarse.
5. La respuesta vuelve en JSON; los errores salen siempre como `{ error, details }` (400 de Zod, 401, 403, 404).

```mermaid
sequenceDiagram
  actor U as Usuario
  participant P as Página (cliente)
  participant R as Ruta /api (withAuth)
  participant D as lib/db.ts (Prisma)
  participant S as Supabase (Postgres)

  U->>P: Guarda un cambio (p. ej. nota de una materia)
  P->>P: Actualiza la pantalla al instante (optimista)
  P->>R: PUT /api/... (cookie de sesión)
  R->>R: Valida sesión y cuerpo (Zod)
  R->>D: runAsUser(userId) → upsert/update
  D->>S: SQL con WHERE userId = …
  S-->>D: fila
  D-->>R: dato
  R-->>P: 200 JSON
  Note over P,R: Si falla: aviso y se recarga lo que hay en el servidor
```

### 2. Clientes externos con token (API pública)

- En **Configuración** se crea un token personal (`pos_…`). Solo se guarda su hash.
- Cada token puede tener **alcance por módulo**: `modulo:read` (GET) o `modulo:write` (todo). Sin alcance = acceso total. Lo valida `scopeAllows` en `lib/token-scopes.ts`.
- `withAuth` acepta `Authorization: Bearer pos_…` además de la cookie; con el token encuentra al dueño y sigue el mismo camino que la web (mismo filtro por usuario).
- El servidor MCP de `mcp-server/` es un cliente de este tipo: traduce herramientas a llamadas HTTP a `/api/*` con el token.

```mermaid
sequenceDiagram
  participant C as Cliente externo / MCP
  participant R as Ruta /api (withAuth)
  participant T as ApiToken (hash + scopes)
  participant D as lib/db.ts

  C->>R: GET /api/tasks  (Bearer pos_…)
  R->>T: Busca el hash del token
  T-->>R: dueño + scopes
  R->>R: ¿scope permite tasks:read? (si no → 403)
  R->>D: runAsUser(dueño) → findMany
  D-->>R: tareas del dueño
  R-->>C: 200 JSON
```

### 3. Bot de Telegram + agente de IA

**Cada usuario conecta su propio bot.** En Configuración → *Bot de Telegram*:

1. Crea un bot con `@BotFather` y pega su token. La app lo valida con `getMe`, lo guarda **cifrado** (AES-256-GCM, `lib/secret-box.ts`) y registra un webhook propio: `/api/telegram/bot/<id aleatorio>` con un `secret_token` del que solo guarda el hash.
2. Toca *Vincular mi chat*: la app genera un código de un solo uso (10 min) y el enlace `t.me/<tu_bot>?start=<código>`. Al abrirlo, Telegram envía `/start <código>` y ese chat queda vinculado a tu cuenta.

Después, en cada mensaje:

1. Telegram envía el mensaje a `POST /api/telegram/bot/<id>`.
2. El webhook no usa sesión: busca el bot por el id de la URL, compara el **secreto** del header con el hash y solo atiende **chats privados** y el **chat vinculado**; lo demás se ignora en silencio.
3. Fija al dueño del bot con `runAsUser(userId)` y llama a `runAgent(texto)`.
4. El agente conversa con el modelo de IA: el modelo pide herramientas (`lib/agent/tools.ts`), el agente las ejecuta contra los datos del dueño y le devuelve el resultado, hasta 5 vueltas.
5. La respuesta se manda al chat con el token del bot del usuario.

```mermaid
sequenceDiagram
  actor U as Tú
  participant S as Configuración (web)
  participant API as /api/telegram/bot
  participant T as Telegram
  participant W as Webhook de tu bot

  U->>S: Pega el token de @BotFather
  S->>API: POST { token }  (solo con sesión)
  API->>T: getMe + setWebhook(url propia, secreto)
  API-->>S: @tu_bot conectado (token cifrado en la base)
  U->>S: Vincular mi chat
  S->>API: POST /link → código de un solo uso
  U->>T: Abre t.me/tu_bot?start=código
  T->>W: /start código (+ secreto)
  W->>W: Código válido y vigente → guarda el chat
  W->>T: "Listo, chat vinculado"
```

> El modelo de IA también es de cada usuario: en Configuración → *Modelo de IA* elige proveedor (OpenAI, Gemini, Groq, OpenRouter, Mistral o DeepSeek), modelo y pega su API key, que se comprueba y se guarda cifrada. Detalle en [`docs/AGENT.md`](docs/AGENT.md). El bot global por variables de entorno (`/api/telegram/webhook`) sigue funcionando para quien ya lo usaba.

```mermaid
sequenceDiagram
  actor U as Tú (Telegram)
  participant T as Telegram
  participant W as Webhook de tu bot
  participant A as runAgent
  participant M as Modelo de IA
  participant H as Herramientas → datos

  U->>T: "¿Qué tareas tengo hoy?"
  T->>W: POST update (+ secreto)
  W->>W: Secreto y chat vinculado OK
  W->>A: runAsUser(dueño) → runAgent(texto)
  A->>M: mensaje + lista de herramientas
  M-->>A: pide herramienta "listar tareas"
  A->>H: ejecuta (solo datos del dueño)
  H-->>A: resultado
  A->>M: resultado
  M-->>A: respuesta en texto
  A-->>W: texto
  W->>T: sendMessage
  T-->>U: "Tienes 3 tareas: …"
```

### 4. Tareas programadas (cron)

Vercel Cron llama a `/api/cron/reminders` según [`vercel.json`](vercel.json), con `Authorization: Bearer $CRON_SECRET`. La ruta revisa los recordatorios de calendario que tocan y los envía por Telegram al bot y chat vinculados de cada usuario.

### Seguridad, en resumen

| Capa | Qué protege |
|---|---|
| `middleware.ts` | Páginas sin sesión → `/login`; CSP |
| `withAuth` | Cada ruta exige cookie de sesión o token `pos_…` (con scopes) |
| `lib/db.ts` | Toda consulta filtrada por el usuario; sin usuario en contexto, la consulta falla |
| Bot de Telegram | Token cifrado (AES-256-GCM); webhook con URL aleatoria y secreto (solo hash); solo el chat vinculado con código de un solo uso; gestión solo con sesión |
| Cron | `CRON_SECRET` |
| Supabase RLS | Tablas cerradas a la API pública de Supabase (PostgREST); la app entra solo por Prisma |

## Fase 2

Agente de IA conectado a un bot de Telegram propio de cada usuario, con su propio modelo de IA y API key, encima de los mismos datos. Detalle en [`docs/AGENT.md`](docs/AGENT.md).

## Multiusuario

Cada usuario de Supabase (Authentication > Users) ve solo sus datos. Cada fila tiene un dueño (`userId`) y `lib/db.ts` filtra **todas** las consultas por el usuario de la sesión; las rutas no tienen que filtrar a mano. Un usuario nuevo entra con todo vacío (las fuentes de dinero se crean solas). Para migrar datos previos a un usuario: `SEED_USER_ID=<uid> npx tsx --env-file=.env scripts/backfill-user.ts`.
