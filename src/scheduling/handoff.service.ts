import { Controller, Injectable, Post, Body } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ApiTags } from '@nestjs/swagger';
import { PrismaService } from '../common/prisma/prisma.service';

/**
 * Mocks the PickMe scheduled-rides handoff. In production this would POST the
 * finalised plan to the real PickMe API. For the PoC we simulate the handoff
 * locally without an outbound HTTP call.
 */
@Injectable()
export class HandoffService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService,
  ) {}

  async submit(planId: string): Promise<HandoffResult> {
    const rides = await this.prisma.scheduledRide.findMany({
      where: { planId },
      select: { id: true },
    });

    // Simulate deterministic PickMe refs (mirrors what /mock/pickme-handoff returns).
    const handoffRefs = rides.map((r, i) => ({
      rideId: r.id,
      pickmeRef: `PKM-${String(i + 1).padStart(5, '0')}`,
    }));

    await this.prisma.scheduledRide.updateMany({
      where: { planId },
      data: { status: 'HANDED_OFF' },
    });

    await this.prisma.plan.update({
      where: { id: planId },
      data: { status: 'SCHEDULED' },
    });

    return { planId, status: 'SCHEDULED', handoffRefs };
  }
}

export interface HandoffResult {
  planId: string;
  status: 'SCHEDULED';
  handoffRefs: { rideId: string; pickmeRef: string }[];
}

/**
 * Local stub that mirrors what the real PickMe scheduled-rides endpoint accepts.
 * Returns deterministic refs so demos are reproducible.
 */
@ApiTags('mock')
@Controller('mock')
export class PickMeHandoffStubController {
  @Post('pickme-handoff')
  receive(@Body() body: { rides: { id: string }[] }) {
    return {
      accepted: true,
      handoffRefs: (body.rides ?? []).map((r, i) => ({
        rideId: r.id,
        pickmeRef: `PKM-${String(i + 1).padStart(5, '0')}`,
      })),
    };
  }
}
