import { config as loadEnv } from 'dotenv';
import { defineConfig } from 'prisma/config';

// Prisma ORM 7 does not load .env files itself. Use .env.test when NODE_ENV=test
// (Jest sets this) so migrations for the test database never touch the dev database.
loadEnv({ path: process.env.NODE_ENV === 'test' ? '.env.test' : '.env', quiet: true });

export default defineConfig({
  schema: 'prisma/schema.prisma',
  migrations: {
    path: 'prisma/migrations',
    seed: 'tsx prisma/seed.ts',
  },
  datasource: {
    // Not env(): that throws when unset and would break `prisma generate` without a database.
    url: process.env.DATABASE_URL ?? '',
  },
});
