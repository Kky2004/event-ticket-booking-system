import { describe, expect, it } from 'vitest';
import { createBookingsApi } from '../../src/api/bookingsApi';
import type { Booking } from '../../src/api/types';
import { httpWith } from '../helpers/apiHarness';
import { makeMyBooking } from '../helpers/factories';

const EVENT_ID = '1523ce90-7d60-4be7-9094-506354be2e21';
const BOOKING_ID = '6ce1b0a1-91e1-4d33-976e-cca447fa0488';

const booking: Booking = {
  id: BOOKING_ID,
  userId: 'a5ff04a4-2d19-4aa2-abf5-2d6c76c269a0',
  eventId: EVENT_ID,
  tickets: 3,
  totalPrice: 59.97,
  status: 'CONFIRMED',
  bookedAt: '2026-12-12T13:51:14.957Z',
  cancelledAt: null,
};

describe('bookingsApi', () => {
  describe('book', () => {
    it('POSTs { tickets } to /api/events/:id/book and returns the booking', async () => {
      const { http, requests } = httpWith({ status: 201, data: { booking } });

      const result = await createBookingsApi(http).book(EVENT_ID, 3);

      expect(requests[0]).toMatchObject({
        method: 'POST',
        fullUrl: `/api/events/${EVENT_ID}/book`,
        body: { tickets: 3 },
      });
      expect(result).toEqual(booking);
    });

    it('rejects with INSUFFICIENT_SEATS and its details', async () => {
      const { http } = httpWith({
        status: 400,
        data: {
          error: {
            code: 'INSUFFICIENT_SEATS',
            message: 'Not enough seats available for this booking',
            details: [{ path: 'tickets', message: 'Not enough seats available for this booking' }],
          },
        },
      });

      await expect(createBookingsApi(http).book(EVENT_ID, 99)).rejects.toMatchObject({
        status: 400,
        code: 'INSUFFICIENT_SEATS',
        details: [{ path: 'tickets', message: 'Not enough seats available for this booking' }],
      });
    });
  });

  describe('listMine', () => {
    it('GETs /api/bookings/me and returns the bookings', async () => {
      const bookings = [
        makeMyBooking(),
        makeMyBooking({ id: 'b2', status: 'CANCELLED', cancelledAt: '2026-12-11T10:00:00.000Z' }),
      ];
      const { http, requests } = httpWith({ status: 200, data: { bookings } });

      const result = await createBookingsApi(http).listMine();

      expect(requests[0]).toMatchObject({ method: 'GET', fullUrl: '/api/bookings/me' });
      expect(result).toEqual(bookings);
    });
  });

  describe('cancel', () => {
    it('POSTs to /api/bookings/:id/cancel with no body and returns the booking', async () => {
      const cancelled: Booking = {
        ...booking,
        status: 'CANCELLED',
        cancelledAt: '2026-12-12T14:00:00.000Z',
      };
      const { http, requests } = httpWith({ status: 200, data: { booking: cancelled } });

      const result = await createBookingsApi(http).cancel(BOOKING_ID);

      expect(requests[0]).toMatchObject({
        method: 'POST',
        fullUrl: `/api/bookings/${BOOKING_ID}/cancel`,
      });
      expect(requests[0]?.body).toBeUndefined();
      expect(result).toEqual(cancelled);
    });

    it('rejects with BOOKING_ALREADY_CANCELLED', async () => {
      const { http } = httpWith({
        status: 409,
        data: {
          error: {
            code: 'BOOKING_ALREADY_CANCELLED',
            message: 'This booking is already cancelled',
          },
        },
      });

      await expect(createBookingsApi(http).cancel(BOOKING_ID)).rejects.toMatchObject({
        code: 'BOOKING_ALREADY_CANCELLED',
      });
    });
  });

  it('encodes ids in the path', async () => {
    const { http, requests } = httpWith({ status: 200, data: { booking } });
    const api = createBookingsApi(http);

    await api.book('a/b?c', 1);
    await api.cancel('d/e#f');

    expect(requests.map((request) => request.fullUrl)).toEqual([
      '/api/events/a%2Fb%3Fc/book',
      '/api/bookings/d%2Fe%23f/cancel',
    ]);
  });
});
