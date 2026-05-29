# plans/

Editable workspace: the user's **Plan → Cluster → DayPlan** hierarchy. CRUD only — pickup times and prices are computed by [scheduling/](../scheduling/), which this module calls into after every mutation.

## Owner

Module 3 (Plans + Clusters + DayPlans). See [docs/module-ownership.md](../../docs/module-ownership.md).

## Files

| File | Role |
|------|------|
| [plans.module.ts](plans.module.ts) | Module registration; imports `SchedulingModule` (forward ref) |
| [plans.controller.ts](plans.controller.ts) | `/plans*` HTTP layer |
| [plans.service.ts](plans.service.ts) | Plan CRUD + `schedule` (finalise → handoff) |
| [clusters.controller.ts](clusters.controller.ts) | `/plans/:planId/clusters*`, `/clusters/:id*` |
| [clusters.service.ts](clusters.service.ts) | Cluster CRUD + reorder |
| [day-plans.controller.ts](day-plans.controller.ts) | `/clusters/:clusterId/days*`, `/days/:id*` |
| [day-plans.service.ts](day-plans.service.ts) | DayPlan CRUD |
| [dto/create-plan.dto.ts](dto/create-plan.dto.ts) | Body for `POST /plans` (arrival/departure) |
| [dto/update-plan.dto.ts](dto/update-plan.dto.ts) | Partial of create |
| [dto/create-cluster.dto.ts](dto/create-cluster.dto.ts) | Body for `POST /plans/:id/clusters` |
| [dto/update-cluster.dto.ts](dto/update-cluster.dto.ts) | Partial of create |
| [dto/reorder-clusters.dto.ts](dto/reorder-clusters.dto.ts) | `{ order: clusterId[] }` |
| [dto/create-day-plan.dto.ts](dto/create-day-plan.dto.ts) | Body for `POST /clusters/:id/days` |
| [dto/update-day-plan.dto.ts](dto/update-day-plan.dto.ts) | Partial of create |

## Endpoints

See [docs/api-contract.md#module-3--plans--clusters--dayplans](../../docs/api-contract.md#module-3--plans--clusters--dayplans).

## Tables touched

`Plan`, `Cluster`, `DayPlan`. See [docs/database.md](../../docs/database.md). Meta-rides on `ScheduledRide` are managed by the scheduler — this module never writes them directly.

## Invariants this module owns

- `Cluster.sequenceOrder` is contiguous (1, 2, 3, …) within a plan.
- `DayPlan.dayIndex` is 1-based, contiguous within a cluster.
- `Cluster.numDays` equals the count of child `DayPlan` rows.
- `DayPlan.endType = TRANSITION_TO_NEXT_CLUSTER` is only valid on a cluster's **last** day — others must be `RETURN_TO_RESIDENT`.

## Golden rule: trigger the scheduler

**Every mutation** that changes timing or topology calls `SchedulerService.recompute(planId)` after the DB write:

- create/update/delete plan (arrival/departure)
- create/update/delete cluster (check-in, check-out, numDays, reorder)
- create/update/delete day plan (startTime, endType)

Failing to trigger the scheduler leaves the plan with stale `pickupDateTime`s and prices. The team's E2E tests check for this.

## Hand-offs

- **Module 4 (Scheduling)** — invoked after every write. Coordinate on the `recompute` signature.
- **Module 2 (Catalog)** — `predefined-plans.service.importToUser()` calls into this module to materialise the new `Plan`.
