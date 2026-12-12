import { spawnSync } from 'node:child_process';
import path from 'node:path';
import type { PrismaClient } from '../../src/generated/prisma/client';
import { createTestPrismaClient, resetDb } from '../helpers/db';

const BACKEND_DIR = path.resolve(__dirname, '../..');
const TSX_CLI = path.join(BACKEND_DIR, 'node_modules', 'tsx', 'dist', 'cli.mjs');

describe('prisma/seed.ts entry point', () => {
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

  it('refuses to run with NODE_ENV=production and writes nothing', async () => {
    // DATABASE_URL points at the test database (dotenv does not override it), so even a
    // broken guard could only touch the test database, never the dev one.
    const run = spawnSync(process.execPath, [TSX_CLI, 'prisma/seed.ts'], {
      cwd: BACKEND_DIR,
      env: { ...process.env, NODE_ENV: 'production' },
      encoding: 'utf8',
      timeout: 60_000,
    });

    expect(run.status).toBe(1);
    expect(run.stderr).toMatch(/refusing to seed.*NODE_ENV=production/i);
    expect(await prisma.user.count()).toBe(0);
    expect(await prisma.event.count()).toBe(0);
  }, 60_000);
});
