import { execSync } from 'node:child_process';
import { loadTestEnv } from './loadTestEnv';

/**
 * Jest global setup: applies any pending migrations to the test database once per run.
 * Uses the non-destructive `migrate deploy`; tests clear data themselves with `resetDb()`.
 */
export default function globalSetup(): void {
  const databaseUrl = loadTestEnv();
  execSync('npx prisma migrate deploy', {
    stdio: 'inherit',
    env: { ...process.env, NODE_ENV: 'test', DATABASE_URL: databaseUrl },
  });
}
