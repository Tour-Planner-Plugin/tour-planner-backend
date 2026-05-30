import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../common/prisma/prisma.service';
import { ListPredefinedPlansQueryDto } from './dto/list-predefined-plans-query.dto';
import { ImportPredefinedPlanDto } from './dto/import-predefined-plan.dto';

@Injectable()
export class PredefinedPlansService {
  constructor(private readonly prisma: PrismaService) {}

  async list(query: ListPredefinedPlansQueryDto) {
    return this.prisma.predefinedPlan.findMany({
      where: {
        ...(query.totalDays !== undefined && { totalDays: query.totalDays }),
        ...(query.baseHotelCity && { baseHotelCity: query.baseHotelCity }),
      },
      include: {
        clusters: { orderBy: { sequenceOrder: 'asc' } },
      },
      orderBy: { createdAt: 'desc' },
      skip: ((query.page ?? 1) - 1) * (query.pageSize ?? 20),
      take: query.pageSize ?? 20,
    });
  }

  async findOne(id: string) {
    const plan = await this.prisma.predefinedPlan.findUnique({
      where: { id },
      include: {
        clusters: {
          orderBy: { sequenceOrder: 'asc' },
          include: {
            dayTemplates: { orderBy: { dayIndex: 'asc' } },
          },
        },
      },
    });
    if (!plan) throw new NotFoundException(`Predefined plan ${id} not found`);
    return plan;
  }

  async importToUser(predefinedPlanId: string, userId: string, body: ImportPredefinedPlanDto) {
    const template = await this.findOne(predefinedPlanId);

    const plan = await this.prisma.plan.create({
      data: {
        userId,
        title: body.title ?? template.title,
        arrivalDateTime: new Date(body.arrivalDateTime),
        arrivalLocationName: body.arrivalLocationName,
        arrivalLocationLat: body.arrivalLocationLat,
        arrivalLocationLng: body.arrivalLocationLng,
        departureDateTime: new Date(body.departureDateTime),
        departureLocationName: body.departureLocationName,
        departureLocationLat: body.departureLocationLat,
        departureLocationLng: body.departureLocationLng,
      },
    });

    // Deep-copy cluster templates as editable Clusters.
    for (const ct of template.clusters) {
      const checkIn = new Date(body.arrivalDateTime);
      // Offset each cluster by how many days prior clusters consume.
      const prevDays = template.clusters
        .filter((c) => c.sequenceOrder < ct.sequenceOrder)
        .reduce((sum, c) => sum + c.numDays, 0);
      const checkInDateTime = new Date(checkIn.getTime() + prevDays * 86_400_000);
      const checkOutDateTime = new Date(checkInDateTime.getTime() + ct.numDays * 86_400_000);

      const cluster = await this.prisma.cluster.create({
        data: {
          planId: plan.id,
          sequenceOrder: ct.sequenceOrder,
          residentLocationName: ct.residentLocationName,
          residentLocationLat: ct.residentLocationLat,
          residentLocationLng: ct.residentLocationLng,
          checkInDateTime,
          checkOutDateTime,
          numDays: ct.numDays,
        },
      });

      // Create day plans for each template day.
      for (const dt of ct.dayTemplates) {
        await this.prisma.dayPlan.create({
          data: {
            clusterId: cluster.id,
            dayIndex: dt.dayIndex,
            date: new Date(checkInDateTime.getTime() + (dt.dayIndex - 1) * 86_400_000),
            startTime: new Date(
              new Date(checkInDateTime.getTime() + (dt.dayIndex - 1) * 86_400_000)
                .toISOString()
                .slice(0, 10) + 'T09:00:00.000Z',
            ),
          },
        });
      }
    }

    return this.prisma.plan.findUnique({
      where: { id: plan.id },
      include: {
        clusters: {
          orderBy: { sequenceOrder: 'asc' },
          include: { dayPlans: { orderBy: { dayIndex: 'asc' } } },
        },
        rides: true,
      },
    });
  }
}
