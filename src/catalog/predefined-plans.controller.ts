import { Body, Controller, Get, Param, Post, Query } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { PredefinedPlansService } from './predefined-plans.service';
import { UsersService } from '../users/users.service';
import { ListPredefinedPlansQueryDto } from './dto/list-predefined-plans-query.dto';
import { ImportPredefinedPlanDto } from './dto/import-predefined-plan.dto';

@ApiTags('catalog')
@Controller('predefined-plans')
export class PredefinedPlansController {
  constructor(
    private readonly predefinedPlansService: PredefinedPlansService,
    private readonly usersService: UsersService,
  ) {}

  @Get()
  list(@Query() query: ListPredefinedPlansQueryDto) {
    return this.predefinedPlansService.list(query);
  }

  @Get(':id')
  findOne(@Param('id') id: string) {
    return this.predefinedPlansService.findOne(id);
  }

  @Post(':id/import')
  async import(@Param('id') id: string, @Body() body: ImportPredefinedPlanDto) {
    const userId = await this.usersService.getCurrentUserId();
    return this.predefinedPlansService.importToUser(id, userId, body);
  }
}
