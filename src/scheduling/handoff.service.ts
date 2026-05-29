import { Controller, Injectable, Post, Body } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ApiTags } from '@nestjs/swagger';
import { PrismaService } from '../common/prisma/prisma.service';

/**
 * Mocks the PickMe scheduled-rides handoff. In production this would POST the
 * finalised plan to the real PickMe API. For the PoC we POST to ourselves
 * (PICKME_RIDES_HANDOFF_URL points at /mock/pickme-handoff below).
 */
@Injectable()
export class HandoffService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService,
  ) {}

  // TODO: gather rides, POST to PICKME_RIDES_HANDOFF_URL, update ride.status = HANDED_OFF,
  // plan.status = SCHEDULED.
  async submit(_planId: string): Promise<HandoffResult> {
    throw new Error('Not implemented');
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
