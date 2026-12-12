import { Router } from 'express';
import type { RequestHandler } from 'express';
import type { EventController } from '../controllers/event.controller';
import { requireAdmin } from '../middleware/requireAdmin';
import { validate, validateParams, validateQuery } from '../middleware/validate';
import {
  addSeatsSchema,
  createEventSchema,
  eventIdParamsSchema,
  searchEventsQuerySchema,
  updateEventSchema,
} from '../validators/event.schemas';

/**
 * Creates the events router: `POST /`, `PUT /:id`, `DELETE /:id` and `POST /:id/add-seats` for
 * admins (add-seats: id format, then body is an object; the service owns INVALID_SEATS), `GET /` and
 * `GET /search` for any authenticated user. PUT checks the id format before the body.
 * `/search` is registered before every `/:id` route so it is never taken for an event id, and
 * validates its query string after authentication.
 * Guards are mounted per route, not router-wide: admin-only routes use authenticate then
 * requireAdmin, while read routes use authenticate only. Guards run before id and body
 * validation and before any lookup, so unauthenticated or non-admin callers get 401/403
 * regardless of the id or body, and cannot probe which ids exist.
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
  router.get('/search', authenticate, validateQuery(searchEventsQuerySchema), controller.search);
  router.put(
    '/:id',
    authenticate,
    requireAdmin,
    validateParams(eventIdParamsSchema),
    validate(updateEventSchema),
    controller.update,
  );
  router.delete(
    '/:id',
    authenticate,
    requireAdmin,
    validateParams(eventIdParamsSchema),
    controller.delete,
  );
  router.post(
    '/:id/add-seats',
    authenticate,
    requireAdmin,
    validateParams(eventIdParamsSchema),
    validate(addSeatsSchema),
    controller.addSeats,
  );
  return router;
}
