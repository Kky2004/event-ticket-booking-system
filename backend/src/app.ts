import express from 'express';
import type { Express } from 'express';
import { createAuthController } from './controllers/auth.controller';
import { createBookingController } from './controllers/booking.controller';
import { createEventController } from './controllers/event.controller';
import { createAuthenticate } from './middleware/authenticate';
import { createErrorHandler } from './middleware/errorHandler';
import { notFoundHandler } from './middleware/notFound';
import type { Clock } from './lib/clock';
import type { BookingRepository } from './repositories/booking.repository';
import type { EventRepository } from './repositories/event.repository';
import type { UserRepository } from './repositories/user.repository';
import { createAuthRouter } from './routes/auth.routes';
import { createBookingRouter } from './routes/booking.routes';
import { createEventRouter } from './routes/event.routes';
import { createHealthRouter } from './routes/health.routes';
import { AuthService } from './services/auth.service';
import { BookingService } from './services/booking.service';
import { EventService } from './services/event.service';
import type { PasswordHasher } from './services/security/passwordHasher';
import type { TokenService } from './services/security/tokenService';

/** Adapters the app needs; built by server.ts (or by tests). */
export interface AppDeps {
  users: UserRepository;
  passwordHasher: PasswordHasher;
  tokenService: TokenService;
  events: EventRepository;
  bookings: BookingRepository;
  clock: Clock;
}

/**
 * Builds the Express application without starting a server, so tests can drive it
 * with Supertest and `server.ts` can call `listen`.
 *
 * @param deps - The adapters to wire into services.
 * @returns The configured Express app.
 */
export function createApp(deps: AppDeps): Express {
  const authService = new AuthService(deps.users, deps.passwordHasher, deps.tokenService);
  const eventService = new EventService(deps.events, deps.clock);
  const bookingService = new BookingService(deps.bookings, deps.events, deps.clock);
  const authenticate = createAuthenticate(deps.tokenService);

  const app = express();
  app.use(express.json());

  app.use('/api', createHealthRouter());
  app.use('/api/auth', createAuthRouter(createAuthController(authService)));
  app.use('/api/events', createEventRouter(createEventController(eventService), authenticate));
  app.use('/api', createBookingRouter(createBookingController(bookingService), authenticate));

  app.use(notFoundHandler);
  app.use(
    createErrorHandler({
      logError: (error) => {
        console.error(error);
      },
    }),
  );
  return app;
}
