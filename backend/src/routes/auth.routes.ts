import { Router } from 'express';
import type { AuthController } from '../controllers/auth.controller';
import { validate } from '../middleware/validate';
import { registerSchema } from '../validators/auth.schemas';

/**
 * Creates the auth router (`POST /register`).
 *
 * @param controller - Auth HTTP handlers.
 * @returns The router, to be mounted at `/api/auth`.
 */
export function createAuthRouter(controller: AuthController): Router {
  const router = Router();
  router.post('/register', validate(registerSchema), controller.register);
  return router;
}
