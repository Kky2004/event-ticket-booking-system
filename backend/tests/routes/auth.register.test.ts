import bcrypt from 'bcryptjs';
import request from 'supertest';
import type { Express } from 'express';
import type { PrismaClient } from '../../src/generated/prisma/client';
import { createTestApp } from '../helpers/app';
import { createTestPrismaClient, resetDb } from '../helpers/db';

describe('POST /api/auth/register', () => {
  const password = 'S3cure!pass';
  let prisma: PrismaClient;
  let app: Express;

  beforeAll(() => {
    prisma = createTestPrismaClient();
    app = createTestApp(prisma);
  });

  beforeEach(async () => {
    await resetDb(prisma);
  });

  afterAll(async () => {
    await prisma.$disconnect();
  });

  function register() {
    return request(app)
      .post('/api/auth/register')
      .send({ email: '  Asha@Example.com ', name: 'Asha', password });
  }

  it('returns 201 with the new user as a USER', async () => {
    const response = await register();

    expect(response.status).toBe(201);
    expect(response.body).toEqual({
      user: {
        id: expect.any(String) as string,
        email: 'asha@example.com',
        name: 'Asha',
        role: 'USER',
        createdAt: expect.any(String) as string,
      },
    });
  });

  it('never exposes the password or its hash in the response', async () => {
    const response = await register();

    expect(response.body).toHaveProperty('user');
    expect(response.body).not.toHaveProperty('user.passwordHash');
    expect(response.text).not.toContain(password);
  });

  it('stores a bcrypt hash of the password, not the plaintext', async () => {
    await register();

    const stored = await prisma.user.findUnique({ where: { email: 'asha@example.com' } });
    expect(stored).not.toBeNull();
    expect(stored?.passwordHash).not.toBe(password);
    expect(await bcrypt.compare(password, stored?.passwordHash ?? '')).toBe(true);
  });
});
