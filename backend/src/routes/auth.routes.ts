import { Router } from 'express';
import type { AuthController } from '../controllers/auth.controller';

/**
 * Creates the auth router (`POST /register`).
 *
 * @param controller - Auth HTTP handlers.
 * @returns The router, to be mounted at `/api/auth`.
 */
export function createAuthRouter(controller: AuthController): Router {
  const router = Router();
  router.post('/register', controller.register);
  return router;
}
