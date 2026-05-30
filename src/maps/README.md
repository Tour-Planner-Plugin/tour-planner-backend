# maps/

Backend proxy for location services. All geo operations go through this module — other modules call typed helpers and never touch raw HTTP.

## Owner

Module 5 (Maps + DevOps + Docs). See [docs/module-ownership.md](../../docs/module-ownership.md).

## Files

| File | Role |
|------|------|
| [maps.module.ts](maps.module.ts) | Module registration |
| [maps.controller.ts](maps.controller.ts) | HTTP layer — `/maps/geocode`, `/maps/autocomplete`, `/maps/place-details`, `/maps/distance` |
| [maps.service.ts](maps.service.ts) | Calls Nominatim + OSRM; no paid API key required |
| [dto/distance-query.dto.ts](dto/distance-query.dto.ts) | Body for `POST /maps/distance` |
| [dto/distance-response.dto.ts](dto/distance-response.dto.ts) | `{ distanceKm, durationMinutes }` |
| [dto/geocode-response.dto.ts](dto/geocode-response.dto.ts) | `{ lat, lng, formattedAddress }` |
| [dto/autocomplete-result.dto.ts](dto/autocomplete-result.dto.ts) | `{ placeId, description }` |
| [dto/place-details-response.dto.ts](dto/place-details-response.dto.ts) | `{ placeId, lat, lng, formattedAddress }` |

## Endpoints

| Method | Path | Purpose |
|--------|------|---------|
| `GET` | `/maps/geocode?q=...` | Address text → lat/lng + formatted address |
| `GET` | `/maps/autocomplete?q=...` | Search suggestions while the user types |
| `GET` | `/maps/place-details?placeId=...` | Resolve a place ID back to coordinates + label |
| `POST` | `/maps/distance` | Origin + destination coords → km + minutes |

See [docs/api-contract.md#module-5--maps--health](../../docs/api-contract.md#module-5--maps--health).

---

## External APIs used

### 1. Nominatim (OpenStreetMap Geocoding API)

**Base URL:** `https://nominatim.openstreetmap.org`

**What it is:**
Nominatim is the official geocoding engine for [OpenStreetMap (OSM)](https://www.openstreetmap.org/) — the free, community-maintained world map. It converts human-readable addresses into coordinates (geocoding) and vice versa (reverse geocoding). It also supports fuzzy place-name search, which we use for autocomplete.

**What we use it for:**

| Operation | Nominatim endpoint | Our endpoint |
|-----------|-------------------|--------------|
| Address → lat/lng | `GET /search?q=...&format=json` | `GET /maps/geocode` |
| Search suggestions | `GET /search?q=...&limit=6` | `GET /maps/autocomplete` |
| Coords → address label | `GET /reverse?lat=...&lon=...` | `GET /maps/place-details` |

**How the placeId works:**
Google Maps uses opaque place IDs (e.g. `ChIJ...`). Nominatim has no equivalent that survives across sessions. Instead, we encode coordinates directly as the place ID string: `"lat,lng"` (e.g. `"6.9271,79.8612"`). This means `place-details` can resolve a location instantly without a second network round-trip.

**Does it need an API key?**
No. Nominatim is a public, free service. However, it enforces a **usage policy**:
- Maximum **1 request per second** per IP.
- You **must** send a `User-Agent` header that identifies your application and includes contact info. We set this to `TourPlannerPoC/1.0 (hdankotuwa@gmail.com)` in `maps.service.ts`.
- Results are filtered to Sri Lanka via `countrycodes=lk` so we don't blow the rate limit on irrelevant global results.

Violating the policy results in your IP being blocked from the public server. For production traffic above the free-tier limits, self-hosting Nominatim on your own OSM mirror is the standard path.

**Why not Google Places?**
- Google Places API requires a billing-enabled GCP project and charges per request once the $200/month free credit is exhausted.
- For a PoC that may run hundreds of test queries, Nominatim removes all cost risk.
- OSM data quality in Sri Lanka is good enough for the destinations we catalog.

---

### 2. OSRM (Open Source Routing Machine)

**Base URL:** `https://router.project-osrm.org`

**What it is:**
OSRM is a high-performance open-source routing engine built on top of OpenStreetMap road data. The `router.project-osrm.org` endpoint is a free public demo server maintained by the OSRM project. It computes real driving routes along actual roads and returns the total distance and travel time.

**What we use it for:**

| Operation | OSRM endpoint | Our endpoint |
|-----------|--------------|--------------|
| Driving distance + duration between two points | `GET /route/v1/driving/{lng1},{lat1};{lng2},{lat2}` | `POST /maps/distance` |

> Note: OSRM uses **longitude-first** coordinate order (`lng,lat`) — the opposite of the Google Maps convention. This is handled inside `MapsService.distance()`.

**What it returns:**
- `distance` in **metres** → we convert to km (rounded to 1 decimal place).
- `duration` in **seconds** → we convert to minutes (rounded up).

These values are stored on `ScheduledRide.travelDistanceKm` / `travelDurationMinutes` so we don't re-call OSRM on every read.

**Does it need an API key?**
No. The public demo server is completely free with no authentication. Rate limits are unspecified but enforced — burst usage is fine for a PoC.

For production, OSRM can be self-hosted on a small VM with a pre-processed Sri Lanka OSM extract (the `.osm.pbf` file for Sri Lanka is only ~80 MB). The API is identical, so switching from the public server to a self-hosted instance is a one-line base-URL change.

**Why not Google Distance Matrix?**
- Google Distance Matrix API charges per element (origin-destination pair) after the free tier.
- OSRM routing quality on Sri Lankan roads is on par with Google for the highway-level distances we compute between tourist destinations.
- Keeping costs at zero during development lets the whole team iterate freely without worrying about bill spikes.

---

## No API keys required

Neither Nominatim nor OSRM require an API key for the PoC. There is **no secret to configure** for this module. The only obligation is the `User-Agent` header on Nominatim requests, which is hardcoded in `maps.service.ts`.

The `.env.example` still lists `GOOGLE_MAPS_API_KEY` because the frontend may use the Google Maps JavaScript API for **tile rendering only** (drawing the map background, pins, polylines) — that is a separately restricted browser key and never touches this backend module.

---

## Why backend-proxied?

- Keeps any future paid key off the frontend (protects against quota theft).
- Lets us cache OSRM results in the database (`ScheduledRide`) so we don't re-call the routing engine on every read.
- Lets `SchedulerService` use raw `durationMinutes` directly when computing the pickup chain.

Map *rendering* (drawing tiles, pins, route polylines) is still **frontend-only** and is handled by the Google Maps JavaScript API with a separately restricted browser key.

---

## Rate limit cheat sheet

| API | Limit | Consequence of breach |
|-----|-------|-----------------------|
| Nominatim (public) | 1 req/s per IP | IP block |
| OSRM (public demo) | Unspecified; burst OK | Temporary throttle |

For load testing or high-volume seeds, point both bases at self-hosted instances.

## Hand-offs

- **Module 4 (Scheduling)** is the heaviest caller — every ride mutation hits `MapsService.distance()`. Coordinate on error shape and rate-limit behaviour.
- No API key leaves this module. Other modules receive plain DTOs.
