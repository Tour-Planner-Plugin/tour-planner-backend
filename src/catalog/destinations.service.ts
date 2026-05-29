import { Injectable } from '@nestjs/common';
import { PrismaService } from '../common/prisma/prisma.service';
import { ListDestinationsQueryDto } from './dto/list-destinations-query.dto';

@Injectable()
export class DestinationsService {
  constructor(private readonly prisma: PrismaService) {}

  // TODO: list with optional city/category filter
  async list(_query: ListDestinationsQueryDto) {
    throw new Error('Not implemented');
  }

  // TODO: get one
  async findOne(_id: string) {
    throw new Error('Not implemented');
  }
}
