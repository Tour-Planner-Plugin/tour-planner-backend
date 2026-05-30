import {
  BadRequestException,
  Injectable,
  InternalServerErrorException,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../common/prisma/prisma.service';
import { DistanceQueryDto } from './dto/distance-query.dto';
import { GeocodeResponseDto } from './dto/geocode-response.dto';
import { DistanceResponseDto } from './dto/distance-response.dto';
import { AutocompleteResultDto } from './dto/autocomplete-result.dto';
import { PlaceDetailsResponseDto } from './dto/place-details-response.dto';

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
const NOMINATIM_HEADERS = { 'User-Agent': 'TourPlannerPoC/1.0 (hdankotuwa@gmail.com)' };

// Round coordinates to 4 decimal places (~11 m precision) for cache keys.
const r4 = (n: number) => Math.round(n * 10000) / 10000;

@Injectable()
export class MapsService {
  private readonly logger = new Logger(MapsService.name);

  constructor(private readonly prisma: PrismaService) {}

  // ── Geocoding ──────────────────────────────────────────────────────────────

  async geocode(query: string): Promise<GeocodeResponseDto> {
    const normalizedQuery = query.trim().toLowerCase();

    const cached = await this.prisma.geocodeCache.findUnique({
      where: { query: normalizedQuery },
    });
    if (cached) {
      return { lat: cached.lat, lng: cached.lng, formattedAddress: cached.formattedAddress };
    }

    try {
      const url =
        `${NOMINATIM_BASE}/search` +
        `?q=${encodeURIComponent(query)}&format=json&limit=1&countrycodes=lk`;
      const res = await fetch(url, { headers: NOMINATIM_HEADERS });
      const data = (await res.json()) as NominatimResult[];

      if (!data.length) {
        throw new NotFoundException(`No geocoding result for "${query}"`);
      }

      const result: GeocodeResponseDto = {
        lat: parseFloat(data[0].lat),
        lng: parseFloat(data[0].lon),
        formattedAddress: data[0].display_name,
      };

      await this.prisma.geocodeCache.create({
        data: { query: normalizedQuery, ...result },
      });

      return result;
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
      const [latStr, lngStr] = placeId.split(',');
      const lat = parseFloat(latStr);
      const lng = parseFloat(lngStr);

      if (isNaN(lat) || isNaN(lng)) {
        throw new BadRequestException(`Invalid placeId format: "${placeId}"`);
      }

      const url = `${NOMINATIM_BASE}/reverse?lat=${lat}&lon=${lng}&format=json`;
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
    const oLat = r4(q.originLat);
    const oLng = r4(q.originLng);
    const dLat = r4(q.destLat);
    const dLng = r4(q.destLng);

    const cached = await this.prisma.routeCache.findUnique({
      where: { originLat_originLng_destLat_destLng: { originLat: oLat, originLng: oLng, destLat: dLat, destLng: dLng } },
    });
    if (cached) {
      return { distanceKm: cached.distanceKm, durationMinutes: cached.durationMinutes };
    }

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
      const result: DistanceResponseDto = {
        distanceKm: Math.round((route.distance / 1000) * 10) / 10,
        durationMinutes: Math.ceil(route.duration / 60),
      };

      await this.prisma.routeCache.create({
        data: { originLat: oLat, originLng: oLng, destLat: dLat, destLng: dLng, ...result },
      });

      return result;
    } catch (err) {
      if (err instanceof BadRequestException) throw err;
      this.logger.error('distance failed', err);
      throw new InternalServerErrorException('Distance Matrix service error');
    }
  }
}
