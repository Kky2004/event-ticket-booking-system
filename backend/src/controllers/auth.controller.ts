import type { RequestHandler } from 'express';
import type { AuthService, LoginInput, RegisterInput } from '../services/auth.service';

/** HTTP handlers for authentication. */
export interface AuthController {
  register: RequestHandler;
  login: RequestHandler;
}

/**
 * Creates the auth controller. Request bodies have already been checked by the
 * validate(...) middleware in the router.
 *
 * @param authService - Registration and login use cases.
 * @returns Express handlers for the auth routes.
 */
export function createAuthController(authService: AuthService): AuthController {
  return {
    register: async (req, res) => {
      const user = await authService.register(req.body as RegisterInput);
      res.status(201).json({ user });
    },
    login: async (req, res) => {
      const { token, user } = await authService.login(req.body as LoginInput);
      res.status(200).json({ token, user });
    },
  };
}
