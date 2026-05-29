# catalog/

The **browsing layer**. Everything the user sees *before* they start customising their own trip lives here:

1. **Destinations** — a curated list of places worth visiting (Temple of the Tooth, Sigiriya Rock, Galle Fort, Ella Nine Arch Bridge, etc.). Think of it as the master "what's in Sri Lanka" catalogue.
2. **Predefined plans** — ready-made tour templates ("Kandy Cultural 5-Day", "Galle Beach 3-Day", "Sri Lanka Highlights 7-Day"). Each template bundles destinations into days and clusters so the user can pick one and tweak instead of starting from scratch.

The landing page hits this module. It's **read-mostly** — only the team's seed script writes to these tables. The single write endpoint is the **import** flow, which copies a template into the user's own editable `Plan` (in [plans/](../plans/)) and leaves the template untouched.

## Owner

Module 2 (Catalog). See [docs/module-ownership.md](../../docs/module-ownership.md).

## What the user experiences

```
[Landing page]
   │
   ├─ "Browse destinations"     →  GET /destinations?city=Kandy
   │
   └─ "Browse tour plans"       →  GET /predefined-plans?totalDays=5&baseHotelCity=Kandy
        │
        └─ "Use this plan"      →  POST /predefined-plans/{id}/import
             │
             └─ creates an editable Plan in plans/ — user can now edit it
```

## Files

| File | Role |
|------|------|
| [catalog.module.ts](catalog.module.ts) | Module registration |
| [destinations.controller.ts](destinations.controller.ts) | HTTP layer for `/destinations*` |
| [destinations.service.ts](destinations.service.ts) | List/get destinations with optional `city` / `category` filter |
| [predefined-plans.controller.ts](predefined-plans.controller.ts) | HTTP layer for `/predefined-plans*` |
| [predefined-plans.service.ts](predefined-plans.service.ts) | List/get/**import** predefined plans |
| [dto/list-destinations-query.dto.ts](dto/list-destinations-query.dto.ts) | Query DTO for destinations |
| [dto/list-predefined-plans-query.dto.ts](dto/list-predefined-plans-query.dto.ts) | Query DTO — `totalDays`, `baseHotelCity` (both indexed) |
| [dto/import-predefined-plan.dto.ts](dto/import-predefined-plan.dto.ts) | Body for the import endpoint (arrival/departure info) |

## Endpoints

| Method | Path | Purpose |
|--------|------|---------|
| `GET` | `/destinations` | List with optional `city` / `category` |
| `GET` | `/destinations/:id` | One destination |
| `GET` | `/predefined-plans` | List with `totalDays` / `baseHotelCity` filter |
| `GET` | `/predefined-plans/:id` | Full template tree |
| `POST` | `/predefined-plans/:id/import` | Deep-copy template → new editable `Plan` |

See [docs/api-contract.md#module-2--catalog](../../docs/api-contract.md#module-2--catalog).

## Tables touched

`Destination`, `PredefinedPlan`, `PredefinedClusterTemplate`, `PredefinedDayTemplate`. See [docs/database.md](../../docs/database.md) for the ERD and per-table notes.

## The import flow (deep copy)

Why a deep copy? Because templates are shared across all users — letting one user edit a template would corrupt it for everyone. So the import endpoint clones the template tree into fresh rows owned by the user:

```
POST /predefined-plans/:id/import
  └─ BEGIN tx
     ├─ insert Plan
     ├─ for each PredefinedClusterTemplate (in order)
     │   ├─ insert Cluster
     │   ├─ for each PredefinedDayTemplate
     │   │   ├─ insert DayPlan
     │   │   └─ for each destination in template JSON
     │   │       └─ insert ScheduledRide (INTRA_DAY, prelim pickup)
     ├─ insert ARRIVAL_META / TRANSIT_META(s) / DEPARTURE_META rides
     └─ COMMIT
  └─ SchedulerService.recompute(planId)   ← assigns final pickup times + prices
```

The whole insert must be one transaction so a partial copy can never leak.

## Seed data

[prisma/seed.ts](../../prisma/seed.ts) populates ~20 destinations across Colombo / Kandy / Galle / Ella / Sigiriya and ~5 predefined plans (3-, 5-, 7-day variants). Re-run with `npx prisma db seed`.

The catalog is **only ever populated by the seed** in the PoC — there's no admin UI. To add a new template, update `seed.ts` and re-run.

## Hand-offs

- **Module 3 (Plans)** — the import flow creates a `Plan` and its child rows; coordinate on the deep-copy shape.
- **Module 4 (Scheduling)** — import calls `SchedulerService.recompute(planId)` after the transaction.
