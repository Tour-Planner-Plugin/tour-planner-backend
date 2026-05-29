/**
 * Seed: 1 test user + ~20 destinations + ~5 predefined plans (templates).
 * Run with: npx prisma db seed
 *
 * TODO (Module 1): seed the test user
 * TODO (Module 2): seed destinations + predefined plan templates
 */
import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

async function seedUser() {
  // TODO: upsert the test user
  // await prisma.user.upsert({
  //   where: { email: 'test@tourplanner.local' },
  //   update: {},
  //   create: { email: 'test@tourplanner.local', name: 'Test User' },
  // });
}

async function seedDestinations() {
  // TODO: ~20 destinations across Colombo / Kandy / Galle / Ella / Sigiriya
}

async function seedPredefinedPlans() {
  // TODO: ~5 templates (3-day / 5-day / 7-day) with clusters + day templates
}

async function main() {
  await seedUser();
  await seedDestinations();
  await seedPredefinedPlans();
  console.log('Seed complete');
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
