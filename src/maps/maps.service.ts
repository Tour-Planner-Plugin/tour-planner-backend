import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Client } from '@googlemaps/google-maps-services-js';
import { DistanceQueryDto } from './dto/distance-query.dto';
import { GeocodeResponseDto } from './dto/geocode-response.dto';
import { DistanceResponseDto } from './dto/distance-response.dto';
import { AutocompleteResultDto } from './dto/autocomplete-result.dto';

/**
 * Wraps @googlemaps/google-maps-services-js. Other modules only see typed
 * helpers — the API key never leaves this service.
 */
@Injectable()
export class MapsService {
  private readonly logger = new Logger(MapsService.name);
  private readonly client = new Client({});

  constructor(private readonly config: ConfigService) {
    if (!this.apiKey) {
      this.logger.warn(
        'GOOGLE_MAPS_API_KEY is empty — /maps endpoints will fail until Module 5 sets it.',
      );
    }
  }

  private get apiKey(): string {
    return this.config.get<string>('GOOGLE_MAPS_API_KEY') ?? '';
  }

  // TODO: call Geocoding API; return first result's location + formatted_address.
  async geocode(_query: string): Promise<GeocodeResponseDto> {
    throw new Error('Not implemented');
  }

  // TODO: call Places Autocomplete API; return predictions array.
  async autocomplete(_query: string, _sessionToken?: string): Promise<AutocompleteResultDto[]> {
    throw new Error('Not implemented');
  }

  // TODO: call Distance Matrix; return one row in km + minutes.
  async distance(_q: DistanceQueryDto): Promise<DistanceResponseDto> {
    throw new Error('Not implemented');
  }
}
