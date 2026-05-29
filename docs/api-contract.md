# API Contract

REST + JSON. Base URL in dev: `http://localhost:3000`. Auto-generated OpenAPI / Swagger UI lives at `/docs/api` once the server runs — this doc is the hand-written sketch the team agrees to *before* coding.

All requests/responses use camelCase. All datetimes are ISO-8601 UTC (`2025-12-01T08:30:00.000Z`). All money is `string` decimal (`"4750.00"`) to dodge JS float issues.

> **No auth in PoC.** Every endpoint operates against the seeded test user. When auth lands, all `/plans/*` and `/users/me` endpoints become `Authorization: Bearer <jwt>` and the `userId` is derived from the token.

---

## Module 1 — Users

| Method | Path | Purpose |
|--------|------|---------|
| `GET` | `/users/me` | Returns the seeded test user |

```http
GET /users/me
200 OK
{ "id": "uuid", "email": "test@tourplanner.local", "name": "Test User" }
```

---

## Module 2 — Catalog

### Destinations

| Method | Path | Purpose |
|--------|------|---------|
| `GET` | `/destinations` | List destinations (optional `?city=Kandy&category=heritage`) |
| `GET` | `/destinations/:id` | One destination |

### Predefined Plans

| Method | Path | Purpose |
|--------|------|---------|
| `GET` | `/predefined-plans` | List templates with filters |
| `GET` | `/predefined-plans/:id` | Full template tree (clusters + day templates) |
| `POST` | `/predefined-plans/:id/import` | Deep-copy template into a new editable Plan |

```http
GET /predefined-plans?totalDays=5&baseHotelCity=Kandy
200 OK
[
  { "id": "...", "title": "Kandy Cultural 5-Day", "totalDays": 5, "baseHotelCity": "Kandy",
    "imageUrl": "...", "tags": ["heritage","food"] }
]
```

```http
POST /predefined-plans/{id}/import
{
  "arrivalDateTime": "2025-12-01T08:30:00.000Z",
  "arrivalLocationName": "Bandaranaike Intl Airport",
  "arrivalLocationLat": 7.180756, "arrivalLocationLng": 79.884117,
  "departureDateTime": "2025-12-06T14:00:00.000Z",
  "departureLocationName": "Bandaranaike Intl Airport",
  "departureLocationLat": 7.180756, "departureLocationLng": 79.884117,
  "title": "My Kandy Trip"
}
201 Created
{ "planId": "uuid", "warnings": [] }
```

---

## Module 3 — Plans / Clusters / DayPlans

### Plans

| Method | Path | Purpose |
|--------|------|---------|
| `GET` | `/plans` | List the user's plans |
| `POST` | `/plans` | Create a blank plan (arrival/departure only, no clusters yet) |
| `GET` | `/plans/:id` | Full plan tree (clusters, days, rides, meta-rides) |
| `PATCH` | `/plans/:id` | Update title / arrival / departure (triggers scheduler) |
| `DELETE` | `/plans/:id` | Cascade delete |
| `POST` | `/plans/:id/schedule` | Finalise → handoff to PickMe stub |

### Clusters

| Method | Path | Purpose |
|--------|------|---------|
| `POST` | `/plans/:planId/clusters` | Add a cluster |
| `PATCH` | `/clusters/:id` | Update resident location / check-in / check-out / numDays |
| `DELETE` | `/clusters/:id` | Remove cluster + cascade child days/rides |
| `POST` | `/plans/:planId/clusters/reorder` | Body `{ "order": ["clusterId1", "clusterId2", ...] }` |

### Day Plans

| Method | Path | Purpose |
|--------|------|---------|
| `POST` | `/clusters/:clusterId/days` | Add a day plan |
| `PATCH` | `/days/:id` | Update startTime / endType |
| `DELETE` | `/days/:id` | Remove a day |

Every mutation that affects schedule (cluster check-in/out, day startTime, anything in §4) returns the **full plan tree** with recomputed pickup times and prices, plus a `warnings` array.

---

## Module 4 — Scheduled Rides + Scheduler + Pricing + Handoff

### Rides

| Method | Path | Purpose |
|--------|------|---------|
| `POST` | `/days/:dayId/rides` | Add an intra-day ride |
| `PATCH` | `/rides/:id` | Update pickup/destination/spentTime (cascades) |
| `DELETE` | `/rides/:id` | Remove a ride (cascades) |
| `POST` | `/plans/:planId/rides/reorder-day` | Body `{ "dayId": "...", "order": ["rideId1","rideId2"] }` |

Meta-rides (`ARRIVAL_META`, `TRANSIT_META`, `DEPARTURE_META`) are managed implicitly:
- Arrival/departure meta-rides are created/updated when the parent `Plan` arrival/departure fields change.
- Transit meta-rides are created/updated when clusters are added/reordered.

```http
PATCH /rides/{id}
{ "spentTimeMinutes": 90 }
200 OK
{
  "ride": { "id": "...", "spentTimeMinutes": 90, "pickupDateTime": "...", "priceLkr": "1250.00" },
  "warnings": [
    { "code": "CLUSTER_CHECKOUT_VIOLATED", "message": "Day 3 ends 25 min after Kandy checkout time" }
  ],
  "plan": { "id": "...", "totalPriceLkr": "62300.00", "clusters": [...] }
}
```

### Pricing

Implicit — there is no `/prices/*` endpoint. Prices are part of every plan/cluster/ride response. The `PricingService` writes them whenever a ride changes.

### Handoff

```http
POST /plans/{id}/schedule
200 OK
{
  "planId": "...",
  "status": "SCHEDULED",
  "handoffRefs": [{ "rideId": "...", "pickmeRef": "PKM-12345" }, ...]
}
```

Hits `PICKME_RIDES_HANDOFF_URL` (mocked to a local stub for the PoC: `POST /mock/pickme-handoff`).

---

## Module 5 — Maps + Health

### Maps Proxy

| Method | Path | Purpose |
|--------|------|---------|
| `GET` | `/maps/geocode?q=...` | Address → lat/lng |
| `GET` | `/maps/autocomplete?q=...&sessionToken=...` | Places autocomplete suggestions |
| `POST` | `/maps/distance` | Body `{ originLat, originLng, destLat, destLng }` → `{ distanceKm, durationMinutes }` |

```http
GET /maps/geocode?q=Temple+of+the+Tooth+Kandy
200 OK
{ "lat": 7.293694, "lng": 80.641339, "formattedAddress": "Sri Dalada Veediya, Kandy" }
```

```http
POST /maps/distance
{ "originLat": 7.293, "originLng": 80.641, "destLat": 6.927, "destLng": 79.861 }
200 OK
{ "distanceKm": 116.4, "durationMinutes": 165 }
```

### Health

| Method | Path | Purpose |
|--------|------|---------|
| `GET` | `/health` | `{ "status": "ok", "db": "ok", "maps": "ok" }` |

---

## Error Shape

All errors:

```json
{
  "statusCode": 400,
  "error": "Bad Request",
  "message": "spentTimeMinutes must be between 0 and 720",
  "timestamp": "2025-12-01T08:30:00.000Z",
  "path": "/rides/abc-123"
}
```

## Warnings vs Errors

The scheduler distinguishes **soft warnings** (the operation succeeded but a deadline is at risk) from **hard errors** (the request is rejected outright). Warnings ride along in the 200 response; errors come back as 4xx. Example warning codes:

| Code | Meaning |
|------|---------|
| `CLUSTER_CHECKOUT_VIOLATED` | Day ends after cluster checkout |
| `FLIGHT_DEPARTURE_AT_RISK` | Departure meta-ride arrives within 30 min of flight |
| `ARRIVAL_PICKUP_BEFORE_LANDING` | Arrival meta-ride pickup is before the arrival datetime |
| `DAY_OVERFLOW` | Day's rides + spent + travel exceed sane end-of-day cap (22:00 local) |

Hard errors (rejection):

| Code | Meaning |
|------|---------|
| `INVALID_DAY_END_TYPE` | `TRANSITION_TO_NEXT_CLUSTER` on a non-last day |
| `META_RIDE_DIRECT_EDIT` | Frontend tried to PATCH a meta-ride directly |
| `CLUSTER_ORDER_GAP` | Reorder payload missing a cluster id |
