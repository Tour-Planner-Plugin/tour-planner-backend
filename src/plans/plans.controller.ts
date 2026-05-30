import { Body, Controller, Delete, Get, Param, Patch, Post } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { PlansService } from './plans.service';
import { UsersService } from '../users/users.service';
import { CreatePlanDto } from './dto/create-plan.dto';
import { UpdatePlanDto } from './dto/update-plan.dto';

@ApiTags('plans')
@Controller('plans')
export class PlansController {
  constructor(
    private readonly plansService: PlansService,
    private readonly usersService: UsersService,
  ) {}

  @Get()
  async list() {
    const userId = await this.usersService.getCurrentUserId();
    return this.plansService.list(userId);
  }

  @Get(':id')
  findOne(@Param('id') id: string) {
    return this.plansService.findOne(id);
  }

  @Post()
  async create(@Body() body: CreatePlanDto) {
    const userId = await this.usersService.getCurrentUserId();
    return this.plansService.create(userId, body);
  }

  @Patch(':id')
  update(@Param('id') id: string, @Body() body: UpdatePlanDto) {
    return this.plansService.update(id, body);
  }

  @Delete(':id')
  remove(@Param('id') id: string) {
    return this.plansService.remove(id);
  }

  @Post(':id/submit')
  submit(@Param('id') id: string) {
    return this.plansService.submit(id);
  }

  @Post(':id/dispatch')
  dispatch(@Param('id') id: string) {
    return this.plansService.dispatch(id);
  }

  /** @deprecated Use /:id/dispatch — kept for older clients. */
  @Post(':id/schedule')
  schedule(@Param('id') id: string) {
    return this.plansService.dispatch(id);
  }
}
