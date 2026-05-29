import { Inject, Injectable, forwardRef } from '@nestjs/common';
import { PrismaService } from '../common/prisma/prisma.service';
import { SchedulerService } from '../scheduling/scheduler.service';
import { CreateClusterDto } from './dto/create-cluster.dto';
import { UpdateClusterDto } from './dto/update-cluster.dto';
import { ReorderClustersDto } from './dto/reorder-clusters.dto';

@Injectable()
export class ClustersService {
  constructor(
    private readonly prisma: PrismaService,
    @Inject(forwardRef(() => SchedulerService))
    private readonly scheduler: SchedulerService,
  ) {}

  // TODO: append cluster to plan, then scheduler.recompute(planId)
  async create(_planId: string, _body: CreateClusterDto) {
    throw new Error('Not implemented');
  }

  // TODO: update resident location, check-in/out, numDays; then recompute
  async update(_id: string, _body: UpdateClusterDto) {
    throw new Error('Not implemented');
  }

  async remove(_id: string) {
    throw new Error('Not implemented');
  }

  // TODO: validate order ids match plan's clusters; rewrite sequenceOrder; recompute
  async reorder(_planId: string, _body: ReorderClustersDto) {
    throw new Error('Not implemented');
  }
}
