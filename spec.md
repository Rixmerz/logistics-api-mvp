# Spec — API Logística MVP (Real-Time Location, 1 Usuario)

## 1. Objetivo

API REST + WebSocket para tracking de ubicación en tiempo real de **1 usuario** (driver/courier).
Backend: Node.js + MongoDB Atlas.
Scope MVP: ingestar coordenadas GPS, persistir tracking, exponer ubicación actual + histórico.

**No incluye MVP**: multi-tenant, auth multi-user, optimización rutas, asignación pedidos, billing.

---

## 2. Stack

| Componente | Tech |
|---|---|
| Runtime | Node.js 20 LTS |
| Framework | Fastify 4 (perf > Express, schema-validation nativa) |
| DB | MongoDB Atlas M0 (free tier MVP) |
| Driver | `mongodb` oficial (no Mongoose — overhead innecesario MVP) |
| WebSocket | `@fastify/websocket` |
| Validación | `zod` |
| Auth | JWT single-user (HS256, secreto env) |
| Logger | `pino` |
| Test | `vitest` + `supertest` + `@vitest/coverage-v8` |
| API Docs | `@fastify/swagger` + `@fastify/swagger-ui` (OpenAPI 3.1) |
| Observability | OpenTelemetry SDK (`@opentelemetry/sdk-node`) + auto-instrumentations |
| Lang | TypeScript 5 strict |
| PM | `pnpm` |

---

## 3. Arquitectura

```
[Cliente Mobile/GPS] --HTTPS POST--> [Fastify API] --> [MongoDB Atlas]
                                          |
                                          +--WS push--> [Dashboard Web]
```

Single instance. Stateless HTTP. WS conexión persistente para dashboard.

---

## 4. Modelo Datos (MongoDB)

### 4.1 Colección `users`
```json
{
  "_id": "ObjectId",
  "username": "string (unique)",
  "passwordHash": "string (bcrypt)",
  "role": "driver",
  "createdAt": "ISODate"
}
```
MVP: 1 doc seed inicial.

### 4.2 Colección `locations`
```json
{
  "_id": "ObjectId",
  "userId": "ObjectId (ref users)",
  "location": {
    "type": "Point",
    "coordinates": [lng, lat]
  },
  "accuracy": "number (metros)",
  "speed": "number (m/s, opcional)",
  "heading": "number (grados 0-360, opcional)",
  "battery": "number (0-100, opcional)",
  "recordedAt": "ISODate (timestamp device)",
  "receivedAt": "ISODate (server)"
}
```

**Índices**:
- `{ location: "2dsphere" }` — geo queries
- `{ userId: 1, recordedAt: -1 }` — histórico por user
- `{ recordedAt: 1 }` TTL 30 días MVP

### 4.3 Colección `deliveries` (mínima — opcional MVP)
```json
{
  "_id": "ObjectId",
  "userId": "ObjectId",
  "origin": { "type": "Point", "coordinates": [lng, lat] },
  "destination": { "type": "Point", "coordinates": [lng, lat] },
  "status": "pending|in_progress|delivered|cancelled",
  "createdAt": "ISODate",
  "completedAt": "ISODate | null"
}
```

---

## 5. Endpoints REST

Base: `/api/v1`

### 5.1 Auth

#### `POST /auth/login`
Req:
```json
{ "username": "string", "password": "string" }
```
Res 200:
```json
{ "token": "jwt", "expiresIn": 86400 }
```
Res 401: credenciales inválidas.

### 5.2 Locations

#### `POST /locations` (auth)
Ingesta de coordenada.
Req:
```json
{
  "lat": -34.6037,
  "lng": -58.3816,
  "accuracy": 5.2,
  "speed": 12.5,
  "heading": 180,
  "battery": 87,
  "recordedAt": "2026-05-18T20:00:00Z"
}
```
Validaciones:
- `lat`: -90..90
- `lng`: -180..180
- `accuracy`: > 0
- `recordedAt`: ISO 8601, no futuro

Res 201:
```json
{ "id": "ObjectId", "receivedAt": "ISODate" }
```

#### `GET /locations/current` (auth)
Última ubicación del user.
Res 200:
```json
{
  "lat": -34.6037, "lng": -58.3816,
  "accuracy": 5.2, "speed": 12.5,
  "recordedAt": "...", "receivedAt": "..."
}
```
Res 404: sin datos.

#### `GET /locations/history` (auth)
Query params:
- `from`: ISO date (req)
- `to`: ISO date (req)
- `limit`: int (default 100, max 1000)

Res 200:
```json
{
  "count": 234,
  "items": [{ "lat":..., "lng":..., "recordedAt":... }, ...]
}
```

#### `GET /locations/track` (auth)
GeoJSON LineString del recorrido.
Query: `from`, `to`.
Res 200:
```json
{
  "type": "Feature",
  "geometry": {
    "type": "LineString",
    "coordinates": [[lng,lat],...]
  },
  "properties": { "distanceMeters": 12450, "durationSec": 3600 }
}
```

### 5.3 Deliveries (opcional MVP)

- `POST /deliveries` — crear
- `GET /deliveries` — listar
- `PATCH /deliveries/:id/status` — actualizar estado

### 5.4 Health

#### `GET /health`
Res 200: `{ "status": "ok", "mongo": "connected", "uptime": 1234 }`

---

## 6. WebSocket

### `WS /ws/location` (auth via query token)

**Server → Client** (push cada vez que llega location nueva):
```json
{
  "event": "location.update",
  "data": { "lat":..., "lng":..., "recordedAt":... }
}
```

**Client → Server**: ping/pong keepalive 30s.

---

## 7. Auth Flow

1. Seed user único en migration inicial (`pnpm run seed`).
2. Login → JWT 24h.
3. Header `Authorization: Bearer <jwt>` en todos endpoints excepto `/auth/login` y `/health`.
4. JWT payload: `{ sub: userId, iat, exp }`.

---

## 8. Config (env vars)

```
NODE_ENV=development|production
PORT=3000
MONGO_URI=mongodb+srv://user:pass@cluster.mongodb.net/logistics
JWT_SECRET=<32+ chars random>
JWT_EXPIRES_IN=86400
LOG_LEVEL=info
CORS_ORIGIN=http://localhost:5173
SWAGGER_ENABLED=true
OTEL_ENABLED=true
OTEL_SERVICE_NAME=logistics-api
OTEL_EXPORTER_OTLP_ENDPOINT=http://localhost:4318
OTEL_TRACES_SAMPLER_ARG=1.0
```

`.env.example` versionado. `.env` en `.gitignore`.

---

## 9. Estructura Repo

```
.
├── src/
│   ├── server.ts              # entry, Fastify bootstrap
│   ├── config.ts              # env load + validate (zod)
│   ├── db.ts                  # Mongo client singleton + index setup
│   ├── plugins/
│   │   ├── auth.ts            # JWT verify hook
│   │   └── websocket.ts
│   ├── routes/
│   │   ├── auth.ts
│   │   ├── locations.ts
│   │   ├── deliveries.ts
│   │   └── health.ts
│   ├── schemas/               # zod schemas req/res
│   ├── services/
│   │   ├── location.service.ts
│   │   └── delivery.service.ts
│   └── ws/
│       └── broadcaster.ts     # pub interno → ws clients
├── scripts/
│   ├── seed.ts                # crear user inicial
│   └── create-indexes.ts
├── tests/
│   ├── auth.test.ts
│   ├── locations.test.ts
│   └── ws.test.ts
├── .env.example
├── package.json
├── tsconfig.json
├── vitest.config.ts
└── README.md
```

---

## 10. Errores

Formato estándar:
```json
{
  "error": {
    "code": "INVALID_COORDS",
    "message": "lat out of range",
    "details": { "field": "lat", "value": 91 }
  }
}
```

Códigos:
| HTTP | code |
|---|---|
| 400 | `VALIDATION_ERROR` |
| 401 | `AUTH_INVALID` / `AUTH_MISSING` |
| 404 | `NOT_FOUND` |
| 409 | `CONFLICT` |
| 500 | `INTERNAL_ERROR` |

---

## 11. Performance / Límites MVP

- Rate limit `POST /locations`: 60 req/min (1 ping/seg suficiente).
- Body max: 4 KB.
- Mongo pool: 10 conn.
- WS clients max: 5 (dashboard).
- TTL locations: 30 días → control free tier M0 (512 MB).

---

## 12. Seguridad

- bcrypt cost 12 para password.
- JWT secret rotativo (env-driven, no hardcoded).
- CORS allowlist explícita.
- Helmet headers (`@fastify/helmet`).
- HTTPS terminación en reverse proxy (no en app MVP).
- Mongo Atlas: IP allowlist + user con role mínimo (`readWrite` solo en DB `logistics`).
- Logs sin PII (no log token, no log password).

---

## 13. Deploy MVP

- Plataforma: Railway / Fly.io / Render (cualquiera con free tier).
- Build: `pnpm build` → `dist/`.
- Start: `node dist/server.js`.
- Healthcheck: `GET /health`.
- Logs: stdout (pino) → plataforma.

---

## 14. Testing

- Unit: services (location calc distancia, validaciones).
- Integration: routes vs Mongo testcontainer / Atlas test cluster.
- E2E mínimo: login → post location → get current → ws receive.
- **Coverage estándar: 80%** (lines, statements, functions, branches).
- Tool: `vitest --coverage` con provider `v8`.
- CI bloquea merge si coverage < 80% en cualquier métrica.
- Reporte: `text` + `html` + `lcov` (lcov para Codecov/SonarQube).
- Excluidos coverage: `src/server.ts` (bootstrap), `scripts/**`, `**/*.d.ts`, `tests/**`.

Config `vitest.config.ts`:
```ts
coverage: {
  provider: 'v8',
  reporter: ['text', 'html', 'lcov'],
  thresholds: { lines: 80, functions: 80, branches: 80, statements: 80 },
  exclude: ['src/server.ts', 'scripts/**', '**/*.d.ts', 'tests/**']
}
```

---

## 14.1 API Docs — Swagger / OpenAPI

- Spec: OpenAPI 3.1 auto-generada desde schemas Fastify (zod → JSON Schema vía `fastify-type-provider-zod`).
- UI servida en `/docs` (Swagger UI).
- JSON spec en `/docs/json` (consumo por clientes generadores SDK).
- Cada route declara: `summary`, `description`, `tags`, `security`, `response` schemas.
- Tags: `auth`, `locations`, `deliveries`, `health`.
- Auth scheme declarado: `bearerAuth` (JWT).
- Deshabilitar Swagger UI en `NODE_ENV=production` opcional via `SWAGGER_ENABLED=false`.

Ejemplo registro plugin (`src/server.ts`):
```ts
await app.register(import('@fastify/swagger'), {
  openapi: {
    info: { title: 'Logistics API', version: '0.1.0' },
    components: {
      securitySchemes: {
        bearerAuth: { type: 'http', scheme: 'bearer', bearerFormat: 'JWT' }
      }
    }
  }
});
await app.register(import('@fastify/swagger-ui'), { routePrefix: '/docs' });
```

---

## 14.2 Observabilidad — OpenTelemetry

**Pilares**: traces + metrics + logs correlacionados via `trace_id` / `span_id`.

### Setup
- Init en `src/telemetry.ts` **antes** de cualquier import de Fastify/Mongo.
- SDK: `@opentelemetry/sdk-node`.
- Auto-instrumentations: `@opentelemetry/auto-instrumentations-node` (cubre HTTP, Fastify, MongoDB, WS).
- Resource attrs: `service.name=logistics-api`, `service.version`, `deployment.environment`.

### Traces
- Exporter: OTLP/HTTP (`@opentelemetry/exporter-trace-otlp-http`).
- Endpoint: `OTEL_EXPORTER_OTLP_ENDPOINT` (ej. Grafana Tempo, Honeycomb, Jaeger local).
- Sampling: `parentbased_traceidratio` con ratio configurable (`OTEL_TRACES_SAMPLER_ARG=0.1` prod, `1.0` dev).
- Spans custom en services críticos (ej. `location.persist`, `location.broadcast`).

### Metrics
- Exporter: OTLP/HTTP metrics + endpoint Prometheus `/metrics` (`@opentelemetry/exporter-prometheus`).
- Métricas custom:
  - `locations_ingested_total` (counter)
  - `locations_ingest_duration_ms` (histogram)
  - `ws_clients_connected` (gauge)
  - `mongo_query_duration_ms` (histogram, ya auto)
- Métricas runtime: GC, event loop lag, heap (`@opentelemetry/instrumentation-runtime-node`).

### Logs
- Pino + `@opentelemetry/instrumentation-pino` → inyecta `trace_id`/`span_id` en cada log.
- Export logs opcional via OTLP logs exporter.

### Env vars OTel
```
OTEL_SERVICE_NAME=logistics-api
OTEL_EXPORTER_OTLP_ENDPOINT=http://localhost:4318
OTEL_EXPORTER_OTLP_PROTOCOL=http/protobuf
OTEL_TRACES_SAMPLER=parentbased_traceidratio
OTEL_TRACES_SAMPLER_ARG=1.0
OTEL_LOG_LEVEL=info
OTEL_ENABLED=true
```

### Estructura repo (add)
```
src/
├── telemetry.ts          # init SDK (require antes que server.ts)
└── metrics.ts            # counters/histograms custom
```

Entry point:
```ts
// src/server.ts
import './telemetry';  // PRIMERA línea
import Fastify from 'fastify';
// ...
```

---

## 15. Roadmap Post-MVP (NO implementar ahora)

1. Multi-user + roles (admin, dispatcher, driver).
2. Geofencing + alertas entrada/salida zona.
3. Asignación de deliveries + algoritmo ruta óptima.
4. Push notifications.
5. Replay histórico animado.
6. Métricas agregadas (km/día, tiempo activo).
7. Migración M0 → M10 (sharding por userId).

---

## 16. Criterios Aceptación MVP

- [ ] User puede login y obtener JWT.
- [ ] POST location persiste en Atlas con índice 2dsphere activo.
- [ ] GET current retorna última coord < 200ms p95.
- [ ] GET history filtra rango correcto.
- [ ] WS push entrega update < 500ms desde POST.
- [ ] TTL purga docs > 30 días.
- [ ] Test suite verde en CI.
- [ ] **Coverage ≥ 80%** (lines/functions/branches/statements) — CI bloquea bajo umbral.
- [ ] Swagger UI accesible en `/docs` con todos endpoints documentados + auth scheme.
- [ ] OpenTelemetry exportando traces + metrics a backend OTLP, `trace_id` en logs.
- [ ] Endpoint `/metrics` Prometheus-compatible activo.
- [ ] Deploy reproducible desde `.env.example` + `README`.
