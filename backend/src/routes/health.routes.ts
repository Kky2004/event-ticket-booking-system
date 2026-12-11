import { Router } from 'express';

/**
 * Creates the health-check router (`GET /health`).
 *
 * @returns A router reporting that the API is up.
 */
export function createHealthRouter(): Router {
  const router = Router();
  router.get('/health', (_req, res) => {
    res.status(200).json({ status: 'ok' });
  });
  return router;
}
