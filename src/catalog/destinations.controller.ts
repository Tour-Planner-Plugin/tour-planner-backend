import { Controller, Get, Param, Query } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { DestinationsService } from './destinations.service';
import { ListDestinationsQueryDto } from './dto/list-destinations-query.dto';

@ApiTags('catalog')
@Controller('destinations')
export class DestinationsController {
  constructor(private readonly destinationsService: DestinationsService) {}

  @Get()
  list(@Query() query: ListDestinationsQueryDto) {
    return this.destinationsService.list(query);
  }

  @Get(':id')
  findOne(@Param('id') id: string) {
    return this.destinationsService.findOne(id);
  }
}
