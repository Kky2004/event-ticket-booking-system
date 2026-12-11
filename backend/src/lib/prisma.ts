import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '../generated/prisma/client';

/**
 * Creates a PrismaClient backed by the node-postgres driver adapter (required in Prisma ORM 7).
 *
 * @param connectionString - PostgreSQL connection URL, e.g. from `DATABASE_URL`.
 * @returns A new PrismaClient; the caller owns it and must call `$disconnect()` when done.
 */
export function createPrismaClient(connectionString: string): PrismaClient {
  const adapter = new PrismaPg({ connectionString });
  return new PrismaClient({ adapter });
}
