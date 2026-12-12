import type { RequestHandler } from 'express';
import type { Event } from '../generated/prisma/client';
import type { CreateEventInput, EventService, UpdateEventInput } from '../services/event.service';
import type { AddSeatsBody, SearchEventsQuery } from '../validators/event.schemas';

/** HTTP handlers for events. */
export interface EventController {
  create: RequestHandler;
  listUpcoming: RequestHandler;
  search: RequestHandler;
  update: RequestHandler<{ id: string }>;
  delete: RequestHandler<{ id: string }>;
  addSeats: RequestHandler<{ id: string }>;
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
 * by the validate(...) middleware in the router, and the search query by validateQuery(...),
 * which leaves it in `res.locals.query`.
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
    search: async (_req, res) => {
      const events = await eventService.search(res.locals.query as SearchEventsQuery);
      res.status(200).json({ events: events.map(toEventResponse) });
    },
    update: async (req, res) => {
      const event = await eventService.update(req.params.id, req.body as UpdateEventInput);
      res.status(200).json({ event: toEventResponse(event) });
    },
    delete: async (req, res) => {
      await eventService.delete(req.params.id);
      res.status(204).end();
    },
    addSeats: async (req, res) => {
      const { seats } = req.body as AddSeatsBody;
      const event = await eventService.addSeats(req.params.id, seats);
      res.status(200).json({ event: toEventResponse(event) });
    },
  };
}
