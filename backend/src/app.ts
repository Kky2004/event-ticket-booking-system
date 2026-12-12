import express from 'express';
import type { Express } from 'express';
import { createErrorHandler } from './middleware/errorHandler';
import { notFoundHandler } from './middleware/notFound';
import type { UserRepository } from './repositories/user.repository';
import { createHealthRouter } from './routes/health.routes';
import type { PasswordHasher } from './services/security/passwordHasher';

/** Adapters the app needs; built by server.ts (or by tests). */
export interface AppDeps {
  users: UserRepository;
  passwordHasher: PasswordHasher;
}

/**
 * Builds the Express application without starting a server, so tests can drive it
 * with Supertest and `server.ts` can call `listen`.
 *
 * @param _deps - The adapters to wire into services (not used yet: RED stub).
 * @returns The configured Express app.
 */
export function createApp(_deps: AppDeps): Express {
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
