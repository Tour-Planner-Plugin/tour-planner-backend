# health/

Readiness / liveness probe. Used by Swagger smoke tests and any future container orchestrator.

## Owner

Module 5 (Maps + DevOps + Docs). See [docs/module-ownership.md](../../docs/module-ownership.md).

## Files

| File | Role |
|------|------|
| [health.module.ts](health.module.ts) | Module registration |
| [health.controller.ts](health.controller.ts) | `GET /health` — pings Postgres |

## Endpoints

| Method | Path | Returns |
|--------|------|---------|
| `GET` | `/health` | `{ status: "ok" \| "degraded", db: "ok" \| "down" }` |

## What it checks

- **`db`** — runs `SELECT 1` via Prisma. If the Supabase pooler is unreachable or the connection has died, `db` flips to `"down"` and `status` becomes `"degraded"`.

Maps connectivity is **not** checked here on every probe — Google's quota means a per-request ping would be expensive. Add a separate `/health/maps` if you ever need it.

## Hand-offs

Nothing depends on this module. It's a leaf that imports `PrismaService` only.
