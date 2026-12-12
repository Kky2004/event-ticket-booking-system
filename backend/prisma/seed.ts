/**
 * Development seed entry point: `npx prisma db seed` (or `npm run db:seed`) against the
 * database in `.env`. The seed logic lives in seedData.ts. The admin credentials are public
 * (README), so this refuses to run when NODE_ENV=production, before connecting.
 */
import 'dotenv/config';
import { loadConfig } from '../src/config/env';
import { createPrismaClient } from '../src/lib/prisma';
import { describeSeedResult, seedDatabase } from './seedData';

async function main(): Promise<void> {
  if (process.env.NODE_ENV === 'production') {
    throw new Error('Refusing to seed: NODE_ENV=production (the seed admin password is public)');
  }
  const config = loadConfig(process.env);
  const prisma = createPrismaClient(config.databaseUrl);
  try {
    const result = await seedDatabase(prisma, {
      now: new Date(),
      bcryptRounds: config.bcryptRounds,
    });
    for (const line of describeSeedResult(result)) {
      console.log(line);
    }
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
