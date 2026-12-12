import { Router } from 'express';
import type { RequestHandler } from 'express';
import type { EventController } from '../controllers/event.controller';
import { requireAdmin } from '../middleware/requireAdmin';
import { validate } from '../middleware/validate';
import { createEventSchema } from '../validators/event.schemas';

/**
 * Creates the events router: `POST /` for admins, `GET /` for any authenticated user.
 * Guards are mounted per route, not router-wide: admin-only routes use authenticate then
 * requireAdmin, while read routes use authenticate only. Guards run before body validation,
 * so unauthenticated or non-admin callers get 401/403 regardless of the body.
 *
 * @param controller - Event HTTP handlers.
 * @param authenticate - Middleware that requires a valid access token and sets `req.user`.
 * @returns The router, to be mounted at `/api/events`.
 */
export function createEventRouter(
  controller: EventController,
  authenticate: RequestHandler,
): Router {
  const router = Router();
  router.post('/', authenticate, requireAdmin, validate(createEventSchema), controller.create);
  router.get('/', authenticate, controller.listUpcoming);
  return router;
}
