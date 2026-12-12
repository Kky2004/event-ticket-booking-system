import type { PrismaClient } from '../../src/generated/prisma/client';
import { createTestPrismaClient, resetDb } from '../helpers/db';

describe('test database setup', () => {
  let prisma: PrismaClient;

  beforeAll(() => {
    prisma = createTestPrismaClient();
  });

  beforeEach(async () => {
    await resetDb(prisma);
  });

  afterAll(async () => {
    await prisma.$disconnect();
  });

  it('connects to the migrated test database and resetDb empties it', async () => {
    await prisma.user.create({
      data: { email: 'smoke@example.com', name: 'Smoke', passwordHash: 'x' },
    });
    expect(await prisma.user.count()).toBe(1);

    await resetDb(prisma);

    expect(await prisma.user.count()).toBe(0);
  });
});
