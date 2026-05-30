import { Body, Controller, Get, Post, Query } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { MapsService } from './maps.service';
import { DistanceQueryDto } from './dto/distance-query.dto';
import { RouteQueryDto } from './dto/route-query.dto';

@ApiTags('maps')
@Controller('maps')
export class MapsController {
  constructor(private readonly mapsService: MapsService) {}

  @Get('geocode')
  geocode(@Query('q') q: string) {
    return this.mapsService.geocode(q);
  }

  @Get('autocomplete')
  autocomplete(@Query('q') q: string, @Query('sessionToken') sessionToken?: string) {
    return this.mapsService.autocomplete(q, sessionToken);
  }

  @Get('place-details')
  placeDetails(@Query('placeId') placeId: string, @Query('sessionToken') sessionToken?: string) {
    return this.mapsService.placeDetails(placeId, sessionToken);
  }

  @Post('distance')
  distance(@Body() body: DistanceQueryDto) {
    return this.mapsService.distance(body);
  }

  @Post('route')
  route(@Body() body: RouteQueryDto) {
    return this.mapsService.route(body);
  }
}
