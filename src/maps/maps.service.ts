import {
  BadRequestException,
  Injectable,
  InternalServerErrorException,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../common/prisma/prisma.service';
import { DistanceQueryDto }        from './dto/distance-query.dto';
import { GeocodeResponseDto }      from './dto/geocode-response.dto';
import { DistanceResponseDto }     from './dto/distance-response.dto';
import { AutocompleteResultDto }   from './dto/autocomplete-result.dto';
import { PlaceDetailsResponseDto } from './dto/place-details-response.dto';

interface NominatimResult {
  display_name: string;
  lat: string;
  lon: string;
}

interface OsrmResponse {
  code: string;
  routes: Array<{ distance: number; duration: number }>;
}

const NOMINATIM  = 'https://nominatim.openstreetmap.org';
const OSRM       = 'https://router.project-osrm.org';
const UA_HEADERS = { 'User-Agent': 'TourPlannerPoC/1.0 (hdankotuwa@gmail.com)' };

// Round to 4 decimal places (~11 m) for route cache key stability.
const r4 = (n: number) => Math.round(n * 10000) / 10000;

@Injectable()
export class MapsService {
  private readonly logger = new Logger(MapsService.name);

  constructor(private readonly prisma: PrismaService) {}

  // ── Public methods ────────────────────────────────────────────────────────

  async geocode(query: string): Promise<GeocodeResponseDto> {
    const key = query.trim().toLowerCase();

    const cached = await this.prisma.geocodeCache.findUnique({ where: { query: key } });
    if (cached) return { lat: cached.lat, lng: cached.lng, formattedAddress: cached.formattedAddress };

    try {
      const hits = await this.nominatimSearch(query, 1);
      if (!hits.length) throw new NotFoundException(`No results for "${query}"`);

      const result: GeocodeResponseDto = {
        lat: parseFloat(hits[0].lat),
        lng: parseFloat(hits[0].lon),
        formattedAddress: hits[0].display_name,
      };
      await this.saveGeocodeCache(key, result);
      return result;
    } catch (err) {
      if (err instanceof NotFoundException) throw err;
      this.logger.error('geocode failed', err);
      throw new InternalServerErrorException('Geocoding service unavailable');
    }
  }

  async autocomplete(query: string, _token?: string): Promise<AutocompleteResultDto[]> {
    try {
      const hits = await this.nominatimSearch(query, 6);
      return hits.map((h) => ({ placeId: `${h.lat},${h.lon}`, description: h.display_name }));
    } catch (err) {
      this.logger.error('autocomplete failed', err);
      throw new InternalServerErrorException('Places service unavailable');
    }
  }

  async placeDetails(placeId: string, _token?: string): Promise<PlaceDetailsResponseDto> {
    const [latStr, lngStr] = placeId.split(',');
    const lat = parseFloat(latStr);
    const lng = parseFloat(lngStr);
    if (isNaN(lat) || isNaN(lng)) {
      throw new BadRequestException(`Invalid placeId: "${placeId}"`);
    }

    try {
      const res  = await fetch(`${NOMINATIM}/reverse?lat=${lat}&lon=${lng}&format=json`, { headers: UA_HEADERS });
      const data = (await res.json()) as { display_name?: string };
      return { placeId, lat, lng, formattedAddress: data.display_name ?? placeId };
    } catch (err) {
      this.logger.error('placeDetails failed', err);
      throw new InternalServerErrorException('Places service unavailable');
    }
  }

  async distance(q: DistanceQueryDto): Promise<DistanceResponseDto> {
    const [oLat, oLng, dLat, dLng] = [r4(q.originLat), r4(q.originLng), r4(q.destLat), r4(q.destLng)];

    const cached = await this.prisma.routeCache.findUnique({
      where: { originLat_originLng_destLat_destLng: { originLat: oLat, originLng: oLng, destLat: dLat, destLng: dLng } },
    });
    if (cached) return { distanceKm: cached.distanceKm, durationMinutes: cached.durationMinutes };

    try {
      // OSRM requires longitude-first coordinate order.
      const url  = `${OSRM}/route/v1/driving/${q.originLng},${q.originLat};${q.destLng},${q.destLat}?overview=false`;
      const res  = await fetch(url);
      const data = (await res.json()) as OsrmResponse;

      if (data.code !== 'Ok' || !data.routes.length) {
        throw new BadRequestException('No route found between the given coordinates');
      }

      const result: DistanceResponseDto = {
        distanceKm:      Math.round((data.routes[0].distance / 1000) * 10) / 10,
        durationMinutes: Math.ceil(data.routes[0].duration / 60),
      };
      await this.saveRouteCache(oLat, oLng, dLat, dLng, result);
      return result;
    } catch (err) {
      if (err instanceof BadRequestException) throw err;
      this.logger.error('distance failed', err);
      throw new InternalServerErrorException('Routing service unavailable');
    }
  }

  // ── Private helpers ───────────────────────────────────────────────────────

  private async nominatimSearch(query: string, limit: number): Promise<NominatimResult[]> {
    const url = `${NOMINATIM}/search?q=${encodeURIComponent(query)}&format=json&limit=${limit}&countrycodes=lk`;
    const res = await fetch(url, { headers: UA_HEADERS });
    return res.json() as Promise<NominatimResult[]>;
  }

  private async saveGeocodeCache(query: string, result: GeocodeResponseDto): Promise<void> {
    await this.prisma.geocodeCache
      .upsert({ where: { query }, create: { query, ...result }, update: {} })
      .catch(() => { /* ignore race-condition duplicates */ });
  }

  private async saveRouteCache(
    oLat: number, oLng: number, dLat: number, dLng: number,
    result: DistanceResponseDto,
  ): Promise<void> {
    const key = { originLat: oLat, originLng: oLng, destLat: dLat, destLng: dLng };
    await this.prisma.routeCache
      .upsert({ where: { originLat_originLng_destLat_destLng: key }, create: { ...key, ...result }, update: {} })
      .catch(() => { /* ignore race-condition duplicates */ });
  }
}
