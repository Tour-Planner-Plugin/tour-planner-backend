import { Injectable } from '@nestjs/common';
import { PrismaService } from '../common/prisma/prisma.service';
import { ListPredefinedPlansQueryDto } from './dto/list-predefined-plans-query.dto';
import { ImportPredefinedPlanDto } from './dto/import-predefined-plan.dto';

@Injectable()
export class PredefinedPlansService {
  constructor(private readonly prisma: PrismaService) {}

  // TODO: list with totalDays + baseHotelCity filters
  async list(_query: ListPredefinedPlansQueryDto) {
    throw new Error('Not implemented');
  }

  // TODO: full template tree
  async findOne(_id: string) {
    throw new Error('Not implemented');
  }

  // TODO: transactional deep-copy into a new editable Plan.
  // Trigger SchedulerService.recompute(planId) after the transaction.
  async importToUser(_predefinedPlanId: string, _userId: string, _body: ImportPredefinedPlanDto) {
    throw new Error('Not implemented');
  }
}
