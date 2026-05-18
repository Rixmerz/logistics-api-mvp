# Logistics API — Real-Time GPS Tracking (MVP)

> Fastify + MongoDB Atlas + WebSocket + OpenTelemetry. Single-user MVP for a courier/driver real-time location tracker.

[![Node](https://img.shields.io/badge/node-20%20LTS-339933?logo=node.js&logoColor=white)](https://nodejs.org)
[![TypeScript](https://img.shields.io/badge/TypeScript-5-3178C6?logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![Fastify](https://img.shields.io/badge/Fastify-4-000000?logo=fastify&logoColor=white)](https://fastify.dev/)
[![MongoDB](https://img.shields.io/badge/MongoDB-Atlas-47A248?logo=mongodb&logoColor=white)](https://www.mongodb.com/atlas)
[![OpenTelemetry](https://img.shields.io/badge/OpenTelemetry-traces%20%2B%20metrics-425CC7?logo=opentelemetry&logoColor=white)](https://opentelemetry.io)
[![Coverage](https://img.shields.io/badge/coverage-%E2%89%A5%2080%25-brightgreen)](#testing)
[![License](https://img.shields.io/badge/license-MIT-blue.svg)](#license)

---

## Table of Contents

- [Why this exists](#why-this-exists)
- [Architecture](#architecture)
- [Stack](#stack)
- [Quick start](#quick-start)
- [Configuration](#configuration)
- [API reference](#api-reference)
- [WebSocket protocol](#websocket-protocol)
- [Data model](#data-model)
- [Observability](#observability)
- [Testing](#testing)
- [Project layout](#project-layout)
- [Operational notes](#operational-notes)
- [Roadmap](#roadmap)
- [License](#license)

---

## Why this exists

Most "fleet tracking" SaaS solutions overshoot for a one-courier operation: multi-tenant auth, billing, dispatcher consoles, route optimisation. This project is the **smallest serious backend** that still earns the word *production* — schema-validated input, indexed geo storage, JWT auth, real-time WebSocket fan-out, OpenTelemetry traces/metrics/logs, and ≥ 80 % test coverage gated in CI.

Built to a written spec ([`spec.md`](./spec.md)) and intentionally **MVP-scoped**: one user, one DB, one process. Everything else is on the explicit [roadmap](#roadmap).

## Architecture

```
        ┌──────────────────┐
        │ Mobile / GPS dev │
        └────────┬─────────┘
                 │ HTTPS  POST /api/v1/locations
                 ▼
   ┌──────────────────────────┐        ┌─────────────────────┐
   │   Fastify API (Node 20)  │◀──────▶│  MongoDB Atlas (M0) │
   │ ─ JWT auth               │        │  users · locations  │
   │ ─ zod-validated routes   │        │  deliveries · TTL   │
   │ ─ rate-limit, helmet     │        └─────────────────────┘
   │ ─ OTel auto + custom     │
   └──────────┬───────────────┘
              │ WS push  (location.update)
              ▼
       ┌────────────────┐
       │  Dashboard Web │
       └────────────────┘
```

- **Stateless HTTP** — horizontally scalable in front of the same Atlas cluster.
- **WebSocket fan-out** — broadcaster keeps a tiny in-memory client set (≤ 5) per spec.
- **2dsphere geo index** on `locations.location` so `$near` / `$geoWithin` come for free.
- **TTL index** on `recordedAt` auto-purges docs > 30 days — the M0 free tier (512 MB) survives.

## Stack

| Layer            | Choice                                                                 | Why                                            |
| ---------------- | ---------------------------------------------------------------------- | ---------------------------------------------- |
| Runtime          | Node.js 20 LTS                                                          | Long-term support, native `fetch`, perf        |
| Framework        | [Fastify 4](https://fastify.dev/)                                       | ~2× Express throughput, schema-first           |
| Driver           | `mongodb` (official) — no Mongoose                                      | Skip the ODM overhead for an MVP               |
| Validation       | [`zod`](https://zod.dev) (req + env)                                    | One source of truth → JSON Schema for Swagger  |
| Auth             | [`@fastify/jwt`](https://github.com/fastify/fastify-jwt) HS256          | Single-user, single-secret                     |
| Real-time        | [`@fastify/websocket`](https://github.com/fastify/fastify-websocket)    | Same process, no broker required               |
| Hardening        | `@fastify/helmet`, `@fastify/cors`, `@fastify/rate-limit`               | Baseline security headers + 60 rpm ingest cap  |
| Docs             | `@fastify/swagger` + `swagger-ui` (OpenAPI 3.1)                         | `/docs` UI, `/docs/json` machine spec          |
| Observability    | OpenTelemetry SDK + auto-instrumentations + Prometheus exporter         | Traces, metrics, log correlation               |
| Logging          | [`pino`](https://getpino.io) + OTel trace injection                     | JSON logs with `trace_id` / `span_id`          |
| Tests + coverage | [`vitest`](https://vitest.dev) + `@vitest/coverage-v8`                  | Vite-fast, native ESM, 80 % gate               |
| Language         | TypeScript 5 — `strict`, `noUncheckedIndexedAccess`                     | Pre-empt the boring bugs                       |
| Package manager  | **pnpm**                                                                | Strict lockfile, content-addressable store     |

## Quick start

### Prerequisites

- Node.js ≥ 20
- [pnpm](https://pnpm.io/installation) ≥ 9 (`corepack enable && corepack prepare pnpm@latest --activate`)
- A MongoDB connection string — Atlas M0 free tier works, or a local `mongod`

### Install

```bash
pnpm install
cp .env.example .env
# Edit .env — at minimum set MONGO_URI and a 32+ char JWT_SECRET
```

### Seed the single user + indexes

```bash
pnpm seed
# → Seeded user 'driver1' (id=...)
```

### Run

```bash
# Dev mode (tsx + watch)
pnpm dev

# Production mode
pnpm build && pnpm start
```

Once up:

| Surface                    | URL                                       |
| -------------------------- | ----------------------------------------- |
| API base                   | `http://localhost:3000/api/v1`            |
| Swagger UI                 | `http://localhost:3000/docs`              |
| OpenAPI JSON               | `http://localhost:3000/docs/json`         |
| Health                     | `http://localhost:3000/api/v1/health`     |
| Prometheus metrics scrape  | `http://localhost:9464/metrics`           |

### One-shot smoke test

```bash
# 1. Login
TOKEN=$(curl -s -X POST http://localhost:3000/api/v1/auth/login \
  -H 'content-type: application/json' \
  -d '{"username":"driver1","password":"changeme123"}' | jq -r .token)

# 2. Push a ping
curl -s -X POST http://localhost:3000/api/v1/locations \
  -H "authorization: Bearer $TOKEN" -H 'content-type: application/json' \
  -d '{"lat":-34.6037,"lng":-58.3816,"accuracy":5,"recordedAt":"'"$(date -u +%FT%TZ)"'"}'

# 3. Read it back
curl -s -H "authorization: Bearer $TOKEN" \
  http://localhost:3000/api/v1/locations/current | jq
```

## Configuration

All config is environment-driven and validated at boot with `zod` — the process refuses to start with an invalid env (no half-broken deploys).

| Var                             | Default                         | Notes                                                |
| ------------------------------- | ------------------------------- | ---------------------------------------------------- |
| `NODE_ENV`                      | `development`                   | `development \| production \| test`                  |
| `PORT`                          | `3000`                          | HTTP listen port                                     |
| `MONGO_URI`                     | _required_                      | Atlas SRV string or `mongodb://…`                    |
| `MONGO_DB_NAME`                 | `logistics`                     | Database name                                        |
| `JWT_SECRET`                    | _required_                      | Must be ≥ 32 chars                                   |
| `JWT_EXPIRES_IN`                | `86400`                         | Seconds                                              |
| `LOG_LEVEL`                     | `info`                          | pino levels                                          |
| `CORS_ORIGIN`                   | `http://localhost:5173`         | Comma-separated allowlist                            |
| `SWAGGER_ENABLED`               | `true`                          | Disable Swagger UI in prod if you'd rather           |
| `SEED_USERNAME` / `SEED_PASSWORD` | `driver1` / `changeme123`     | Used only by `pnpm seed`                             |
| `OTEL_ENABLED`                  | `true`                          | Toggle the whole SDK                                 |
| `OTEL_SERVICE_NAME`             | `logistics-api`                 | Resource attr                                        |
| `OTEL_EXPORTER_OTLP_ENDPOINT`   | `http://localhost:4318`         | Tempo/Honeycomb/Jaeger/etc.                          |
| `OTEL_TRACES_SAMPLER_ARG`       | `1.0`                           | `0.1` recommended in prod                            |
| `PROMETHEUS_PORT`               | `9464`                          | Scrape endpoint port                                 |

See [`.env.example`](./.env.example).

## API reference

Base path: `/api/v1`. Auth: `Authorization: Bearer <jwt>` on everything except `/auth/login` and `/health`. All responses are JSON; errors follow a single envelope:

```json
{
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "lat out of range",
    "details": { "field": "lat", "value": 91 }
  }
}
```

| Method | Path                            | Auth | Purpose                                            |
| ------ | ------------------------------- | :--: | -------------------------------------------------- |
| POST   | `/auth/login`                   |  ·   | Exchange `username`+`password` for a JWT (24 h)   |
| POST   | `/locations`                    |  ✓   | Ingest a GPS ping (60 rpm rate-limited)           |
| GET    | `/locations/current`            |  ✓   | Last known position                                |
| GET    | `/locations/history?from&to`    |  ✓   | Range query, `limit ≤ 1000`, default 100          |
| GET    | `/locations/track?from&to`      |  ✓   | GeoJSON `LineString` + distance + duration         |
| POST   | `/deliveries`                   |  ✓   | Create a delivery (origin → destination)           |
| GET    | `/deliveries`                   |  ✓   | List deliveries (newest first)                     |
| PATCH  | `/deliveries/:id/status`        |  ✓   | Update lifecycle status                            |
| GET    | `/health`                       |  ·   | Liveness + Mongo ping                              |

The exhaustive request/response schemas live in **Swagger UI** at `/docs` — every shape there is generated straight from the `zod` schemas in [`src/schemas/`](./src/schemas/index.ts).

### Error codes

| HTTP | `code`                            |
| ---- | --------------------------------- |
| 400  | `VALIDATION_ERROR`                |
| 401  | `AUTH_INVALID` / `AUTH_MISSING`   |
| 404  | `NOT_FOUND`                       |
| 409  | `CONFLICT`                        |
| 429  | `RATE_LIMITED`                    |
| 500  | `INTERNAL_ERROR`                  |

## WebSocket protocol

Endpoint: `WS /ws/location?token=<JWT>`

| Direction       | Payload                                                              |
| --------------- | -------------------------------------------------------------------- |
| Server → Client | `{ "event": "connected" }` once on auth success                      |
| Server → Client | `{ "event": "location.update", "data": { lat, lng, recordedAt } }`   |
| Client → Server | `"ping"` → server replies `"pong"` (keepalive, 30 s)                 |

Concurrent clients are capped at **5** (dashboard scenario); the 6th gets `1013 max clients reached`. Unauthenticated handshakes close with `1008`.

```js
// Browser
const ws = new WebSocket(`ws://localhost:3000/ws/location?token=${token}`);
ws.onmessage = (e) => console.log(JSON.parse(e.data));
setInterval(() => ws.readyState === 1 && ws.send('ping'), 30_000);
```

## Data model

### `users`

```json
{ "_id": "ObjectId", "username": "string (unique)",
  "passwordHash": "bcrypt(cost=12)", "role": "driver", "createdAt": "ISODate" }
```

### `locations`

```json
{
  "_id": "ObjectId", "userId": "ObjectId",
  "location": { "type": "Point", "coordinates": [lng, lat] },
  "accuracy": 5.2, "speed": 12.5, "heading": 180, "battery": 87,
  "recordedAt": "ISODate", "receivedAt": "ISODate"
}
```

Indexes (created by `pnpm create-indexes` / on first boot):

- `{ location: "2dsphere" }` — geo queries
- `{ userId: 1, recordedAt: -1 }` — history scans
- `{ recordedAt: 1 }` **TTL 30 d** — `locations_ttl_30d`

### `deliveries`

```json
{
  "_id": "ObjectId", "userId": "ObjectId",
  "origin":      { "type": "Point", "coordinates": [lng, lat] },
  "destination": { "type": "Point", "coordinates": [lng, lat] },
  "status": "pending|in_progress|delivered|cancelled",
  "createdAt": "ISODate", "completedAt": "ISODate|null"
}
```

## Observability

OpenTelemetry is imported as **the first statement** of `src/server.ts` so auto-instrumentations patch HTTP, Fastify, MongoDB, and Pino *before* any other module loads.

### Traces

- Exporter: OTLP/HTTP → `OTEL_EXPORTER_OTLP_ENDPOINT/v1/traces`
- Sampler: `parentbased_traceidratio` driven by `OTEL_TRACES_SAMPLER_ARG`
- Auto-spans for every route + Mongo command; logs carry the active `trace_id` / `span_id`

### Metrics

Custom counters/histograms (see [`src/metrics.ts`](./src/metrics.ts)):

| Name                              | Type              | Description                          |
| --------------------------------- | ----------------- | ------------------------------------ |
| `locations_ingested_total`        | counter           | Total ingest pings                   |
| `locations_ingest_duration_ms`    | histogram (ms)    | POST `/locations` handler latency    |
| `ws_clients_connected`            | up-down counter   | Active WS clients                    |

Prometheus scrape: `GET http://localhost:9464/metrics`.

### Logs

`pino` JSON to stdout, auto-instrumented by `@opentelemetry/instrumentation-pino` so every record contains `trace_id` / `span_id` — pipe to Loki / Datadog / whatever and pivot to traces in one click.

## Testing

```bash
pnpm test               # vitest run
pnpm test:watch         # interactive
pnpm test:coverage      # v8 coverage + 80 % threshold
```

- **Unit** — service-level (distance calc, schema invariants, error envelope).
- **Integration** — to be added against a Mongo testcontainer / Atlas test cluster.
- **E2E** (next) — login → POST location → GET current → WS receive.

CI **must** fail the build below 80 % on `lines / functions / branches / statements` (see [`vitest.config.ts`](./vitest.config.ts)). Reporters emit `text`, `html`, and `lcov` (for Codecov / SonarQube).

## Project layout

```
.
├── src/
│   ├── server.ts                   # entry — telemetry first, then bootstrap
│   ├── app.ts                      # Fastify wiring (plugins, routes, error handler)
│   ├── telemetry.ts                # OTel SDK init (loaded before everything)
│   ├── config.ts                   # env load + zod validation
│   ├── db.ts                       # Mongo client singleton + indexes
│   ├── errors.ts                   # AppError + error codes
│   ├── metrics.ts                  # custom OTel meters
│   ├── plugins/
│   │   ├── auth.ts                 # @fastify/jwt + authenticate decorator
│   │   └── websocket.ts            # /ws/location handler
│   ├── routes/
│   │   ├── auth.ts                 # POST /auth/login
│   │   ├── locations.ts            # /locations/* CRUD + 60 rpm rate limit
│   │   ├── deliveries.ts           # /deliveries/* CRUD
│   │   └── health.ts               # /health
│   ├── schemas/index.ts            # zod request/response schemas
│   ├── services/
│   │   ├── auth.service.ts         # bcrypt verify
│   │   ├── location.service.ts     # persist, query, GeoJSON track + haversine
│   │   └── delivery.service.ts     # lifecycle
│   ├── util/zod-to-json.ts         # zod → JSON Schema for Swagger
│   └── ws/broadcaster.ts           # in-memory WS fan-out (≤ 5 clients)
├── scripts/
│   ├── seed.ts                     # create the single MVP user
│   └── create-indexes.ts           # idempotent index sync
├── tests/                          # vitest suites
├── spec.md                         # source-of-truth product spec
├── .env.example
├── package.json
├── tsconfig.json
└── vitest.config.ts
```

## Operational notes

- **bcrypt cost 12** — tune per host CPU; 12 is the modern sweet spot for ~250 ms login.
- **Rate limit** — `POST /locations` is capped at 60 rpm (one ping per second is plenty for a courier UX). Other routes share a soft global cap.
- **Body limit** — 4 KB. A GPS ping is < 200 B; anything bigger is suspect.
- **Mongo pool** — 10 connections; M0 sustains this comfortably.
- **TTL** — 30 d retention keeps the free tier (512 MB) sustainable. Migration to M10 with sharding is on the roadmap.
- **Logs are PII-aware** — `authorization` headers, `password`, and `token` fields are redacted via pino's `redact` config.

### Deploy

Build once, run anywhere with Node 20:

```bash
pnpm build           # tsc → dist/
node dist/server.js  # set env, expose :3000 + :9464
```

Healthcheck: `GET /health`. Targets: Railway, Fly.io, Render, Cloud Run — anything with an OTLP-friendly egress and an Atlas IP allowlist entry.

## Roadmap

Explicitly **not** in this MVP — captured here so contributors don't accidentally implement them and balloon the surface:

1. Multi-user + roles (admin / dispatcher / driver).
2. Geofencing + enter/exit alerts.
3. Delivery assignment + route optimisation.
4. Push notifications.
5. Animated history replay.
6. Aggregated metrics (km/day, active time).
7. Atlas M0 → M10 with sharding by `userId`.

## License

MIT © 2026 — see [LICENSE](./LICENSE).
