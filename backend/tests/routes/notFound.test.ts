import request from 'supertest';
import { createFakeApp } from '../helpers/app';

describe('unknown routes', () => {
  it('returns 404 with the standard error format', async () => {
    const response = await request(createFakeApp()).get('/api/does-not-exist');

    expect(response.status).toBe(404);
    expect(response.body).toEqual({
      error: {
        code: 'NOT_FOUND',
        message: 'Route GET /api/does-not-exist not found',
      },
    });
  });
});
