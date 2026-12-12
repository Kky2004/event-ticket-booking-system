import type { RequestHandler } from 'express';
import type { AuthService, RegisterInput } from '../services/auth.service';

/** HTTP handlers for authentication. */
export interface AuthController {
  register: RequestHandler;
}

/**
 * Creates the auth controller.
 *
 * @param authService - Registration and login use cases.
 * @returns Express handlers for the auth routes.
 */
export function createAuthController(authService: AuthService): AuthController {
  return {
    register: async (req, res) => {
      // Request validation (zod) arrives in the next cycle; until then the body is trusted.
      const user = await authService.register(req.body as RegisterInput);
      res.status(201).json({ user });
    },
  };
}
