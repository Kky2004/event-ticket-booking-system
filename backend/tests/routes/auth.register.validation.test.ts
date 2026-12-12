import request from 'supertest';
import type { Express } from 'express';
import type { PrismaClient } from '../../src/generated/prisma/client';
import { createTestApp } from '../helpers/app';
import { createTestPrismaClient, resetDb } from '../helpers/db';

interface ErrorDetail {
  path: string;
  message: string;
}

interface ErrorBody {
  error: { code: string; message: string; details?: ErrorDetail[] };
}

describe('POST /api/auth/register validation', () => {
  const valid = { email: 'asha@example.com', name: 'Asha', password: 'S3cure!pass' };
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

  function register(body: object) {
    return request(app).post('/api/auth/register').send(body);
  }

  /** Asserts a 400 VALIDATION_ERROR whose details mention every given field path. */
  function expectValidationError(response: request.Response, paths: string[]): ErrorBody {
    expect(response.status).toBe(400);
    const body = response.body as ErrorBody;
    expect(body.error.code).toBe('VALIDATION_ERROR');
    expect(body.error.message).toBe('Invalid request body');
    const reportedPaths = (body.error.details ?? []).map((detail) => detail.path);
    expect(reportedPaths).toEqual(expect.arrayContaining(paths));
    for (const detail of body.error.details ?? []) {
      expect(typeof detail.message).toBe('string');
      expect(detail.message.length).toBeGreaterThan(0);
    }
    return body;
  }

  it('rejects a missing name and creates no user', async () => {
    const response = await register({ email: valid.email, password: valid.password });

    expectValidationError(response, ['name']);
    expect(await prisma.user.count()).toBe(0);
  });

  it('rejects a badly formatted email', async () => {
    const response = await register({ ...valid, email: 'not-an-email' });

    expectValidationError(response, ['email']);
  });

  it('rejects a password shorter than 8 characters without echoing it', async () => {
    const password = 'Sh0rt!x';

    const response = await register({ ...valid, password });

    expectValidationError(response, ['password']);
    expect(response.text).not.toContain(password);
  });

  it('rejects a password longer than 72 characters without echoing it', async () => {
    const password = 'P'.repeat(73);

    const response = await register({ ...valid, password });

    expectValidationError(response, ['password']);
    expect(response.text).not.toContain(password);
  });

  it('rejects a non-string password', async () => {
    const response = await register({ ...valid, password: 12345678 });

    expectValidationError(response, ['password']);
    expect(response.text).not.toContain('12345678');
  });

  it('rejects an empty JSON object, listing every required field', async () => {
    const response = await register({});

    expectValidationError(response, ['email', 'name', 'password']);
  });

  it('rejects a request with no body', async () => {
    const response = await request(app).post('/api/auth/register');

    expect(response.status).toBe(400);
    expect((response.body as ErrorBody).error.code).toBe('VALIDATION_ERROR');
  });

  it('rejects malformed JSON with 400 INVALID_JSON, not 500', async () => {
    const response = await request(app)
      .post('/api/auth/register')
      .set('Content-Type', 'application/json')
      .send('{"email": "asha@example.com", ');

    expect(response.status).toBe(400);
    expect(response.body).toEqual({
      error: { code: 'INVALID_JSON', message: 'Request body is not valid JSON' },
    });
  });
});
