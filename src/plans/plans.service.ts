import { Inject, Injectable, forwardRef } from '@nestjs/common';
import { PrismaService } from '../common/prisma/prisma.service';
import { SchedulerService } from '../scheduling/scheduler.service';
import { HandoffService } from '../scheduling/handoff.service';
import { CreatePlanDto } from './dto/create-plan.dto';
import { UpdatePlanDto } from './dto/update-plan.dto';

@Injectable()
export class PlansService {
  constructor(
    private readonly prisma: PrismaService,
    @Inject(forwardRef(() => SchedulerService))
    private readonly scheduler: SchedulerService,
    @Inject(forwardRef(() => HandoffService))
    private readonly handoff: HandoffService,
  ) {}

  // TODO: list user's plans
  async list(_userId: string) {
    throw new Error('Not implemented');
  }

  // TODO: full plan tree
  async findOne(_id: string) {
    throw new Error('Not implemented');
  }

  // TODO: create blank plan (arrival + departure only)
  async create(_userId: string, _body: CreatePlanDto) {
    throw new Error('Not implemented');
  }

  // TODO: update arrival / departure / title; trigger scheduler.recompute
  async update(_id: string, _body: UpdatePlanDto) {
    throw new Error('Not implemented');
  }

  async remove(_id: string) {
    throw new Error('Not implemented');
  }

  // TODO: finalise plan → hand off to PickMe stub, transition status to SCHEDULED
  async schedule(_id: string) {
    throw new Error('Not implemented');
  }
}
