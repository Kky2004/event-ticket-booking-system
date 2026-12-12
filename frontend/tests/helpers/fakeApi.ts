import { vi } from 'vitest';
import type { Mock } from 'vitest';
import type { Api } from '../../src/api/api';
import type { AuthApi } from '../../src/api/authApi';
import type { BookingsApi } from '../../src/api/bookingsApi';
import type { EventsApi } from '../../src/api/eventsApi';

/** Every Api method as a vitest mock with the real signature. */
export interface FakeApi extends Api {
  auth: { [K in keyof AuthApi]: Mock<AuthApi[K]> };
  events: { [K in keyof EventsApi]: Mock<EventsApi[K]> };
  bookings: { [K in keyof BookingsApi]: Mock<BookingsApi[K]> };
}

function unexpected(name: string) {
  return () => Promise.reject(new Error(`Unexpected call to ${name}; stub it in the test`));
}

/**
 * A hand-written fake Api: each method is a vi.fn that rejects until a test stubs it, so an
 * unplanned request fails loudly.
 *
 * @returns The fake Api.
 */
export function createFakeApi(): FakeApi {
  return {
    auth: {
      register: vi.fn<AuthApi['register']>(unexpected('auth.register')),
      login: vi.fn<AuthApi['login']>(unexpected('auth.login')),
    },
    events: {
      search: vi.fn<EventsApi['search']>(unexpected('events.search')),
      create: vi.fn<EventsApi['create']>(unexpected('events.create')),
      update: vi.fn<EventsApi['update']>(unexpected('events.update')),
      remove: vi.fn<EventsApi['remove']>(unexpected('events.remove')),
      addSeats: vi.fn<EventsApi['addSeats']>(unexpected('events.addSeats')),
    },
    bookings: {
      book: vi.fn<BookingsApi['book']>(unexpected('bookings.book')),
      listMine: vi.fn<BookingsApi['listMine']>(unexpected('bookings.listMine')),
      cancel: vi.fn<BookingsApi['cancel']>(unexpected('bookings.cancel')),
    },
  };
}
