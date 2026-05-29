# maps/

Backend proxy for Google Maps. The API key lives **only** here — other modules call typed helpers and never see the SDK.

## Owner

Module 5 (Maps + DevOps + Docs). See [docs/module-ownership.md](../../docs/module-ownership.md).

## Files

| File | Role |
|------|------|
| [maps.module.ts](maps.module.ts) | Module registration |
| [maps.controller.ts](maps.controller.ts) | HTTP layer — `/maps/geocode`, `/maps/autocomplete`, `/maps/distance` |
| [maps.service.ts](maps.service.ts) | Wraps `@googlemaps/google-maps-services-js`; reads `GOOGLE_MAPS_API_KEY` from `ConfigService` |
| [dto/distance-query.dto.ts](dto/distance-query.dto.ts) | Body for `POST /maps/distance` |
| [dto/distance-response.dto.ts](dto/distance-response.dto.ts) | `{ distanceKm, durationMinutes }` |
| [dto/geocode-response.dto.ts](dto/geocode-response.dto.ts) | `{ lat, lng, formattedAddress }` |
| [dto/autocomplete-result.dto.ts](dto/autocomplete-result.dto.ts) | `{ placeId, description }` |

## Endpoints

| Method | Path | Purpose |
|--------|------|---------|
| `GET` | `/maps/geocode?q=...` | Address → lat/lng + formatted address |
| `GET` | `/maps/autocomplete?q=...&sessionToken=...` | Places autocomplete suggestions |
| `POST` | `/maps/distance` | Origin + destination coords → km + minutes |

See [docs/api-contract.md#module-5--maps--health](../../docs/api-contract.md#module-5--maps--health).

## Why backend-proxied?

- Keeps the Google Maps **billing key off the frontend**.
- Lets us cache Distance Matrix results on `ScheduledRide.travelDistanceKm` / `travelDurationMinutes` so we don't re-call Maps on every read.
- Lets `SchedulerService` use the raw `durationMinutes` directly when computing the pickup chain.

Map *rendering* (drawing pins, route polylines) is still **frontend-only** with a separately restricted JS API key.

## Required Google Cloud APIs

Enable these on the project that owns the key:

- **Distance Matrix API** — drives travel time + price.
- **Geocoding API** — address → lat/lng.
- **Places API** — autocomplete + place details.

## Hand-offs

- **Module 4 (Scheduling)** is the heaviest caller — every ride mutation hits `MapsService.distance()`. Coordinate on error shape and rate-limit behaviour.
- API key never leaves this module. Other code receives plain DTOs.
