import type { PrismaClient } from '../../src/generated/prisma/client';
import { createPrismaClient } from '../../src/lib/prisma';

/**
 * Creates a PrismaClient connected to the test database (DATABASE_URL from `.env.test`).
 *
 * @returns A PrismaClient for tests; disconnect it in `afterAll`.
 */
export function createTestPrismaClient(): PrismaClient {
  const url = process.env.DATABASE_URL;
  if (url === undefined || url === '') {
    throw new Error('DATABASE_URL is not set for tests.');
  }
  return createPrismaClient(url);
}

/**
 * Deletes all rows from every table so each test starts from an empty database.
 *
 * @param prisma - Client connected to the test database.
 */
export async function resetDb(prisma: PrismaClient): Promise<void> {
  await prisma.$executeRawUnsafe(
    'TRUNCATE TABLE "Booking", "Event", "User" RESTART IDENTITY CASCADE',
  );
}
