import { Body, Controller, Delete, Param, Patch, Post } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { DayPlansService } from './day-plans.service';
import { CreateDayPlanDto } from './dto/create-day-plan.dto';
import { UpdateDayPlanDto } from './dto/update-day-plan.dto';

@ApiTags('plans')
@Controller()
export class DayPlansController {
  constructor(private readonly dayPlansService: DayPlansService) {}

  @Post('clusters/:clusterId/days')
  create(@Param('clusterId') clusterId: string, @Body() body: CreateDayPlanDto) {
    return this.dayPlansService.create(clusterId, body);
  }

  @Patch('days/:id')
  update(@Param('id') id: string, @Body() body: UpdateDayPlanDto) {
    return this.dayPlansService.update(id, body);
  }

  @Delete('days/:id')
  remove(@Param('id') id: string) {
    return this.dayPlansService.remove(id);
  }
}
