# Architecture

## System Context

```mermaid
flowchart LR
    User[Tourist<br/>browser/mobile]
    FE[PickMe Mockup Frontend<br/>React, deferred repo]
    BE[Tour Planner Backend<br/>NestJS + Prisma]
    DB[(Supabase Postgres)]
    Maps[Google Maps API<br/>Distance / Geocode / Places]
    PickMe[PickMe Scheduled Rides<br/>mocked handoff stub]

    User -->|HTTPS| FE
    FE -->|REST + JSON| BE
    BE -->|SQL via session pooler| DB
    BE -->|server-side calls| Maps
    BE -->|POST plan rides| PickMe
```

The browser never sees the Google Maps API key — the backend proxies every Maps call. The browser does render maps itself using the Google Maps JS SDK, but with a frontend-only key restricted to map rendering / display only (no Distance, no Places via REST).

## NestJS Internal Layout

```mermaid
flowchart TB
    Main[main.ts<br/>Bootstrap]
    App[AppModule]
    subgraph Common
      Prisma[PrismaModule<br/>PrismaService]
      Config[ConfigModule<br/>Joi-validated .env]
      Filters[HttpExceptionFilter]
    end
    subgraph Features
      Users[UsersModule]
      Catalog[CatalogModule<br/>Destinations + PredefinedPlans]
      Plans[PlansModule<br/>Plan + Cluster + DayPlan]
      Scheduling[SchedulingModule<br/>Rides + Scheduler + Pricing + Handoff]
      MapsM[MapsModule<br/>Google Maps proxy]
      Health[HealthModule]
    end

    Main --> App
    App --> Prisma
    App --> Config
    App --> Filters
    App --> Users
    App --> Catalog
    App --> Plans
    App --> Scheduling
    App --> MapsM
    App --> Health
    Catalog --> Plans
    Plans --> Scheduling
    Scheduling --> MapsM
    Users --> Prisma
    Catalog --> Prisma
    Plans --> Prisma
    Scheduling --> Prisma
```

## Request Flow — "User edits a ride's spent time"

```mermaid
sequenceDiagram
    participant FE as Frontend
    participant API as RidesController
    participant Sched as SchedulerService
    participant Maps as MapsService
    participant Price as PricingService
    participant DB as Prisma/Postgres

    FE->>API: PATCH /rides/{id} { spentTimeMinutes: 90 }
    API->>DB: load ride + day + cluster + plan
    API->>Sched: recompute(planId)
    Sched->>DB: load all rides for plan, sorted
    loop each downstream ride after the edited one
      Sched->>Maps: distance(pickup, destination) if endpoints changed
      Maps-->>Sched: { distanceKm, durationMinutes } (cached if available)
      Sched->>Sched: nextPickup = prevArrival + spent + travel*1.15
      Sched->>Sched: validate deadlines (cluster checkout, departure flight)
    end
    Sched->>Price: recompute(planId)
    Price->>DB: update ride.priceLkr, cluster.totalPriceLkr, plan.totalPriceLkr
    Sched-->>API: { warnings: [], updatedRides }
    API-->>FE: 200 OK with updated plan tree
```

Two key invariants this flow relies on:

1. **Single writer for prices.** Only `PricingService` writes `priceLkr`, `cluster.totalPriceLkr`, `plan.totalPriceLkr`. Everywhere else those columns are read-only.
2. **Single writer for the pickup chain.** Only `SchedulerService` mutates `pickupDateTime` on downstream rides. Controllers never bypass it.

## Request Flow — "User imports a predefined plan"

```mermaid
sequenceDiagram
    participant FE as Frontend
    participant API as PredefinedPlansController
    participant Catalog as PredefinedPlansService
    participant DB as Prisma/Postgres
    participant Sched as SchedulerService

    FE->>API: POST /predefined-plans/{id}/import {arrivalDateTime, departureDateTime, ...}
    API->>Catalog: import(predefinedPlanId, userId, arrival/departure)
    Catalog->>DB: BEGIN transaction
    Catalog->>DB: insert Plan
    loop each PredefinedClusterTemplate
      Catalog->>DB: insert Cluster
      loop each PredefinedDayTemplate
        Catalog->>DB: insert DayPlan
        loop each destination in JSON
          Catalog->>DB: insert ScheduledRide (INTRA_DAY, prelim pickup time)
        end
      end
    end
    Catalog->>DB: insert ARRIVAL_META, TRANSIT_META(s), DEPARTURE_META rides
    Catalog->>DB: COMMIT
    Catalog->>Sched: recompute(planId)
    Sched-->>API: warnings (e.g., flight deadline conflict)
    API-->>FE: 201 Created with the new editable Plan
```

The import is a **deep copy** — templates remain immutable, the user freely edits their copy.

## Request Flow — "User finalises plan → handoff"

```mermaid
sequenceDiagram
    participant FE as Frontend
    participant API as PlansController
    participant Handoff as HandoffService
    participant Stub as PickMe Stub
    participant DB as Prisma/Postgres

    FE->>API: POST /plans/{id}/schedule
    API->>DB: load plan + all rides
    API->>Handoff: submit(plan)
    Handoff->>Stub: POST /pickme/handoff { rides: [...] }
    Stub-->>Handoff: 202 Accepted { pickmeRefs: [...] }
    Handoff->>DB: update each ride.status = HANDED_OFF
    Handoff->>DB: update plan.status = SCHEDULED
    API-->>FE: 200 OK
```

The stub mirrors what the real PickMe scheduled-rides API will accept. It lives at `POST /mock/pickme-handoff` in dev and returns a deterministic response so the team can demo without external dependencies.

## Cross-Cutting Concerns

- **Validation** — `class-validator` + `class-transformer` via global `ValidationPipe({ whitelist: true, transform: true })`. DTOs live next to their module under `dto/`.
- **Error shape** — global `HttpExceptionFilter` formats all errors as `{ statusCode, message, error, timestamp, path }`.
- **Config** — `ConfigModule.forRoot({ isGlobal: true, validate })` with a Joi schema; missing env vars fail at boot, not at request time.
- **Logging** — built-in Nest Logger; structured JSON in production (deferred for PoC).
- **OpenAPI** — `@nestjs/swagger` auto-generates docs at `/docs/api` for the team.
- **CORS** — enabled for the frontend dev origin only.

## Deployment Sketch (out of PoC scope)

For grading the project runs locally:

```
backend:  npm run start:dev    → http://localhost:3000
swagger:  http://localhost:3000/docs/api
db:       Supabase project (free tier, session pooler endpoint in .env)
```

A future deploy would put the backend on Fly.io / Railway and use Supabase's hosted Postgres directly. No infra is planned for the PoC.
