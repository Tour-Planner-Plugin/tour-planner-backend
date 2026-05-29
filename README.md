# PickMe Tour Planner Plugin — Backend

A NestJS backend for a PickMe plugin that lets tourists plan multi-day, multi-destination itineraries and submit the whole trip to PickMe as a chain of scheduled rides.

> **PoC level.** Frontend is a static mockup of the PickMe home (the **More** tile becomes **Tour Planner**), then real plugin pages that hit this backend. The frontend repo is deferred — this README covers only the backend.

## Quick Look

```mermaid
flowchart LR
    User[Tourist]
    FE[PickMe Mockup<br/>Frontend - deferred]
    BE[Tour Planner Backend<br/>NestJS + Prisma]
    DB[(Supabase Postgres)]
    Maps[Google Maps API]
    PickMe[PickMe Scheduled Rides<br/>mocked handoff]

    User --> FE --> BE
    BE -->|SQL| DB
    BE -->|server-side| Maps
    BE -->|finalised plan| PickMe
```

The data model is a three-level hierarchy: **Plan → Cluster → Day → Scheduled Ride**. A **Cluster** is a stay at one resident location; **meta-rides** stitch clusters together and bracket the trip at arrival and departure. See [docs/project-idea.md](docs/project-idea.md) for the full picture.

## Stack

- **Runtime:** Node.js ≥ 20, NestJS 10
- **DB:** Supabase Postgres (session pooler) via Prisma
- **External APIs:** Google Maps (Distance Matrix, Geocoding, Places) — backend-proxied so the key never leaves the server
- **No auth** for the PoC (single seeded test user)
- **No driver assignment** — scheduled rides are handed off to PickMe's existing scheduled-rides feature via a mocked endpoint
- **Pricing:** distance-based, in LKR, rolled up per cluster and per plan

## Quickstart

```bash
git clone <repo-url>
cd tour-planner-backend
npm install
cp .env.example .env
# fill in DATABASE_URL, DIRECT_URL, GOOGLE_MAPS_API_KEY (see Environment Variables below)
npx prisma migrate dev          # apply schema to Supabase
npx prisma db seed              # populate test user + catalog
npm run start:dev               # http://localhost:3000
# Swagger UI: http://localhost:3000/docs/api
```

## Environment Variables

| Var | Example | Where to get it |
|-----|---------|-----------------|
| `DATABASE_URL` | `postgresql://...pooler.supabase.com:6543/postgres?pgbouncer=true` | Supabase → Settings → Database → Connection pooler |
| `DIRECT_URL` | `postgresql://...supabase.co:5432/postgres` | Supabase → Settings → Database → Direct connection |
| `GOOGLE_MAPS_API_KEY` | `AIza...` | Google Cloud Console (enable Distance Matrix, Geocoding, Places) |
| `PORT` | `3000` | local |
| `PICKME_RIDES_HANDOFF_URL` | `http://localhost:3000/mock/pickme-handoff` | local stub in dev |

## npm Scripts

| Script | Purpose |
|--------|---------|
| `npm run start:dev` | Watch mode, reloads on save |
| `npm run start` | Run compiled `dist/` |
| `npm run build` | Compile TypeScript to `dist/` |
| `npm run lint` | ESLint pass |
| `npm run lint -- --fix` | Auto-fix safe issues |
| `npm run test:unit` | Jest unit suite |
| `npm run test:e2e` | Supertest against a test DB |
| `npx prisma migrate dev --name <slug>` | Schema change + new migration |
| `npx prisma db seed` | Re-run the seed |
| `npx prisma studio` | GUI to browse local DB |

## Folder Tour

```
tour-planner-backend/
├── prisma/
│   ├── schema.prisma           ← single source of truth for the DB
│   ├── migrations/             ← generated
│   └── seed.ts                 ← seeds 1 user + ~20 destinations + ~5 templates
├── src/
│   ├── main.ts                 ← bootstrap, CORS, ValidationPipe, Swagger
│   ├── app.module.ts           ← imports all feature modules
│   ├── common/                 ← PrismaModule, ConfigModule, filters, shared DTOs
│   ├── users/                  ← seeded test user, /users/me
│   ├── catalog/                ← predefined plans + destinations (filter, import)
│   ├── plans/                  ← user plans, clusters, day plans CRUD
│   ├── scheduling/             ← rides, scheduler cascade, pricing, PickMe handoff
│   ├── maps/                   ← Google Maps proxy (geocode, autocomplete, distance)
│   └── health/                 ← /health
├── test/
│   ├── unit/                   ← *.spec.ts per service
│   └── e2e/                    ← supertest against a test DB
├── docs/                       ← design docs (start here as a new joiner)
└── README.md                   ← you are here
```

## Documentation (read in this order)

1. [docs/project-idea.md](docs/project-idea.md) — what we're building and why
2. [docs/architecture.md](docs/architecture.md) — system diagram + internal NestJS layout + request flows
3. [docs/database.md](docs/database.md) — ERD, table-by-table notes, the meta-ride pattern
4. [docs/api-contract.md](docs/api-contract.md) — REST endpoints (Swagger is generated at `/docs/api`)
5. [docs/development-flow.md](docs/development-flow.md) — branching, PRs, demo workflow, troubleshooting
6. [docs/module-ownership.md](docs/module-ownership.md) — who owns what across the 5-member team

## Team

Five members, split by module. See [docs/module-ownership.md](docs/module-ownership.md) for the full breakdown and responsibilities.

| # | Module | Owner |
|---|--------|-------|
| 1 | Common + Users | _TBD_ |
| 2 | Catalog | _TBD_ |
| 3 | Plans + Clusters + DayPlans | _TBD_ |
| 4 | Scheduling + Pricing + Handoff | _TBD_ |
| 5 | Maps + DevOps + Docs | _TBD_ |

## Testing

Tests live next to source for unit (`*.service.spec.ts` beside `*.service.ts`) and in `test/e2e/` for end-to-end. Mock Prisma in unit tests; hit a separate Supabase **test** project (or local Postgres) for E2E — never the dev DB.

The scheduler (`SchedulerService`) and pricer (`PricingService`) are the most fragile code in the repo and need the densest coverage: empty plans, single-cluster plans, multi-cluster plans, edits that violate deadlines, edits that don't, day boundaries.

## Status

Repo is empty as of the planning phase. The next milestone is **Module 1**: scaffold `nest new`, wire `PrismaModule` + `ConfigModule`, write `prisma/schema.prisma`, run the first migration against a shared Supabase project, and ship `GET /users/me`.

## License

See [LICENSE](LICENSE).
