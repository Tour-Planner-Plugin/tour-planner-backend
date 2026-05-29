# Project Idea — PickMe Tour Planner Plugin

> This is the canonical, refined description of the project. It supersedes any earlier drafts. The original scratch draft lives outside the repo for reference.

## 1. Overview & Aim

- **Project Title:** PickMe Tour Planner Plugin
- **Aim:** Develop an integrated trip-planning feature within the PickMe app that lets tourists and domestic travellers schedule, customise, and manage multi-day, multi-destination itineraries — translating a whole trip into a chain of PickMe scheduled rides.
- **Target Users:** Inbound tourists, corporate travellers, domestic vacationers.
- **Stack:** NestJS backend, Prisma ORM, Supabase Postgres, Google Maps API (backend-proxied). Frontend is a React mockup of the PickMe home replacing the **More** icon with **Tour Planner**, then deeper plugin pages — frontend is out of scope for this repo's first milestone.

## 2. Scope & Implementation Level

Delivered at **Proof of Concept** level. The PoC demonstrates that the scheduling logic, pricing rollup, and Maps integration are technically viable.

- **Mocked PickMe shell.** The home page is a static mockup; the **More** tile is replaced with **Tour Planner** to give the plugin a realistic entry point.
- **Real plugin pages.** Once inside, every page is functional and hits this backend.
- **Hand-off to existing PickMe.** Scheduled rides created by the plugin are submitted via a mocked handoff endpoint to PickMe's existing scheduled-rides feature. Driver assignment is **not** part of this PoC — it stays with the existing PickMe feature.

## 3. Core Architecture & Features

The data model is a three-level hierarchy: **Plan → Cluster → Day → Scheduled Ride**.

### A. Pre-Configured Plans (Templates)

- Landing page shows curated tour plans with images, base hotel city, total days, destinations.
- **Filter** by duration (days) and base hotel city.
- **Import** clones the entire template (clusters, day plans, suggested destinations) into a fresh editable `Plan` owned by the user. Templates themselves stay immutable.

### B. The Cluster Model (Custom Planning)

A **Plan** is a parent container of ordered **Clusters**. Each cluster represents one stay at one resident location (e.g., a hotel in Kandy).

- **Initialisation.** User enters arrival info, departure info, then for each cluster: resident location, check-in/check-out times, number of days.
- **Daily scheduling.** Each day inside a cluster is a sequence of **Scheduled Rides**:
  1. **Pickup** — time + location.
  2. **Transit** — system-calculated travel time from Google Distance Matrix.
  3. **Activity** — user-configured "spent time" at the destination.
  4. **Next step** — `next_pickup = previous_arrival + spent_time + (travel_time × 1.15)` (the **15% Sri Lankan traffic buffer**).
  5. **End of day** — returns the user to their resident place, OR (on checkout day) transitions them to the next cluster's resident location.

### C. Meta-Rides (Inter-Cluster Linking)

- **Arrival meta-ride** — airport → first resident place, sized to the arrival time.
- **Transit meta-ride** — checkout of cluster N → check-in of cluster N+1.
- **Departure meta-ride** — last resident place → airport, sized to respect the flight deadline.

### D. Dynamic Editing & Constraints

- Users can edit pickup times, change spent durations, add/delete destinations, add/delete day plans.
- The scheduler **cascades** every change down the chain: pushing a spent time later automatically shifts every subsequent pickup.
- **Hard deadlines** (cluster check-in/check-out, departure flight) raise warnings if a downstream change would violate them.

### E. Pricing

- `ride.price = base_fare + per_km_rate × distance_km` — distance comes from Google Distance Matrix.
- `cluster.total = sum(ride.price for rides in cluster)` — with a flat **5% cluster discount** when the cluster has ≥3 rides (incentive to book the whole cluster, per the business justification).
- `plan.total = sum(cluster.total) + sum(meta_ride.price)`.
- All prices in **LKR**, displayed at ride, cluster, and plan level.

### F. Maps Integration (Backend-Proxied)

The Google Maps API key is held server-side. The backend exposes:

- **Distance Matrix / Directions** — fuels travel-time and price calculation.
- **Geocoding** — address → lat/lng for user-entered places.
- **Places autocomplete** — proxied search suggestions for destinations & resident locations.

Map *rendering* (the actual map UI, pins, route polylines) is **frontend-only** — the backend only stores coordinates and serves data.

## 4. Lifecycle States

```
Plan:  DRAFT → SCHEDULED → ACTIVE → COMPLETED
                       └→ CANCELLED
Ride:  PLANNED → HANDED_OFF → COMPLETED
                          └→ CANCELLED
```

`SCHEDULED` means the user has finalised the plan and the handoff to PickMe has fired. `ACTIVE` mirrors PickMe's state once the trip begins.

## 5. Currency & Timezone

- All prices in **LKR** (Sri Lankan Rupee).
- All datetimes stored as **UTC** in Postgres; rendered in **Asia/Colombo**. Arrival/departure datetimes are inherently timezone-sensitive (flights), so the backend always round-trips them through UTC.

## 6. Validation Rules (enforced by the scheduler)

- Total time of a day's rides + spent times must fit inside that day's window (`day.startTime` to `cluster.checkOutDateTime` on the checkout day, otherwise to a sane end-of-day cap).
- A day plan must end at the resident place (`endType = RETURN_TO_RESIDENT`) **unless** it's the cluster's last day, in which case it ends with a transit meta-ride (`endType = TRANSITION_TO_NEXT_CLUSTER`).
- Departure meta-ride must complete strictly before the flight departure time.
- Arrival meta-ride must start at or after the arrival time.

## 7. Business Justification

- **Strategic alignment** with PickMe's digital-transformation push and Sri Lanka's tourism growth.
- **Guaranteed future revenue** — locks in dozens of rides per booking instead of single-ride on-demand requests.
- **Customer problem solved** — tourists no longer need to negotiate with private drivers or accept rigid tour packages; the plugin gives a flexible, transparently priced itinerary.

## 8. Out of Scope (PoC)

- Authentication / user accounts (single seeded test user).
- Real payments (prices are displayed but not charged).
- Driver matching / assignment (handed off to PickMe's existing feature).
- Multi-language support.
- Live PickMe API integration (the handoff endpoint is a mocked stub).

## 9. Demo-Time Limitations to Acknowledge

When evaluating, mention these honestly:

- **Traffic buffer** is a flat 15% — in production it would adapt to time of day and route.
- **Pricing** is distance-only — production would factor surge, vehicle class, and tolls.
- **Handoff** is a stub — production would call the real PickMe scheduled-rides API.
- **Map rendering** is on the frontend only — performance of route drawing scales with the frontend's choice of library, not the backend.
