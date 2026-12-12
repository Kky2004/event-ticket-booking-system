import { Router } from 'express';
import type { RequestHandler } from 'express';
import type { EventController } from '../controllers/event.controller';
import { requireAdmin } from '../middleware/requireAdmin';
import { validate, validateParams } from '../middleware/validate';
import {
  createEventSchema,
  eventIdParamsSchema,
  updateEventSchema,
} from '../validators/event.schemas';

/**
 * Creates the events router: `POST /` for admins, `GET /` for any authenticated user, and
 * `PUT /:id` (still unguarded; cycle 23), which checks the id format before the body.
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
  // Open until cycle 23 adds authenticate + requireAdmin (driven by failing tests first).
  router.put(
    '/:id',
    validateParams(eventIdParamsSchema),
    validate(updateEventSchema),
    controller.update,
  );
  return router;
}
