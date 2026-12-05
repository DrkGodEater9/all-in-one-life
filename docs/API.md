# API externa

Toda la API de la app (`/api/*`) se puede usar desde fuera con un **token personal**. No hay endpoints sin autenticación: sin token la respuesta es `401`.

## Token

1. Configuración → *Conexión con Claude Desktop* → **Crear token** (se muestra una sola vez).
2. Marca *Limitar el acceso por módulo* para dárselo a una app externa con lo mínimo necesario.
3. Envíalo en cada petición: `Authorization: Bearer pos_…`

| Alcance | Permite |
|---|---|
| (sin limitar) | Todo, como tu sesión. |
| `<módulo>:read` | `GET` en ese módulo. |
| `<módulo>:write` | Lectura y `POST`/`PATCH`/`PUT`/`DELETE` en ese módulo. |

Módulos: `jobs`, `courses`, `calendar`, `finance`, `tasks`, `hackathons`, `nutrition`, `gym`, `projects`, `blog`, `concepts`, `streaks`.
Un token limitado recibe `403` fuera de sus módulos. Ningún token puede gestionar tokens: `/api/tokens` solo acepta sesión de navegador.

## Rutas principales

| Módulo | Leer | Crear / editar / borrar |
|---|---|---|
| Empleo | `GET /api/jobs/applications`, `/api/jobs/portals` | `POST`, `PATCH /…/[id]`, `DELETE /…/[id]` |
| Cursos | `GET /api/courses`, `/api/courses/[id]` | `POST /api/courses`, `POST /api/courses/[id]/nodes`, `PATCH`/`DELETE …/nodes/[nodeId]` |
| Calendario | `GET /api/calendar/events?from=YYYY-MM-DD`, `/api/calendar/day/[date]`, `/api/calendar/task-days` | `POST /api/calendar/events`, `PATCH`/`DELETE …/events/[id]` |
| Finanzas | `GET /api/finance/balance`, `/transactions`, `/debts`, `/assets`, `/credit-lines`, `/summary/monthly` | `POST /api/finance/transactions`, `PATCH`/`DELETE …/transactions/[id]`, y lo mismo en deudas, activos y líneas de crédito |
| Tareas | `GET /api/tasks`, `/api/tasks/matrix`, `/api/tasks/labels` | `POST /api/tasks`, `PATCH /api/tasks/[id]`, `PATCH …/[id]/status`, `DELETE` |
| Hackatones | `GET /api/hackathons[?status=]` | `POST`, `PATCH /…/[id]`, `DELETE /…/[id]` |

## Convenciones

- JSON en UTF-8. Errores: `{ "error": "mensaje", "details": … }` con `400` (datos inválidos), `401`, `403`, `404`.
- Fechas de día: `YYYY-MM-DD`. Instantes: ISO 8601 con offset. Montos en COP, sin separadores.
- `PATCH` modifica solo los campos enviados.

## Ejemplo

```bash
curl -H "Authorization: Bearer pos_…" https://TU-APP/api/jobs/applications

curl -X POST https://TU-APP/api/jobs/applications \
  -H "Authorization: Bearer pos_…" -H "Content-Type: application/json" \
  -d '{"company":"Acme","position":"Backend"}'
```
