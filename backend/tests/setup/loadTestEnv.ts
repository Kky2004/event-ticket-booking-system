import { config as loadEnv } from 'dotenv';

/**
 * Loads `.env.test` and refuses to continue unless DATABASE_URL points at a test database,
 * so the suite can never wipe the development database by accident.
 *
 * @returns The test database URL.
 */
export function loadTestEnv(): string {
  loadEnv({ path: '.env.test', quiet: true, override: true });
  const url = process.env.DATABASE_URL;
  if (url === undefined || url === '') {
    throw new Error('DATABASE_URL is not set. Copy .env.test.example to .env.test.');
  }
  const databaseName = new URL(url).pathname.replace(/^\//, '');
  if (!databaseName.includes('test')) {
    throw new Error(`Refusing to run tests against "${databaseName}": name must contain "test".`);
  }
  return url;
}
