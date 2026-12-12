import type { RequestHandler } from 'express';
import type { Event } from '../generated/prisma/client';
import type { CreateEventInput, EventService } from '../services/event.service';

/** HTTP handlers for events. */
export interface EventController {
  create: RequestHandler;
  listUpcoming: RequestHandler;
}

/** An event as exposed by the API: ticketPrice is a JSON number instead of a Decimal string. */
export type EventResponse = Omit<Event, 'ticketPrice'> & { ticketPrice: number };

/**
 * Converts a stored event to its API shape.
 *
 * @param event - The stored event.
 * @returns The event with ticketPrice as a number (exact for Decimal(10,2) values).
 */
export function toEventResponse(event: Event): EventResponse {
  return { ...event, ticketPrice: event.ticketPrice.toNumber() };
}

/**
 * Creates the event controller. Request bodies have already been checked (and parsed)
 * by the validate(...) middleware in the router.
 *
 * @param eventService - Event management use cases.
 * @returns Express handlers for the event routes.
 */
export function createEventController(eventService: EventService): EventController {
  return {
    create: async (req, res) => {
      const event = await eventService.create(req.body as CreateEventInput);
      res.status(201).json({ event: toEventResponse(event) });
    },
    listUpcoming: async (_req, res) => {
      const events = await eventService.listUpcoming();
      res.status(200).json({ events: events.map(toEventResponse) });
    },
  };
}
