import { Router } from 'express';
import type { EventController } from '../controllers/event.controller';
import { validate } from '../middleware/validate';
import { createEventSchema } from '../validators/event.schemas';

/**
 * Creates the events router (`POST /`).
 *
 * @param controller - Event HTTP handlers.
 * @returns The router, to be mounted at `/api/events`.
 */
export function createEventRouter(controller: EventController): Router {
  const router = Router();
  router.post('/', validate(createEventSchema), controller.create);
  return router;
}
