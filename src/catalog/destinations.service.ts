import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../common/prisma/prisma.service';
import { ListDestinationsQueryDto } from './dto/list-destinations-query.dto';

@Injectable()
export class DestinationsService {
  constructor(private readonly prisma: PrismaService) {}

  async list(query: ListDestinationsQueryDto) {
    return this.prisma.destination.findMany({
      where: {
        ...(query.city && { city: query.city }),
        ...(query.category && { category: query.category }),
      },
      orderBy: { name: 'asc' },
      skip: ((query.page ?? 1) - 1) * (query.pageSize ?? 20),
      take: query.pageSize ?? 20,
    });
  }

  async findOne(id: string) {
    const dest = await this.prisma.destination.findUnique({ where: { id } });
    if (!dest) throw new NotFoundException(`Destination ${id} not found`);
    return dest;
  }
}
