import 'dotenv/config';
import { createApp } from './app';
import { loadConfig } from './config/env';
import { systemClock } from './lib/clock';
import { createPrismaClient } from './lib/prisma';
import { PrismaBookingRepository } from './repositories/prismaBooking.repository';
import { PrismaEventRepository } from './repositories/prismaEvent.repository';
import { PrismaUserRepository } from './repositories/prismaUser.repository';
import { BcryptPasswordHasher } from './services/security/bcryptPasswordHasher';
import { JwtTokenService } from './services/security/tokenService';

// Composition root: the only place that builds the Prisma client and real adapters.
const config = loadConfig(process.env);
const prisma = createPrismaClient(config.databaseUrl);

const app = createApp({
  users: new PrismaUserRepository(prisma),
  passwordHasher: new BcryptPasswordHasher(config.bcryptRounds),
  tokenService: new JwtTokenService(config.jwtSecret, config.jwtExpiresIn, systemClock),
  events: new PrismaEventRepository(prisma),
  bookings: new PrismaBookingRepository(prisma),
  clock: systemClock,
});

const server = app.listen(config.port, () => {
  console.log(`API listening on http://localhost:${String(config.port)}`);
});

function shutdown(): void {
  server.close(() => {
    void prisma.$disconnect();
  });
}
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
