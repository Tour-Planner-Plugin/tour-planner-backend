import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../common/prisma/prisma.service';
import { SEEDED_TEST_USER_EMAIL } from './users.constants';

@Injectable()
export class UsersService {
  private cachedUserIdPromise: Promise<string> | null = null;

  constructor(private readonly prisma: PrismaService) {}

  async getMe() {
    const user = await this.prisma.user.findUnique({
      where: { email: SEEDED_TEST_USER_EMAIL },
    });
    if (!user) {
      throw new NotFoundException(
        `Seeded test user (${SEEDED_TEST_USER_EMAIL}) not found. Run "npx prisma db seed".`,
      );
    }
    return user;
  }

  /**
   * Cached lookup of the seeded user's id. Stand-in until JWT auth lands; then
   * every caller migrates to a `@CurrentUser()` decorator that reads from the
   * request context.
   */
  async getCurrentUserId(): Promise<string> {
    if (!this.cachedUserIdPromise) {
      this.cachedUserIdPromise = this.getMe()
        .then((user) => user.id)
        .catch((err) => {
          this.cachedUserIdPromise = null;
          throw err;
        });
    }
    return this.cachedUserIdPromise;
  }
}
