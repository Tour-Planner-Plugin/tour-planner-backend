import {
  Body,
  Controller,
  Delete,
  Get,
  Injectable,
  Logger,
  Post,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ApiTags } from '@nestjs/swagger';
import { randomUUID } from 'crypto';
import { PrismaService } from '../common/prisma/prisma.service';

/**
 * Dispatches individual ScheduledRide rows to the configured PickMe handoff
 * URL (mocked locally at /mock/pickme-handoff for the PoC). One HTTP call per
 * ride — never batches — so the receiver inbox shows each operation distinctly.
 */
@Injectable()
export class HandoffService {
  private readonly logger = new Logger(HandoffService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService,
  ) {}

  /**
   * POSTs a single ride to PICKME_RIDES_HANDOFF_URL with one of:
   *   - CREATE  — initial dispatch when the plan is dispatched
   *   - UPDATE  — pushed when a SCHEDULED/ACTIVE plan ride is edited
   *   - CANCEL  — pushed when a SCHEDULED/ACTIVE plan ride is deleted/cancelled
   * Returns the pickmeRef the receiver echoed back, or null on failure (we
   * never throw — a flaky mock should not block the user's edit).
   */
  async dispatchSingle(
    rideId: string,
    operation: 'CREATE' | 'UPDATE' | 'CANCEL',
  ): Promise<string | null> {
    const ride = await this.prisma.scheduledRide.findUnique({ where: { id: rideId } });
    if (!ride) {
      this.logger.warn(`dispatchSingle: ride ${rideId} not found, skipping`);
      return null;
    }

    const url = this.config.get<string>(
      'PICKME_RIDES_HANDOFF_URL',
      'http://localhost:3000/mock/pickme-handoff',
    );
    const body = { planId: ride.planId, operation, ride };

    try {
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      if (!res.ok) {
        this.logger.warn(`dispatchSingle: handoff returned ${res.status} for ride ${rideId}`);
        return null;
      }
      const data = (await res.json()) as { handoffRefs?: { rideId: string; pickmeRef: string }[] };
      return data.handoffRefs?.[0]?.pickmeRef ?? null;
    } catch (e: unknown) {
      const message = e instanceof Error ? e.message : String(e);
      this.logger.warn(`dispatchSingle: handoff failed for ride ${rideId}: ${message}`);
      return null;
    }
  }
}

export interface HandoffResult {
  planId: string;
  status: 'SCHEDULED';
  handoffRefs: { rideId: string; pickmeRef: string }[];
}

interface HandoffLogEntry {
  id: string;
  receivedAt: string;
  body: unknown;
}

/**
 * Local stub that mirrors what the real PickMe scheduled-rides endpoint accepts.
 * Returns deterministic refs so demos are reproducible, plus exposes an
 * in-memory ring buffer of the last 200 received requests for the dev inbox UI.
 */
@ApiTags('mock')
@Controller('mock')
export class PickMeHandoffStubController {
  private static readonly LOG_LIMIT = 200;
  // Static so HMR + multiple controller instances see the same buffer.
  private static readonly log: HandoffLogEntry[] = [];

  @Post('pickme-handoff')
  receive(@Body() body: unknown) {
    PickMeHandoffStubController.log.push({
      id: randomUUID(),
      receivedAt: new Date().toISOString(),
      body,
    });
    while (PickMeHandoffStubController.log.length > PickMeHandoffStubController.LOG_LIMIT) {
      PickMeHandoffStubController.log.shift();
    }

    // Old-shape ({ rides: [{id}] }) is still supported for legacy callers.
    const rides = (body as { rides?: { id: string }[]; ride?: { id: string } }).rides;
    const single = (body as { ride?: { id: string } }).ride;
    const refs = rides
      ? rides.map((r, i) => ({
          rideId: r.id,
          pickmeRef: `PKM-${String(i + 1).padStart(5, '0')}`,
        }))
      : single
        ? [{ rideId: single.id, pickmeRef: `PKM-${randomUUID().slice(0, 8).toUpperCase()}` }]
        : [];

    return { accepted: true, handoffRefs: refs };
  }

  @Get('pickme-handoff/log')
  log() {
    // Newest first for the inbox UI.
    return [...PickMeHandoffStubController.log].reverse();
  }

  @Delete('pickme-handoff/log')
  clearLog() {
    const removed = PickMeHandoffStubController.log.length;
    PickMeHandoffStubController.log.length = 0;
    return { cleared: removed };
  }
}
