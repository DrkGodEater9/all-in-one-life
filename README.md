# Personal OS

App web para llevar finanzas, nutrición, gym, tareas y estudios en un solo lugar.

También tiene calendario, proyectos, empleo, hackatones y pensum. Es multiusuario (cada quien ve solo lo suyo) y no tiene registro público.

Spec del producto: [`SPEC_FASE1.md`](SPEC_FASE1.md) · Convenciones de código: [`docs/CONVENTIONS.md`](docs/CONVENTIONS.md)

## Contenido

- [Stack](#stack)
- [Requisitos](#requisitos)
- [Puesta en marcha](#puesta-en-marcha)
- [Scripts](#scripts)
- [Deploy en Vercel](#deploy-en-vercel)
- [Arquitectura](#arquitectura)
- [Multiusuario](#multiusuario)

## Stack

Next.js 14 (App Router) · TypeScript · Prisma · Supabase (Postgres + Auth) · Tailwind + shadcn/ui · Vercel Cron.

## Requisitos

- [Node.js](https://nodejs.org/) 22.12 o superior, con npm (las pruebas usan Vitest 5).
- Un proyecto de [Supabase](https://supabase.com/) (Postgres y Auth).

## Puesta en marcha

```bash
git clone https://github.com/DrkGodEater9/all-in-one-life.git
cd all-in-one-life
npm install
```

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
| `NEXTAUTH_SECRET`, `NEXT_PUBLIC_APP_URL` | Están en `.env.example`; la URL es la dirección pública de la app |
| `SECRET_BOX_KEY` | Opcional. `openssl rand -base64 32`; cifra los tokens de los bots. Si falta, se deriva de `SUPABASE_SERVICE_ROLE_KEY` |
| `TELEGRAM_BOT_TOKEN`, `TELEGRAM_WEBHOOK_SECRET`, `TELEGRAM_CHAT_ID`, `TELEGRAM_USER_ID` | Opcionales: bot global. Cada usuario puede conectar el suyo desde Configuración |
| `AGENT_LLM_PROVIDER`, `AGENT_LLM_API_KEY`, `AGENT_MODEL` | Opcionales: modelo de IA de respaldo (`openai`, `gemini`, `groq`, `openrouter`, `mistral` o `deepseek`) |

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

   Abre http://localhost:3000 e inicia sesión con el usuario del paso 3.

## Scripts

| Comando | Qué hace |
|---|---|
| `npm run dev` | Servidor de desarrollo |
| `npm run build` / `npm start` | Build de producción y arranque |
| `npm run typecheck` | `tsc --noEmit` |
| `npm run lint` | ESLint |
| `npm test` / `npm run test:coverage` | Pruebas con Vitest ([docs/TESTING.md](docs/TESTING.md)) |
| `npm run db:push` | Sincroniza el schema con la base sin migración |
| `npm run db:migrate` | Crea y aplica una migración |
| `npm run db:seed` | Datos base idempotentes, para el usuario de `SEED_USER_ID` |
| `npm run db:studio` | Prisma Studio |

## Deploy en Vercel

Un solo proyecto. Carga las mismas variables de entorno en el dashboard de Vercel. El cron de recordatorios está declarado en [`vercel.json`](vercel.json) y corre cada 10 minutos contra `/api/cron/reminders`; Vercel manda el header `Authorization: Bearer $CRON_SECRET`.

## Arquitectura

La web, los clientes externos con token, el bot de Telegram y el cron de recordatorios entran todos por las rutas `/api/*`, y cada usuario ve solo sus datos. Los diagramas, el flujo del agente y la seguridad están en [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md); el detalle del agente, en [docs/AGENT.md](docs/AGENT.md).

## Multiusuario

Cada usuario de Supabase (Authentication > Users) ve solo sus datos. Cada fila tiene un dueño (`userId`) y `lib/db.ts` filtra **todas** las consultas por el usuario de la sesión; las rutas no tienen que filtrar a mano. Un usuario nuevo entra con todo vacío (las fuentes de dinero se crean solas). Para migrar datos previos a un usuario: `SEED_USER_ID=<uid> npx tsx --env-file=.env scripts/backfill-user.ts`.
