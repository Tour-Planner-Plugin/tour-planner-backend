import { Injectable } from '@nestjs/common';
import { PrismaService } from '../common/prisma/prisma.service';
import { SchedulerService } from './scheduler.service';
import { CreateRideDto } from './dto/create-ride.dto';
import { UpdateRideDto } from './dto/update-ride.dto';
import { ReorderRidesDto } from './dto/reorder-rides.dto';

@Injectable()
export class RidesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly scheduler: SchedulerService,
  ) {}

  // TODO: append intra-day ride; call scheduler.recompute(planId)
  async create(_dayId: string, _body: CreateRideDto) {
    throw new Error('Not implemented');
  }

  // TODO: reject meta-ride direct edits (META_RIDE_DIRECT_EDIT). Update intra-day ride; recompute.
  async update(_id: string, _body: UpdateRideDto) {
    throw new Error('Not implemented');
  }

  async remove(_id: string) {
    throw new Error('Not implemented');
  }

  // TODO: validate order matches dayPlan; rewrite sequenceInDay; recompute
  async reorderDay(_planId: string, _body: ReorderRidesDto) {
    throw new Error('Not implemented');
  }
}
