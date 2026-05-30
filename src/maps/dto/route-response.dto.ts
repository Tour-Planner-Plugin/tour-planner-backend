export class RouteResponseDto {
  /** Road-following polyline in `{lat, lng}` order — drive directly into Google Maps. */
  polyline!: Array<{ lat: number; lng: number }>;
  /** Total road distance for the whole route, rounded to 0.1 km. */
  distanceKm!: number;
  /** Total drive time (no traffic buffer), ceiling-minutes. */
  durationMinutes!: number;
}
