import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../common/prisma/prisma.service';
import { ListDestinationsQueryDto } from './dto/list-destinations-query.dto';

@Injectable()
export class DestinationsService {
  constructor(private readonly prisma: PrismaService) {}

  async list(query: ListDestinationsQueryDto) {
    const page = query.page ?? 1;
    const pageSize = query.pageSize ?? 20;
    return this.prisma.destination.findMany({
      where: {
        ...(query.city && { city: { equals: query.city, mode: 'insensitive' } }),
        ...(query.category && { category: { equals: query.category, mode: 'insensitive' } }),
      },
      orderBy: [{ city: 'asc' }, { name: 'asc' }],
      skip: (page - 1) * pageSize,
      take: pageSize,
    });
  }

  async findOne(id: string) {
    const destination = await this.prisma.destination.findUnique({ where: { id } });
    if (!destination) throw new NotFoundException(`Destination ${id} not found`);
    return destination;
  }
}
