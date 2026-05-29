import { Inject, Injectable, forwardRef } from '@nestjs/common';
import { PrismaService } from '../common/prisma/prisma.service';
import { SchedulerService } from '../scheduling/scheduler.service';
import { CreateDayPlanDto } from './dto/create-day-plan.dto';
import { UpdateDayPlanDto } from './dto/update-day-plan.dto';

@Injectable()
export class DayPlansService {
  constructor(
    private readonly prisma: PrismaService,
    @Inject(forwardRef(() => SchedulerService))
    private readonly scheduler: SchedulerService,
  ) {}

  // TODO: append day plan; bump cluster.numDays; recompute
  async create(_clusterId: string, _body: CreateDayPlanDto) {
    throw new Error('Not implemented');
  }

  // TODO: update startTime / endType; validate endType against day position; recompute
  async update(_id: string, _body: UpdateDayPlanDto) {
    throw new Error('Not implemented');
  }

  async remove(_id: string) {
    throw new Error('Not implemented');
  }
}
