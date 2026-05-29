import { Body, Controller, Delete, Get, Param, Patch, Post } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { PlansService } from './plans.service';
import { CreatePlanDto } from './dto/create-plan.dto';
import { UpdatePlanDto } from './dto/update-plan.dto';

@ApiTags('plans')
@Controller('plans')
export class PlansController {
  constructor(private readonly plansService: PlansService) {}

  // TODO: replace hardcoded seeded user id with the resolved test user.
  private readonly seededUserId = 'TODO-seeded-user-id';

  @Get()
  list() {
    return this.plansService.list(this.seededUserId);
  }

  @Get(':id')
  findOne(@Param('id') id: string) {
    return this.plansService.findOne(id);
  }

  @Post()
  create(@Body() body: CreatePlanDto) {
    return this.plansService.create(this.seededUserId, body);
  }

  @Patch(':id')
  update(@Param('id') id: string, @Body() body: UpdatePlanDto) {
    return this.plansService.update(id, body);
  }

  @Delete(':id')
  remove(@Param('id') id: string) {
    return this.plansService.remove(id);
  }

  @Post(':id/schedule')
  schedule(@Param('id') id: string) {
    return this.plansService.schedule(id);
  }
}
