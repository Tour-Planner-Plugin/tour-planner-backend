import { Body, Controller, Delete, Param, Patch, Post } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { RidesService } from './rides.service';
import { CreateRideDto } from './dto/create-ride.dto';
import { UpdateRideDto } from './dto/update-ride.dto';
import { ReorderRidesDto } from './dto/reorder-rides.dto';

@ApiTags('scheduling')
@Controller()
export class RidesController {
  constructor(private readonly ridesService: RidesService) {}

  @Post('days/:dayId/rides')
  create(@Param('dayId') dayId: string, @Body() body: CreateRideDto) {
    return this.ridesService.create(dayId, body);
  }

  @Patch('rides/:id')
  update(@Param('id') id: string, @Body() body: UpdateRideDto) {
    return this.ridesService.update(id, body);
  }

  @Delete('rides/:id')
  remove(@Param('id') id: string) {
    return this.ridesService.remove(id);
  }

  @Post('plans/:planId/rides/reorder-day')
  reorderDay(@Param('planId') planId: string, @Body() body: ReorderRidesDto) {
    return this.ridesService.reorderDay(planId, body);
  }
}
