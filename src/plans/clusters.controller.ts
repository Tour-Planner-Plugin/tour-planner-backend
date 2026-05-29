import { Body, Controller, Delete, Param, Patch, Post } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { ClustersService } from './clusters.service';
import { CreateClusterDto } from './dto/create-cluster.dto';
import { UpdateClusterDto } from './dto/update-cluster.dto';
import { ReorderClustersDto } from './dto/reorder-clusters.dto';

@ApiTags('plans')
@Controller()
export class ClustersController {
  constructor(private readonly clustersService: ClustersService) {}

  @Post('plans/:planId/clusters')
  create(@Param('planId') planId: string, @Body() body: CreateClusterDto) {
    return this.clustersService.create(planId, body);
  }

  @Patch('clusters/:id')
  update(@Param('id') id: string, @Body() body: UpdateClusterDto) {
    return this.clustersService.update(id, body);
  }

  @Delete('clusters/:id')
  remove(@Param('id') id: string) {
    return this.clustersService.remove(id);
  }

  @Post('plans/:planId/clusters/reorder')
  reorder(@Param('planId') planId: string, @Body() body: ReorderClustersDto) {
    return this.clustersService.reorder(planId, body);
  }
}
