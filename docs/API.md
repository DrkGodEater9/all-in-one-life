# API externa

API REST de la app para clientes externos (agente de IA, bot de Telegram, scripts). Este documento es la referencia de los módulos **Finanzas, Tareas, Calendario, Conceptos, Empleo y Hackatones**, con CRUD completo en cada uno.

La misma información, en formato máquina, está en **`GET /api/openapi.json`** (OpenAPI 3.1, pública, sin datos): un agente puede leerla para descubrir las operaciones, sus parámetros y el scope que pide cada una. Se genera del catálogo `lib/api-catalog.ts`, que usa los mismos esquemas Zod que validan las rutas.

## Autenticación

1. Configuración → *Conexión con asistentes de IA* → **Crear token** (se muestra una sola vez).
2. Marca *Limitar el acceso por módulo* y dale al token solo lo que necesite.
3. Envíalo en cada petición: `Authorization: Bearer pos_…`

| Alcance | Permite |
|---|---|
| (sin limitar) | Todo, como tu sesión. |
| `<módulo>:read` | `GET` en ese módulo. |
| `<módulo>:write` | Lectura y `POST`/`PATCH`/`PUT`/`DELETE` en ese módulo. |

Módulos de este documento: `finance`, `tasks`, `calendar`, `concepts`, `jobs`, `hackathons` (el módulo es el primer segmento de la ruta: `/api/finance/...` → `finance`). Ningún token puede gestionar tokens: `/api/tokens` solo acepta sesión de navegador.

En los ejemplos:

```bash
export POS_URL=https://all-in-one-life.vercel.app
export POS_TOKEN=pos_…
```

## Convenciones

- JSON en UTF-8. Las respuestas nunca incluyen `userId`: cada token ve solo los datos de su dueño, y un id ajeno responde `404`.
- Fechas de día `YYYY-MM-DD`; horas `HH:mm` (24 h); instantes (hackatones) ISO 8601 con offset, p. ej. `2026-12-12T13:00:00-05:00`. Montos en COP, número sin separadores.
- `POST` crea y responde `201` con el recurso. `PATCH` modifica **solo los campos enviados** (un cuerpo vacío es `400`) y responde `200` con el recurso actualizado. `DELETE` responde `{ "success": true }`.
- En `PATCH`, `null` (o `""` en textos) borra un campo opcional.
- Errores, siempre `{ "error": "mensaje", "details"?: … }`:

| Código | Cuándo |
|---|---|
| `400` | Datos inválidos. Si viene de la validación, `details` es `{ formErrors: [], fieldErrors: { campo: ["motivo"] } }`. También reglas de negocio (p. ej. pago mayor que lo pendiente). |
| `401` | Sin token, o token inválido/revocado. |
| `403` | El token no tiene el scope de ese módulo/método: `"Este token no tiene permiso para esta operación"`. |
| `404` | No existe (o no es tuyo). |

Ejemplo de error de validación:

```json
{ "error": "Datos inválidos", "details": { "formErrors": [], "fieldErrors": { "category": ["Invalid enum value…"] } } }
```

---

## Finanzas (`finance`)

Hay dos fuentes de dinero: `daily` (Diario) y `savings` (Ahorros). Las transacciones y deudas llevan `sourceId`; obtén los ids con `GET /api/finance/balance`.
Categorías: `alimentación`, `transporte`, `salud`, `entretenimiento`, `suscripciones`, `ropa`, `educación`, `otro`.

| Operación | Método y ruta | Scope |
|---|---|---|
| Saldo y ids de fuentes | `GET /api/finance/balance` | read |
| Resumen mensual | `GET /api/finance/summary/monthly?month=YYYY-MM&sourceId=` | read |
| Listar transacciones | `GET /api/finance/transactions?type=&category=&sourceId=&from=&to=&q=&limit=` | read |
| Ver transacción | `GET /api/finance/transactions/{id}` | read |
| Crear transacción | `POST /api/finance/transactions` | write |
| Modificar transacción | `PATCH /api/finance/transactions/{id}` | write |
| Eliminar transacción | `DELETE /api/finance/transactions/{id}` | write |
| Listar deudas | `GET /api/finance/debts?direction=&isSettled=` | read |
| Ver deuda (con pagos) | `GET /api/finance/debts/{id}` | read |
| Crear deuda | `POST /api/finance/debts` | write |
| Modificar deuda | `PATCH /api/finance/debts/{id}` | write |
| Eliminar deuda (y sus pagos) | `DELETE /api/finance/debts/{id}` | write |
| Abonar a una deuda | `POST /api/finance/debts/{id}/pay` | write |
| Historial de pagos | `GET /api/finance/debts/{id}/payments` | read |
| Activos: listar / ver | `GET /api/finance/assets`, `GET /api/finance/assets/{id}` | read |
| Activos: crear / modificar / eliminar | `POST /api/finance/assets`, `PATCH`·`DELETE /api/finance/assets/{id}` | write |
| Líneas de crédito: listar / ver (con movimientos) | `GET /api/finance/credit-lines`, `GET /api/finance/credit-lines/{id}` | read |
| Líneas de crédito: crear / modificar / eliminar | `POST /api/finance/credit-lines`, `PATCH`·`DELETE /api/finance/credit-lines/{id}` | write |
| Movimiento de crédito: crear / eliminar | `POST /api/finance/credit-lines/{id}/movements`, `DELETE …/movements/{movementId}` | write |

**Transacción** — cuerpo de `POST` (en `PATCH`, todos opcionales):

| Campo | Tipo | |
|---|---|---|
| `type` | `"expense"` \| `"income"` | obligatorio |
| `amount` | número > 0 | obligatorio |
| `category` | categoría | obligatorio |
| `sourceId` | entero | obligatorio |
| `date` | `YYYY-MM-DD` | por defecto hoy |
| `notes` | texto ≤ 500 | opcional |

Crear, modificar y eliminar mantienen el saldo de la fuente: un gasto resta, un ingreso suma; un `PATCH` que cambia tipo, monto o fuente revierte el efecto anterior y aplica el nuevo.

**Deuda**: `direction` (`i_owe` yo debo · `they_owe_me` me deben), `person` (solo letras), `reason`, `amount`, `sourceId`, `date?`. No mueve saldos. En `PATCH`, `amount` no puede quedar por debajo de lo ya abonado (`400` con `details.paid`) y `isSettled` se recalcula. **Abono**: `{ amount, date? }`; `400` si excede lo pendiente.

**Activo**: `title`, `quantity` (> 0), `unit?`, `priceEach?` (≥ 0), `notes?`. **Línea de crédito**: `name`, `creditLimit?`, `totalDebt?`; la respuesta trae `used`, `limit`, `available`, `owed`. **Movimiento**: `type` (`withdrawal` | `payment`), `amount`, `date?`, `notes?`; un retiro mayor que el disponible es `400`.

```bash
# Saldo y ids de fuentes
curl -H "Authorization: Bearer $POS_TOKEN" $POS_URL/api/finance/balance

# Registrar un gasto
curl -X POST $POS_URL/api/finance/transactions \
  -H "Authorization: Bearer $POS_TOKEN" -H "Content-Type: application/json" \
  -d '{"type":"expense","amount":18000,"category":"alimentación","sourceId":1,"notes":"Almuerzo"}'

# Últimos 10 gastos de diciembre
curl -H "Authorization: Bearer $POS_TOKEN" \
  "$POS_URL/api/finance/transactions?type=expense&from=2026-12-01&to=2026-12-31&limit=10"

# Corregir el monto (el saldo se ajusta por la diferencia)
curl -X PATCH $POS_URL/api/finance/transactions/42 \
  -H "Authorization: Bearer $POS_TOKEN" -H "Content-Type: application/json" -d '{"amount":20000}'

# Abonar a una deuda
curl -X POST $POS_URL/api/finance/debts/3/pay \
  -H "Authorization: Bearer $POS_TOKEN" -H "Content-Type: application/json" -d '{"amount":50000}'

curl -X DELETE -H "Authorization: Bearer $POS_TOKEN" $POS_URL/api/finance/transactions/42
```

---

## Tareas (`tasks`)

| Operación | Método y ruta | Scope |
|---|---|---|
| Listar | `GET /api/tasks?status=&urgent=&important=&quadrant=&label=&q=&from=&to=` | read |
| Ver | `GET /api/tasks/{id}` | read |
| Matriz de Eisenhower | `GET /api/tasks/matrix` | read |
| Crear | `POST /api/tasks` | write |
| Modificar (parcial) | `PATCH /api/tasks/{id}` | write |
| Reemplazar | `PUT /api/tasks/{id}` (lo que no venga se limpia) | write |
| Cambiar estado | `PATCH /api/tasks/{id}/status` — `{ "status": "done" }` | write |
| Eliminar | `DELETE /api/tasks/{id}` | write |
| Etiquetas: listar | `GET /api/tasks/labels` | read |
| Etiquetas: crear / modificar / eliminar | `POST /api/tasks/labels`, `PATCH`·`DELETE /api/tasks/labels/{id}` | write |

**Tarea**: `title` (obligatorio), `description?`, `status` (`pending` · `in_progress` · `done`, por defecto `pending`), `date?` (`YYYY-MM-DD`), `time?` (`HH:mm`), `quadrant?` (`do` · `schedule` · `delegate` · `eliminate`; atajo que fija `urgent`/`important`), `urgent?`, `important?`, `recurrence?` (`{ frequency: daily|weekly|monthly, intervalN?, dayOfMonth?, endsOn? }`), `labelIds?` (ids existentes), `labelNames?` (se crean si no existen). Filtro `label` acepta id o nombre; `urgent`/`important` en el query van como `true`/`false`. Al pasar una tarea recurrente a `done` se crea la siguiente ocurrencia.

**Etiqueta**: `{ name, color? }`; nombre único (`400` si se repite).

```bash
curl -H "Authorization: Bearer $POS_TOKEN" "$POS_URL/api/tasks?status=pending"

curl -X POST $POS_URL/api/tasks \
  -H "Authorization: Bearer $POS_TOKEN" -H "Content-Type: application/json" \
  -d '{"title":"Pagar arriendo","date":"2026-12-15","quadrant":"do","labelNames":["casa"]}'

curl -X PATCH $POS_URL/api/tasks/5/status \
  -H "Authorization: Bearer $POS_TOKEN" -H "Content-Type: application/json" -d '{"status":"done"}'
```

---

## Calendario (`calendar`)

| Operación | Método y ruta | Scope |
|---|---|---|
| Listar eventos | `GET /api/calendar/events?from=&to=&category=` | read |
| Día (eventos + tareas) | `GET /api/calendar/day/{YYYY-MM-DD}` | read |
| Días con tareas | `GET /api/calendar/task-days` | read |
| Ver evento | `GET /api/calendar/events/{id}` | read |
| Crear evento | `POST /api/calendar/events` | write |
| Modificar evento (parcial) | `PATCH /api/calendar/events/{id}` | write |
| Reemplazar evento | `PUT /api/calendar/events/{id}` | write |
| Eliminar evento | `DELETE /api/calendar/events/{id}?deleteRecurrence=this\|future\|all` | write |
| Agregar recordatorio | `POST /api/calendar/events/{id}/reminders` | write |
| Eliminar recordatorio | `DELETE /api/calendar/reminders/{id}` | write |

**Evento**: `title`, `date`, `time` (`HH:mm`), `category` (`medical` · `work` · `personal` · `study`) obligatorios; `location?`, `meetingLink?` (http/https), `notes?`. Al crear, opcionales `recurrence` (`{ frequency, intervalN?, dayOfMonth?, endsOn? }`, materializa la serie hasta 2 años) y `reminders` (lista de recordatorios). `PATCH`/`PUT` editan una sola ocurrencia. `POST` responde `{ event, occurrences }`.

**Recordatorio**: `remindType` (`same_day` · `day_before` · `custom`), `remindTime` (`HH:mm`), `daysBefore?` (solo `custom`).

```bash
curl -X POST $POS_URL/api/calendar/events \
  -H "Authorization: Bearer $POS_TOKEN" -H "Content-Type: application/json" \
  -d '{"title":"Dentista","date":"2026-12-18","time":"15:00","category":"medical",
       "reminders":[{"remindType":"day_before","remindTime":"19:00"}]}'

curl -X PATCH $POS_URL/api/calendar/events/12 \
  -H "Authorization: Bearer $POS_TOKEN" -H "Content-Type: application/json" -d '{"time":"16:30"}'

curl -X DELETE -H "Authorization: Bearer $POS_TOKEN" \
  "$POS_URL/api/calendar/events/12?deleteRecurrence=future"
```

---

## Conceptos (`concepts`)

| Operación | Método y ruta | Scope |
|---|---|---|
| Listar (alfabético) | `GET /api/concepts?q=&topic=` | read |
| Ver | `GET /api/concepts/{id}` | read |
| Crear | `POST /api/concepts` | write |
| Modificar | `PATCH /api/concepts/{id}` | write |
| Eliminar | `DELETE /api/concepts/{id}` | write |

**Concepto**: `term` (≤ 200), `definition` (≤ 10 000), `topic?` (área, ≤ 80). `q` busca en término y definición; `topic` filtra sin distinguir mayúsculas.

```bash
curl -X POST $POS_URL/api/concepts \
  -H "Authorization: Bearer $POS_TOKEN" -H "Content-Type: application/json" \
  -d '{"term":"Idempotencia","definition":"Repetir la operación no cambia el resultado","topic":"APIs"}'

curl -H "Authorization: Bearer $POS_TOKEN" "$POS_URL/api/concepts?q=idempot"
```

---

## Empleo (`jobs`)

| Operación | Método y ruta | Scope |
|---|---|---|
| Postulaciones: listar | `GET /api/jobs/applications?status=&q=` | read |
| Postulaciones: ver | `GET /api/jobs/applications/{id}` | read |
| Postulaciones: crear / modificar / eliminar | `POST /api/jobs/applications`, `PATCH`·`DELETE /api/jobs/applications/{id}` | write |
| Portales: listar | `GET /api/jobs/portals?status=` | read |
| Portales: ver | `GET /api/jobs/portals/{id}` | read |
| Portales: crear / modificar / eliminar | `POST /api/jobs/portals`, `PATCH`·`DELETE /api/jobs/portals/{id}` | write |

**Postulación**: `company`, `position` obligatorios; `url?`, `source?` (LinkedIn, referido…), `status?` (`postulado` por defecto · `en_revision` · `entrevista` · `prueba` · `oferta` · `rechazado` · `sin_respuesta`), `appliedAt?` (día, por defecto hoy), `salary?`, `notes?`. `q` busca en empresa y cargo.

**Portal**: `name` obligatorio; `url?`, `account?` (correo/usuario, nunca contraseñas), `status?` (`pendiente` · `cuenta_creada` · `perfil_completo`), `notes?`.

```bash
curl -X POST $POS_URL/api/jobs/applications \
  -H "Authorization: Bearer $POS_TOKEN" -H "Content-Type: application/json" \
  -d '{"company":"Acme","position":"Backend","source":"LinkedIn"}'

curl -X PATCH $POS_URL/api/jobs/applications/7 \
  -H "Authorization: Bearer $POS_TOKEN" -H "Content-Type: application/json" -d '{"status":"entrevista"}'
```

---

## Hackatones (`hackathons`)

| Operación | Método y ruta | Scope |
|---|---|---|
| Listar (por inicio) | `GET /api/hackathons?status=` | read |
| Ver | `GET /api/hackathons/{id}` | read |
| Crear | `POST /api/hackathons` | write |
| Modificar | `PATCH /api/hackathons/{id}` | write |
| Eliminar | `DELETE /api/hackathons/{id}` | write |

**Hackatón**: `name` obligatorio. Opcionales: `slug`, `organizer`, `modality` (`online` · `presencial` · `hibrida`), `location`, `url`, `signupUrl`, `platform`, `status` (`aun_no_abre` · `inscrito` · `en_curso` · `entregado` · `finalizado` · `descartado`), `applied`, fechas (`appliedAt`, `signupOpensAt`, `signupClosesAt`, `startsAt`, `endsAt`, `submissionDueAt`, `finalsStartsAt`, `finalsEndsAt`: ISO con offset o `YYYY-MM-DD` = 00:00 de Bogotá), `teamSize`, `theme`, `prizes`, `eligibility`, `answersSent`, `pending` (lista de textos), `datesConfidence` (`confirmada` · `estimada` · `incierta`), `notes`. Las fechas crean/actualizan eventos en el calendario.

```bash
curl -X POST $POS_URL/api/hackathons \
  -H "Authorization: Bearer $POS_TOKEN" -H "Content-Type: application/json" \
  -d '{"name":"Hack Bogotá","startsAt":"2027-02-20T09:00:00-05:00","modality":"presencial"}'

curl -X PATCH $POS_URL/api/hackathons/2 \
  -H "Authorization: Bearer $POS_TOKEN" -H "Content-Type: application/json" -d '{"status":"inscrito","applied":true}'
```

---

## Para un agente de IA

- Descubre las operaciones con `GET /api/openapi.json`: cada una trae `operationId` (nombre de herramienta), parámetros, cuerpo como JSON Schema y `x-scope`.
- Para modificar o eliminar por id, lista primero (con filtros) para obtener el id correcto.
- Las operaciones `DELETE` son irreversibles: confírmalas con el usuario.
- El agente de Telegram de la app (`lib/agent`) usa estas mismas operaciones como herramientas, ver `docs/AGENT.md`. El servidor MCP (`mcp-server/`) las expone a cualquier cliente MCP.

Otros módulos (cursos, nutrición, gym, proyectos, blog, rachas, pensum) también aceptan token con su scope, con rutas bajo `/api/<módulo>`; no están en este documento ni en la especificación.
