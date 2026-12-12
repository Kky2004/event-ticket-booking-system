import type { Express } from 'express';
import { createApp, type AppDeps } from '../../src/app';
import { loadConfig } from '../../src/config/env';
import type { PrismaClient } from '../../src/generated/prisma/client';
import { systemClock } from '../../src/lib/clock';
import { PrismaBookingRepository } from '../../src/repositories/prismaBooking.repository';
import { PrismaEventRepository } from '../../src/repositories/prismaEvent.repository';
import { PrismaUserRepository } from '../../src/repositories/prismaUser.repository';
import { BcryptPasswordHasher } from '../../src/services/security/bcryptPasswordHasher';
import { JwtTokenService } from '../../src/services/security/tokenService';
import { FakePasswordHasher } from './fakes/fakePasswordHasher';
import { FakeTokenService } from './fakes/fakeTokenService';
import { InMemoryBookingRepository } from './fakes/inMemoryBookingRepository';
import { InMemoryEventRepository } from './fakes/inMemoryEventRepository';
import { InMemoryUserRepository } from './fakes/inMemoryUserRepository';

/**
 * Builds the app with real adapters against the test database, as in production.
 *
 * @param prisma - Client connected to the test database.
 * @param overrides - Adapters to replace, e.g. a decorated repository for race tests.
 * @returns The Express app.
 */
export function createTestApp(prisma: PrismaClient, overrides: Partial<AppDeps> = {}): Express {
  const config = loadConfig(process.env);
  return createApp({
    users: new PrismaUserRepository(prisma),
    passwordHasher: new BcryptPasswordHasher(config.bcryptRounds),
    tokenService: new JwtTokenService(config.jwtSecret, config.jwtExpiresIn, systemClock),
    events: new PrismaEventRepository(prisma),
    bookings: new PrismaBookingRepository(prisma),
    clock: systemClock,
    ...overrides,
  });
}

/**
 * Builds the app with in-memory fakes, for route tests that need no database.
 *
 * @returns The Express app.
 */
export function createFakeApp(): Express {
  const events = new InMemoryEventRepository();
  return createApp({
    users: new InMemoryUserRepository(),
    passwordHasher: new FakePasswordHasher(),
    tokenService: new FakeTokenService(),
    events,
    bookings: new InMemoryBookingRepository(events),
    clock: systemClock,
  });
}
