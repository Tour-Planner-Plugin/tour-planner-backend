# Database Design

Supabase Postgres, accessed from NestJS via Prisma. Schema lives in [prisma/schema.prisma](../prisma/schema.prisma). This doc explains the design — the schema file is the source of truth for column types and constraints.

## ERD

```mermaid
erDiagram
    User ||--o{ Plan : owns
    Plan ||--o{ Cluster : contains
    Plan ||--o{ ScheduledRide : has
    Cluster ||--o{ DayPlan : contains
    Cluster ||--o| ScheduledRide : incomingRide
    DayPlan ||--o{ ScheduledRide : contains
    PredefinedPlan ||--o{ PredefinedClusterTemplate : contains
    PredefinedClusterTemplate ||--o{ PredefinedDayTemplate : contains
    Destination ||..o{ ScheduledRide : "catalog ref (optional)"

    User {
      uuid id PK
      string email UK
      string name
    }
    Plan {
      uuid id PK
      uuid userId FK
      string title
      enum status "DRAFT|SCHEDULED|ACTIVE|COMPLETED|CANCELLED"
      datetime arrivalDateTime
      string arrivalLocationName
      float arrivalLocationLat
      float arrivalLocationLng
      datetime departureDateTime
      string departureLocationName
      float departureLocationLat
      float departureLocationLng
      decimal totalPriceLkr
    }
    Cluster {
      uuid id PK
      uuid planId FK
      int sequenceOrder
      string residentLocationName
      float residentLocationLat
      float residentLocationLng
      datetime checkInDateTime
      datetime checkOutDateTime
      int numDays
      decimal totalPriceLkr
      int discountPercent
    }
    DayPlan {
      uuid id PK
      uuid clusterId FK
      int dayIndex
      date date
      datetime startTime
      enum endType "RETURN_TO_RESIDENT|TRANSITION_TO_NEXT_CLUSTER"
    }
    ScheduledRide {
      uuid id PK
      uuid planId FK
      enum rideType "INTRA_DAY|ARRIVAL_META|DEPARTURE_META|TRANSIT_META"
      enum status "PLANNED|HANDED_OFF|COMPLETED|CANCELLED"
      uuid dayPlanId FK "null for meta-rides"
      int sequenceInDay "null for meta-rides"
      uuid incomingClusterId FK UK "set for meta-rides only"
      datetime pickupDateTime
      string pickupLocationName
      float pickupLat
      float pickupLng
      string destinationName
      float destinationLat
      float destinationLng
      float travelDistanceKm
      int travelDurationMinutes
      int spentTimeMinutes
      decimal priceLkr
      uuid destinationCatalogId FK "null if free-form"
    }
    Destination {
      uuid id PK
      string name
      string category
      float lat
      float lng
      int recommendedDurationMinutes
      string city
    }
    PredefinedPlan {
      uuid id PK
      string title
      int totalDays
      string baseHotelCity
      string[] tags
    }
    PredefinedClusterTemplate {
      uuid id PK
      uuid predefinedPlanId FK
      int sequenceOrder
      string residentLocationName
      string residentLocationCity
      int numDays
    }
    PredefinedDayTemplate {
      uuid id PK
      uuid clusterTemplateId FK
      int dayIndex
      json destinations "[{destinationId, spentMinutes, order}]"
    }
```

## Tables

### `User`
Holds a single seeded test user for the PoC (no auth). One user has many plans. Cascading delete: deleting the user wipes their plans (only useful in tests).

### `Destination`
Master catalog of well-known tourist destinations across Sri Lanka. Seeded with ~20 entries spanning beach / heritage / wildlife. `recommendedDurationMinutes` is a suggested "spent time" the UI can pre-fill. `ScheduledRide.destinationCatalogId` optionally references this — but the ride also stores its own name/lat/lng so a deleted catalog entry doesn't break old plans.

### `PredefinedPlan`, `PredefinedClusterTemplate`, `PredefinedDayTemplate`
Curated tour templates surfaced on the landing page. Filterable by `totalDays` and `baseHotelCity` (both indexed). `PredefinedDayTemplate.destinations` is a JSON array of `{ destinationId, spentMinutes, order }` rows — chosen as JSON because templates are read-only and deep-copied at import time, so we never query *inside* the array.

### `Plan`
The user's editable workspace. `arrivalDateTime` + `departureDateTime` bracket the whole trip; the **arrival meta-ride** is positioned at `arrivalDateTime` and the **departure meta-ride** terminates strictly before `departureDateTime`. `totalPriceLkr` is **denormalised** — recomputed and written by `pricing.service` whenever any descendant ride changes. Indexed on `(userId, status)` for the "my plans" list view.

### `Cluster`
One stay at one resident location. Ordered within a plan by `sequenceOrder` (`@@unique [planId, sequenceOrder]`). `numDays` should equal the count of child `DayPlan` rows — kept as a column for fast list views without a join. `totalPriceLkr` and `discountPercent` are denormalised: `discountPercent = 5` when the cluster has ≥3 rides, `0` otherwise.

### `DayPlan`
A single day within a cluster. `dayIndex` is 1-based within the cluster. `endType` decides what the day's last ride looks like:
- `RETURN_TO_RESIDENT` — last ride drops the user back at the cluster's resident location.
- `TRANSITION_TO_NEXT_CLUSTER` — last ride is the **transit meta-ride** going to the next cluster (only valid on the cluster's final day).

### `ScheduledRide`
The atomic unit. The schema unifies four physically distinct ride flavours via `rideType`:
- `INTRA_DAY` — owned by a `DayPlan` (`dayPlanId` + `sequenceInDay`).
- `ARRIVAL_META` — links the airport to the first cluster. `dayPlanId = null`. `incomingClusterId` points to cluster #1.
- `TRANSIT_META` — links cluster N to cluster N+1. `dayPlanId = null`. `incomingClusterId` points to cluster N+1.
- `DEPARTURE_META` — links the last cluster's resident location to the airport. `dayPlanId = null`. `incomingClusterId = null` (no destination cluster).

The 1:1 link from `Cluster.incomingRide` is enforced by `incomingClusterId @unique` on the ride side.

`travelDistanceKm` and `travelDurationMinutes` are filled from Google Distance Matrix the first time the ride is saved or its endpoints change. We cache them on the row to avoid re-calling Maps on every read. `priceLkr` is recomputed by `pricing.service` from `travelDistanceKm`.

## The Meta-Ride Pattern (in one paragraph)

A "meta-ride" is just a `ScheduledRide` row with `rideType ≠ INTRA_DAY` and `dayPlanId = null`. We deliberately store all four ride flavours in one table so the scheduler, pricer, and PickMe handoff can iterate `plan.rides` and treat every ride uniformly. The trade-off: `dayPlanId` and `sequenceInDay` are nullable, and the team must respect the rule "INTRA_DAY rides have a dayPlanId; meta-rides have an incomingClusterId (except DEPARTURE_META)". A `CHECK` constraint can be added later if mistakes leak in.

## Why these denormalised columns?

`Plan.totalPriceLkr`, `Cluster.totalPriceLkr`, and `Cluster.discountPercent` are derivable from `ScheduledRide.priceLkr`. We denormalise because the UI's most common read is "show the user their plan list with prices" — recomputing on every list read would be wasteful. `pricing.service` is the **only** writer of these columns; any mutation to a ride routes through it.

## Indexes

| Index | Why |
|-------|-----|
| `Plan(userId, status)` | "My active plans" list view |
| `PredefinedPlan(totalDays)` | Landing-page filter |
| `PredefinedPlan(baseHotelCity)` | Landing-page filter |
| `ScheduledRide(planId)` | Build the timeline for a plan |
| `ScheduledRide(dayPlanId, sequenceInDay)` | Order intra-day rides |
| `Cluster(planId, sequenceOrder)` UNIQUE | Order clusters within a plan |
| `DayPlan(clusterId, dayIndex)` UNIQUE | Order days within a cluster |
| `ScheduledRide(incomingClusterId)` UNIQUE | 1:1 meta-ride → cluster link |

## Migration & Seed Workflow

```
npx prisma migrate dev --name init   # apply schema to Supabase
npx prisma db seed                   # populate test user + catalog + templates
npx prisma studio                    # browse data in the GUI
```

The seed (`prisma/seed.ts`) creates:
- 1 test user (`test@tourplanner.local`)
- ~20 destinations across Colombo / Kandy / Galle / Ella / Sigiriya
- ~5 predefined plans (3-day, 5-day, 7-day variants) with their template clusters and days

## Future Schema Notes

- A `RidePriceConfig` table could externalise `base_fare` and `per_km_rate` if pricing rules diverge by vehicle class.
- A `PlanRevision` table could capture undo history.
- Real PickMe integration would add `pickmeRideId` columns to `ScheduledRide` to link back after handoff.
