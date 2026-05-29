import { Body, Controller, Get, Param, Post, Query } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { PredefinedPlansService } from './predefined-plans.service';
import { ListPredefinedPlansQueryDto } from './dto/list-predefined-plans-query.dto';
import { ImportPredefinedPlanDto } from './dto/import-predefined-plan.dto';

@ApiTags('catalog')
@Controller('predefined-plans')
export class PredefinedPlansController {
  constructor(private readonly predefinedPlansService: PredefinedPlansService) {}

  @Get()
  list(@Query() query: ListPredefinedPlansQueryDto) {
    return this.predefinedPlansService.list(query);
  }

  @Get(':id')
  findOne(@Param('id') id: string) {
    return this.predefinedPlansService.findOne(id);
  }

  // TODO: replace hardcoded user id with the seeded test user resolved server-side.
  @Post(':id/import')
  import(@Param('id') id: string, @Body() body: ImportPredefinedPlanDto) {
    const seededUserId = 'TODO-seeded-user-id';
    return this.predefinedPlansService.importToUser(id, seededUserId, body);
  }
}
