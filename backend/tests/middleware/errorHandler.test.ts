import express from 'express';
import request from 'supertest';
import { AppError } from '../../src/errors/AppError';
import { createErrorHandler } from '../../src/middleware/errorHandler';

/** Builds a throwaway app whose only route throws the given error. */
function appThrowing(error: unknown, logError: (error: unknown) => void = jest.fn()) {
  const app = express();
  app.get('/boom', () => {
    throw error;
  });
  app.use(createErrorHandler({ logError }));
  return app;
}

describe('errorHandler', () => {
  it('responds to an AppError with its status, code and message', async () => {
    const response = await request(
      appThrowing(new AppError(409, 'EVENT_CODE_TAKEN', 'Event code already exists')),
    ).get('/boom');

    expect(response.status).toBe(409);
    expect(response.body).toEqual({
      error: { code: 'EVENT_CODE_TAKEN', message: 'Event code already exists' },
    });
  });

  it('does not log an AppError', async () => {
    const logError = jest.fn();

    await request(appThrowing(new AppError(400, 'BAD', 'bad'), logError)).get('/boom');

    expect(logError).not.toHaveBeenCalled();
  });

  it('responds to an unknown error with 500 INTERNAL_ERROR without leaking details', async () => {
    const response = await request(appThrowing(new Error('db password is hunter2'))).get('/boom');

    expect(response.status).toBe(500);
    expect(response.body).toEqual({
      error: { code: 'INTERNAL_ERROR', message: 'An unexpected error occurred' },
    });
  });

  it('logs unknown errors', async () => {
    const logError = jest.fn();
    const error = new Error('kaboom');

    await request(appThrowing(error, logError)).get('/boom');

    expect(logError).toHaveBeenCalledWith(error);
  });
});
