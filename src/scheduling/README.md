# scheduling/

The brain of the app. Owns `ScheduledRide` writes, the **cascade scheduler**, the **pricer**, and the **PickMe handoff stub**. The most fragile and most tested code in the repo.

## Owner

Module 4 (Scheduling + Pricing + Handoff). See [docs/module-ownership.md](../../docs/module-ownership.md).

## Files

| File | Role |
|------|------|
| [scheduling.module.ts](scheduling.module.ts) | Registers everything below + the mock PickMe handoff controller |
| [rides.controller.ts](rides.controller.ts) | CRUD for intra-day rides; reject direct edits of meta-rides |
| [rides.service.ts](rides.service.ts) | Persists ride mutations, then calls `scheduler.recompute(planId)` |
| [scheduler.service.ts](scheduler.service.ts) | **Single writer** of `pickupDateTime`; cascades + validates deadlines; emits warnings |
| [pricing.service.ts](pricing.service.ts) | **Single writer** of `priceLkr`, `cluster.totalPriceLkr`, `plan.totalPriceLkr` |
| [handoff.service.ts](handoff.service.ts) | Hits `PICKME_RIDES_HANDOFF_URL` to finalise; mock controller lives here |
| [dto/create-ride.dto.ts](dto/create-ride.dto.ts) | Body for `POST /days/:id/rides` |
| [dto/update-ride.dto.ts](dto/update-ride.dto.ts) | Partial of create |
| [dto/reorder-rides.dto.ts](dto/reorder-rides.dto.ts) | `{ dayId, order: rideId[] }` |

## Endpoints

| Method | Path | Purpose |
|--------|------|---------|
| `POST` | `/days/:dayId/rides` | Add intra-day ride |
| `PATCH` | `/rides/:id` | Update pickup / destination / spent time |
| `DELETE` | `/rides/:id` | Remove ride |
| `POST` | `/plans/:planId/rides/reorder-day` | Reorder rides within a day |
| `POST` | `/mock/pickme-handoff` | **Stub** receiver for the handoff (dev only) |

See [docs/api-contract.md#module-4--scheduled-rides--scheduler--pricing--handoff](../../docs/api-contract.md#module-4--scheduled-rides--scheduler--pricing--handoff).

## Core formulas

**Pickup cascade** (the Sri Lankan traffic buffer):

```
next_pickup = prev_arrival + spent_time + (travel_time × 1.15)
```

The 15% lives as a constant on `SchedulerService.TRAFFIC_BUFFER_MULTIPLIER` so tests can override it.

**Pricing**:

```
ride.priceLkr         = BASE_FARE + PER_KM_RATE × distance_km
cluster.totalPriceLkr = sum(ride.priceLkr) × (1 − discountPercent/100)
cluster.discountPercent = 5  if rides ≥ 3 else 0
plan.totalPriceLkr    = sum(cluster.totalPriceLkr) + sum(meta_ride.priceLkr)
```

Constants on `PricingService`: `BASE_FARE_LKR`, `PER_KM_RATE_LKR`, `CLUSTER_DISCOUNT_PERCENT`, `CLUSTER_DISCOUNT_MIN_RIDES`.

## Two non-negotiables

1. **Only `SchedulerService` writes `pickupDateTime`.** Nothing else — not even `RidesService.update()` — touches that column directly. Controllers persist user-supplied fields, then delegate the cascade.
2. **Only `PricingService` writes price columns.** `priceLkr`, `cluster.totalPriceLkr`, `plan.totalPriceLkr` are denormalised; reads are everywhere, writes are here.

Breaking either invariant produces silent drift between what the UI shows and what the DB says.

## Warnings (soft) vs errors (hard)

The scheduler returns warnings in the 200 response when a deadline is at risk but the operation is otherwise valid. See [docs/api-contract.md#warnings-vs-errors](../../docs/api-contract.md#warnings-vs-errors) for codes. Hard errors (e.g., `META_RIDE_DIRECT_EDIT`, `INVALID_DAY_END_TYPE`) are 4xx rejections.

## The handoff stub

[handoff.service.ts](handoff.service.ts) contains both the outbound `HandoffService` (POSTs to `PICKME_RIDES_HANDOFF_URL`) and the inbound `PickMeHandoffStubController` (receives at `POST /mock/pickme-handoff` in dev). Keeping them in one file matches the plan's "handoff.service.ts ← mocked POST" layout and keeps the mock + caller side-by-side for the team to read.

## Testing focus

Densest unit coverage in the repo:

- Empty plan, single-cluster plan, multi-cluster plan.
- Spent-time bump cascades correctly through every downstream ride.
- Hard deadlines: cluster checkout, flight departure.
- Day boundaries: `RETURN_TO_RESIDENT` vs `TRANSITION_TO_NEXT_CLUSTER`.
- Pricing rollups match `sum(child)` to the LKR cent.

## Hand-offs

- **Module 1** — consumes `PrismaService`.
- **Module 3** — invokes `SchedulerService.recompute` after every plan/cluster/day mutation.
- **Module 5** — calls `MapsService.distance()` whenever a ride's endpoints change.
