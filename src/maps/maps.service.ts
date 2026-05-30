import {
  BadRequestException,
  Injectable,
  InternalServerErrorException,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { DistanceQueryDto }        from './dto/distance-query.dto';
import { GeocodeResponseDto }      from './dto/geocode-response.dto';
import { DistanceResponseDto }     from './dto/distance-response.dto';
import { AutocompleteResultDto }   from './dto/autocomplete-result.dto';
import { PlaceDetailsResponseDto } from './dto/place-details-response.dto';
import { RouteQueryDto }           from './dto/route-query.dto';
import { RouteResponseDto }        from './dto/route-response.dto';

interface NominatimResult {
  display_name: string;
  lat: string;
  lon: string;
}

interface OsrmResponse {
  code: string;
  routes: Array<{
    distance: number;
    duration: number;
    geometry?: { coordinates: Array<[number, number]> };
  }>;
}

const UA_HEADERS = { 'User-Agent': 'TourPlannerPoC/1.0 (hdankotuwa@gmail.com)' };

@Injectable()
export class MapsService {
  private readonly logger = new Logger(MapsService.name);
  private readonly nominatim: string;
  private readonly osrm: string;

  constructor(private readonly config: ConfigService) {
    this.nominatim = config.get<string>('NOMINATIM_URL', 'https://nominatim.openstreetmap.org');
    this.osrm      = config.get<string>('OSRM_URL', 'https://router.project-osrm.org');
  }

  async geocode(query: string): Promise<GeocodeResponseDto> {
    try {
      const hits = await this.nominatimSearch(query, 1);
      if (!hits.length) throw new NotFoundException(`No results for "${query}"`);

      return {
        lat: parseFloat(hits[0].lat),
        lng: parseFloat(hits[0].lon),
        formattedAddress: hits[0].display_name,
      };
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
      const res  = await fetch(`${this.nominatim}/reverse?lat=${lat}&lon=${lng}&format=json`, { headers: UA_HEADERS });
      const data = (await res.json()) as { display_name?: string };
      return { placeId, lat, lng, formattedAddress: data.display_name ?? placeId };
    } catch (err) {
      this.logger.error('placeDetails failed', err);
      throw new InternalServerErrorException('Places service unavailable');
    }
  }

  async distance(q: DistanceQueryDto): Promise<DistanceResponseDto> {
    try {
      const url  = `${this.osrm}/route/v1/driving/${q.originLng},${q.originLat};${q.destLng},${q.destLat}?overview=false`;
      const res  = await fetch(url);
      const data = (await res.json()) as OsrmResponse;

      if (data.code !== 'Ok' || !data.routes.length) {
        throw new BadRequestException('No route found between the given coordinates');
      }

      return {
        distanceKm:      Math.round((data.routes[0].distance / 1000) * 10) / 10,
        durationMinutes: Math.ceil(data.routes[0].duration / 60),
      };
    } catch (err) {
      if (err instanceof BadRequestException) throw err;
      this.logger.error('distance failed', err);
      throw new InternalServerErrorException('Routing service unavailable');
    }
  }

  /**
   * Multi-waypoint road route. Returns the full geojson polyline plus
   * aggregate distance + duration. Used by the frontend map sheets to draw
   * a road-following line instead of a straight crow-fly stroke.
   */
  async route(q: RouteQueryDto): Promise<RouteResponseDto> {
    try {
      const coords = q.waypoints.map((w) => `${w.lng},${w.lat}`).join(';');
      const url = `${this.osrm}/route/v1/driving/${coords}?overview=full&geometries=geojson`;
      const res = await fetch(url);
      const data = (await res.json()) as OsrmResponse;

      if (data.code !== 'Ok' || !data.routes.length) {
        throw new BadRequestException('No route found between the given waypoints');
      }

      const r = data.routes[0];
      const polyline =
        r.geometry?.coordinates.map(([lng, lat]) => ({ lat, lng })) ?? [];

      return {
        polyline,
        distanceKm:      Math.round((r.distance / 1000) * 10) / 10,
        durationMinutes: Math.ceil(r.duration / 60),
      };
    } catch (err) {
      if (err instanceof BadRequestException) throw err;
      this.logger.error('route failed', err);
      throw new InternalServerErrorException('Routing service unavailable');
    }
  }

  private async nominatimSearch(query: string, limit: number): Promise<NominatimResult[]> {
    const url = `${this.nominatim}/search?q=${encodeURIComponent(query)}&format=json&limit=${limit}&countrycodes=lk`;
    const res = await fetch(url, { headers: UA_HEADERS });
    return res.json() as Promise<NominatimResult[]>;
  }
}
