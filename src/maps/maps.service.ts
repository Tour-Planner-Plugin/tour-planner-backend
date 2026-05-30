import {
  BadRequestException,
  Injectable,
  InternalServerErrorException,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { DistanceQueryDto } from './dto/distance-query.dto';
import { GeocodeResponseDto } from './dto/geocode-response.dto';
import { DistanceResponseDto } from './dto/distance-response.dto';
import { AutocompleteResultDto } from './dto/autocomplete-result.dto';
import { PlaceDetailsResponseDto } from './dto/place-details-response.dto';

// Nominatim (OpenStreetMap) response shapes
interface NominatimResult {
  place_id: number;
  display_name: string;
  lat: string;
  lon: string;
}

interface OsrmRoute {
  distance: number; // metres
  duration: number; // seconds
}

interface OsrmResponse {
  code: string;
  routes: OsrmRoute[];
}

const NOMINATIM_BASE = 'https://nominatim.openstreetmap.org';
const OSRM_BASE = 'https://router.project-osrm.org';
// Nominatim policy: identify your app in User-Agent
const NOMINATIM_HEADERS = { 'User-Agent': 'TourPlannerPoC/1.0 (hdankotuwa@gmail.com)' };

/**
 * Maps service backed by free open APIs so the app works without a paid
 * Google key. The browser still renders map tiles with the JS API demo key.
 *
 * Autocomplete / geocode / place-details → Nominatim (OpenStreetMap)
 * Distance / duration                    → OSRM public routing engine
 *
 * placeId convention: we encode "lat,lng" directly so placeDetails() can
 * resolve coordinates instantly without a second network call.
 */
@Injectable()
export class MapsService {
  private readonly logger = new Logger(MapsService.name);

  constructor(private readonly config: ConfigService) {}

  // ── Geocoding ──────────────────────────────────────────────────────────────

  async geocode(query: string): Promise<GeocodeResponseDto> {
    try {
      const url =
        `${NOMINATIM_BASE}/search` +
        `?q=${encodeURIComponent(query)}&format=json&limit=1&countrycodes=lk`;
      const res = await fetch(url, { headers: NOMINATIM_HEADERS });
      const data = (await res.json()) as NominatimResult[];

      if (!data.length) {
        throw new NotFoundException(`No geocoding result for "${query}"`);
      }
      return {
        lat: parseFloat(data[0].lat),
        lng: parseFloat(data[0].lon),
        formattedAddress: data[0].display_name,
      };
    } catch (err) {
      if (err instanceof NotFoundException) throw err;
      this.logger.error('geocode failed', err);
      throw new InternalServerErrorException('Geocoding service error');
    }
  }

  // ── Place Autocomplete ─────────────────────────────────────────────────────

  async autocomplete(
    query: string,
    _sessionToken?: string,
  ): Promise<AutocompleteResultDto[]> {
    try {
      const url =
        `${NOMINATIM_BASE}/search` +
        `?q=${encodeURIComponent(query)}&format=json&limit=6&countrycodes=lk&addressdetails=0`;
      const res = await fetch(url, { headers: NOMINATIM_HEADERS });
      const data = (await res.json()) as NominatimResult[];

      // Encode lat,lng as the placeId so placeDetails() needs no extra call.
      return data.map((item) => ({
        placeId: `${item.lat},${item.lon}`,
        description: item.display_name,
      }));
    } catch (err) {
      this.logger.error('autocomplete failed', err);
      throw new InternalServerErrorException('Places service error');
    }
  }

  // ── Place Details ──────────────────────────────────────────────────────────

  async placeDetails(
    placeId: string,
    _sessionToken?: string,
  ): Promise<PlaceDetailsResponseDto> {
    try {
      // placeId is "lat,lng" — decode directly; reverse-geocode for the label.
      const [latStr, lngStr] = placeId.split(',');
      const lat = parseFloat(latStr);
      const lng = parseFloat(lngStr);

      if (isNaN(lat) || isNaN(lng)) {
        throw new BadRequestException(`Invalid placeId format: "${placeId}"`);
      }

      const url =
        `${NOMINATIM_BASE}/reverse` +
        `?lat=${lat}&lon=${lng}&format=json`;
      const res = await fetch(url, { headers: NOMINATIM_HEADERS });
      const data = (await res.json()) as { display_name?: string };

      return {
        placeId,
        lat,
        lng,
        formattedAddress: data.display_name ?? placeId,
      };
    } catch (err) {
      if (err instanceof BadRequestException) throw err;
      this.logger.error('placeDetails failed', err);
      throw new InternalServerErrorException('Places service error');
    }
  }

  // ── Distance Matrix ────────────────────────────────────────────────────────

  async distance(q: DistanceQueryDto): Promise<DistanceResponseDto> {
    try {
      // OSRM expects longitude first: /route/v1/driving/lng,lat;lng,lat
      const url =
        `${OSRM_BASE}/route/v1/driving` +
        `/${q.originLng},${q.originLat};${q.destLng},${q.destLat}?overview=false`;
      const res = await fetch(url);
      const data = (await res.json()) as OsrmResponse;

      if (data.code !== 'Ok' || !data.routes.length) {
        throw new BadRequestException('Could not compute route between the given coordinates');
      }

      const route = data.routes[0];
      return {
        distanceKm: Math.round((route.distance / 1000) * 10) / 10,
        durationMinutes: Math.ceil(route.duration / 60),
      };
    } catch (err) {
      if (err instanceof BadRequestException) throw err;
      this.logger.error('distance failed', err);
      throw new InternalServerErrorException('Distance Matrix service error');
    }
  }
}
