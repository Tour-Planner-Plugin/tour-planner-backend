# Module Ownership — 5-Way Split

The backend is divided into 5 cohesive modules, each with a single owner. Every PR is reviewed by the module's owner; cross-module touches need both owners to sign off.

| # | Module | Owner | Backup |
|---|--------|-------|--------|
| 1 | Common + Users | _TBD_ | _TBD_ |
| 2 | Catalog | _TBD_ | _TBD_ |
| 3 | Plans + Clusters + DayPlans | _TBD_ | _TBD_ |
| 4 | Scheduling + Pricing + Handoff | _TBD_ | _TBD_ |
| 5 | Maps + DevOps + Docs | _TBD_ | _TBD_ |

> Fill in the **Owner** column on Day 1 of the project. Backup is a second member who can review when the owner is unavailable — pick someone in a related module (e.g., Catalog ↔ Plans, Scheduling ↔ Maps).

---

## Module 1 — Common + Users

**Owns**
- [src/common/](../src/common/) — `PrismaModule`, `PrismaService`, `ConfigModule`, global filters, shared DTOs
- [src/users/](../src/users/) — single seeded test user, `GET /users/me`
- The `User` section of [prisma/schema.prisma](../prisma/schema.prisma)
- The user portion of [prisma/seed.ts](../prisma/seed.ts)

**Responsibilities**
- Ship `PrismaService` so every other module can inject it.
- Validate `.env` at boot with a Joi schema. Missing vars → fail fast.
- Own the global `HttpExceptionFilter` and ensure error shape matches the [API contract](api-contract.md#error-shape).

**Hand-offs to other modules**
- Everyone consumes `PrismaService`. Breaking changes here go to all owners for review.

---

## Module 2 — Catalog

**Owns**
- [src/catalog/](../src/catalog/) — destinations and predefined plans, filter/list/get, **import-to-user**
- The `Destination`, `PredefinedPlan`, `PredefinedClusterTemplate`, `PredefinedDayTemplate` sections of [prisma/schema.prisma](../prisma/schema.prisma)
- The catalog portion of [prisma/seed.ts](../prisma/seed.ts) — ~20 destinations and ~5 predefined plans

**Responsibilities**
- Filtering by `totalDays` and `baseHotelCity` is index-backed (don't break the indexes).
- The import endpoint is a **transactional deep copy** — Cluster + DayPlan + ScheduledRide rows must all land in one transaction with no orphaning.
- After import, trigger `SchedulerService.recompute(planId)` so the new plan has valid pickup times and prices.

**Hand-offs**
- Import flow creates a `Plan` (Module 3's territory) and rides (Module 4's). Coordinate on the deep-copy shape.

---

## Module 3 — Plans + Clusters + DayPlans

**Owns**
- [src/plans/](../src/plans/) — CRUD for `Plan`, `Cluster`, `DayPlan`; ordering; arrival/departure config
- The `Plan`, `Cluster`, `DayPlan` sections of [prisma/schema.prisma](../prisma/schema.prisma)

**Responsibilities**
- Validation: cluster `sequenceOrder` is contiguous; `DayPlan.dayIndex` is 1..N; `numDays` matches child count.
- Mutations call `SchedulerService.recompute(planId)` after the DB write — never write `ScheduledRide.pickupDateTime` directly.
- `POST /plans/:id/schedule` delegates to `HandoffService` (Module 4).

**Hand-offs**
- Plan mutations *always* trigger the scheduler — Module 4's tests assume this.

---

## Module 4 — Scheduling + Pricing + Handoff

**Owns**
- [src/scheduling/](../src/scheduling/) — ride CRUD, **the scheduler**, **the pricer**, **the handoff stub**
- The `ScheduledRide` model and `PlanStatus`, `RideStatus`, `RideType`, `DayEndType` enums in [prisma/schema.prisma](../prisma/schema.prisma)

**Responsibilities**
- `SchedulerService` is the **single writer** of `ScheduledRide.pickupDateTime`. Every cascade goes through it.
- `PricingService` is the **single writer** of `priceLkr`, `cluster.totalPriceLkr`, `plan.totalPriceLkr`.
- Emit warnings (not errors) for soft deadline conflicts — see [api-contract.md](api-contract.md#warnings-vs-errors).
- The handoff stub at `POST /mock/pickme-handoff` returns a deterministic response so demos are reproducible.

**Hand-offs**
- Consumes `MapsService.distance()` for every ride leg.
- Produces the most fragile code in the repo — needs the densest test coverage.

---

## Module 5 — Maps + DevOps + Docs

**Owns**
- [src/maps/](../src/maps/) — wraps `@googlemaps/google-maps-services-js`, exposes `/maps/geocode`, `/maps/autocomplete`, `/maps/distance`
- [src/health/](../src/health/) — `/health` for readiness checks
- [docs/](../docs/) — keeps all five docs in this folder current
- CI workflow files under `.github/workflows/` once they're added
- Swagger config in `main.ts`
- The backend [README.md](../README.md)

**Responsibilities**
- The Google Maps API key never leaks beyond `MapsService`. Other modules ask for `{ distanceKm, durationMinutes }`, not the raw response.
- Cache Distance Matrix responses on the ride row (`travelDistanceKm`, `travelDurationMinutes`) — don't re-call on every read.
- Keep `docs/api-contract.md` in sync with reality when other modules add/change endpoints. This is a shared responsibility but Module 5 is the steward.

**Hand-offs**
- Module 4 is the heaviest Maps consumer — coordinate on rate limits and error shape.

---

## Cross-Module Rules

- **Schema edits cross every module** — see the schema-touching rules in [development-flow.md](development-flow.md#5-touching-the-schema).
- **The API contract is shared** — a public-facing change in any module updates [api-contract.md](api-contract.md) in the same PR.
- **No silent skipping of the scheduler** — Modules 2 and 3 must call `SchedulerService.recompute(planId)` after writes that affect ride timing.
- **Daily sync** — 15 min standup; each owner says what they touched, what they'll touch, blockers. This is when schema PRs get queued so they don't collide.
