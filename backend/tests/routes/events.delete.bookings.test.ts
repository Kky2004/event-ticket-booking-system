import request from 'supertest';
import type { Express } from 'express';
import type { Booking, Event, PrismaClient, User } from '../../src/generated/prisma/client';
import { BookingStatus, Role } from '../../src/generated/prisma/enums';
import { PrismaEventRepository } from '../../src/repositories/prismaEvent.repository';
import { createTestApp } from '../helpers/app';
import { bearerTokenFor } from '../helpers/auth';
import { createTestPrismaClient, resetDb } from '../helpers/db';
import { makeBooking, makeEvent, makeUser } from '../helpers/factories';

const eventHasBookings = {
  error: {
    code: 'EVENT_HAS_BOOKINGS',
    message: 'This event has bookings and cannot be deleted',
  },
};

describe('DELETE /api/events/:id for an event with bookings', () => {
  let prisma: PrismaClient;
  let app: Express;
  let user: User;
  let event: Event;

  beforeAll(() => {
    prisma = createTestPrismaClient();
    app = createTestApp(prisma);
  });

  beforeEach(async () => {
    await resetDb(prisma);
    user = await makeUser(prisma);
    event = await makeEvent(prisma, { eventCode: 'ROCK-2027' });
  });

  afterAll(async () => {
    await prisma.$disconnect();
  });

  function deleteEvent(id: string, target: Express = app) {
    return request(target)
      .delete(`/api/events/${id}`)
      .set('Authorization', bearerTokenFor(Role.ADMIN));
  }

  /** The event row and its booking rows are exactly as before the request. */
  async function expectNothingDeleted(bookings: Booking[]) {
    expect(await prisma.event.findUnique({ where: { id: event.id } })).toEqual(event);
    expect(
      await prisma.booking.findMany({ where: { eventId: event.id }, orderBy: { id: 'asc' } }),
    ).toEqual([...bookings].sort((a, b) => (a.id < b.id ? -1 : 1)));
  }

  it('returns 409 EVENT_HAS_BOOKINGS for an event with a confirmed booking', async () => {
    const booking = await makeBooking(prisma, user, event);

    const response = await deleteEvent(event.id);

    expect(response.status).toBe(409);
    expect(response.body).toEqual(eventHasBookings);
    await expectNothingDeleted([booking]);
  });

  it('returns 409 EVENT_HAS_BOOKINGS for an event with only a cancelled booking', async () => {
    const booking = await makeBooking(prisma, user, event, {
      status: BookingStatus.CANCELLED,
      cancelledAt: new Date('2026-12-02T08:00:00.000Z'),
    });

    const response = await deleteEvent(event.id);

    expect(response.status).toBe(409);
    expect(response.body).toEqual(eventHasBookings);
    await expectNothingDeleted([booking]);
  });

  it('reveals no booking details or counts', async () => {
    await makeBooking(prisma, user, event, { tickets: 3 });
    await makeBooking(prisma, user, event, { tickets: 2 });

    const response = await deleteEvent(event.id);

    expect(response.status).toBe(409);
    expect(JSON.stringify(response.body)).not.toMatch(/\d/);
    expect(JSON.stringify(response.body)).not.toContain(user.id);
  });

  it('still deletes an event without bookings (204) while another event has bookings', async () => {
    await makeBooking(prisma, user, event);
    const empty = await makeEvent(prisma, { eventCode: 'EMPTY-2027' });

    const response = await deleteEvent(empty.id);

    expect(response.status).toBe(204);
    expect(await prisma.event.findUnique({ where: { id: empty.id } })).toBeNull();
    expect(await prisma.event.findUnique({ where: { id: event.id } })).toEqual(event);
  });

  it('returns 409 when a booking is created after the existence check but before the delete', async () => {
    const events = new PrismaEventRepository(prisma);
    const readEvent = events.findById.bind(events);
    let lateBooking: Booking | undefined;
    jest.spyOn(events, 'findById').mockImplementationOnce(async (id) => {
      const snapshot = await readEvent(id);
      lateBooking = await makeBooking(prisma, user, event);
      return snapshot;
    });
    const racingApp = createTestApp(prisma, { events });

    const response = await deleteEvent(event.id, racingApp);

    expect(response.status).toBe(409);
    expect(response.body).toEqual(eventHasBookings);
    expect(lateBooking).toBeDefined();
    await expectNothingDeleted(lateBooking === undefined ? [] : [lateBooking]);
  });
});
