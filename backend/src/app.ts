import express from 'express';
import type { Express } from 'express';
import { createErrorHandler } from './middleware/errorHandler';
import { notFoundHandler } from './middleware/notFound';
import { createHealthRouter } from './routes/health.routes';

/**
 * Builds the Express application without starting a server, so tests can drive it
 * with Supertest and `server.ts` can call `listen`.
 *
 * @returns The configured Express app.
 */
export function createApp(): Express {
  const app = express();
  app.use(express.json());

  app.use('/api', createHealthRouter());

  app.use(notFoundHandler);
  app.use(
    createErrorHandler({
      logError: (error) => {
        console.error(error);
      },
    }),
  );
  return app;
}
