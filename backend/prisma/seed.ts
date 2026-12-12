/**
 * Development seed: one admin account and a few upcoming sample events.
 *
 * Run with `npx prisma db seed` (or `npm run db:seed`) against the database in `.env`.
 * The admin credentials are public (README), so the script refuses to run when
 * NODE_ENV=production. Safe to run more than once: rows are upserted by email / eventCode.
 */
import 'dotenv/config';
import { loadConfig } from '../src/config/env';
import { Category, Prisma, Role } from '../src/generated/prisma/client';
import { createPrismaClient } from '../src/lib/prisma';
import { BcryptPasswordHasher } from '../src/services/security/bcryptPasswordHasher';

/** Documented dev-only admin login (see README). Never use these outside local development. */
const ADMIN_EMAIL = 'admin@example.com';
const ADMIN_PASSWORD = 'Admin@12345';
const ADMIN_NAME = 'Admin';

const DAY_MS = 24 * 60 * 60 * 1000;

/** A sample event; dateTime is given as days from now so the events stay upcoming. */
interface SampleEvent {
  eventCode: string;
  name: string;
  venue: string;
  category: Category;
  daysFromNow: number;
  hourUtc: number;
  ticketPrice: string;
  seatsAvailable: number;
}

const SAMPLE_EVENTS: readonly SampleEvent[] = [
  {
    eventCode: 'ROCK-2027',
    name: 'Rock Night Live',
    venue: 'Jawaharlal Nehru Stadium, Delhi',
    category: Category.CONCERT,
    daysFromNow: 14,
    hourUtc: 14,
    ticketPrice: '1499.00',
    seatsAvailable: 500,
  },
  {
    eventCode: 'DEVCONF-2027',
    name: 'DevConf India',
    venue: 'Bangalore International Exhibition Centre',
    category: Category.CONFERENCE,
    daysFromNow: 30,
    hourUtc: 4,
    ticketPrice: '2999.00',
    seatsAvailable: 300,
  },
  {
    eventCode: 'CRICKET-FINAL',
    name: 'City Cricket League Final',
    venue: 'Wankhede Stadium, Mumbai',
    category: Category.SPORTS,
    daysFromNow: 45,
    hourUtc: 13,
    ticketPrice: '799.50',
    seatsAvailable: 1000,
  },
  {
    eventCode: 'HAMLET-2027',
    name: 'Hamlet',
    venue: 'Prithvi Theatre, Mumbai',
    category: Category.THEATRE,
    daysFromNow: 21,
    hourUtc: 13,
    ticketPrice: '650.00',
    seatsAvailable: 120,
  },
  {
    eventCode: 'JAZZ-EVE',
    name: 'Jazz Evening',
    venue: 'Blue Frog, Pune',
    category: Category.CONCERT,
    daysFromNow: 60,
    hourUtc: 14,
    ticketPrice: '999.99',
    seatsAvailable: 2,
  },
];

/**
 * The event's start: `daysFromNow` days after today (UTC) at `hourUtc`:00 UTC.
 *
 * @param now - The current time.
 * @param sample - The sample event.
 * @returns The start time.
 */
function startOf(now: Date, sample: SampleEvent): Date {
  const day = new Date(now.getTime() + sample.daysFromNow * DAY_MS);
  day.setUTCHours(sample.hourUtc, 0, 0, 0);
  return day;
}

/**
 * Seeds the admin and the sample events.
 *
 * @throws {Error} If NODE_ENV is production, or the config / database is unusable.
 */
async function main(): Promise<void> {
  if (process.env.NODE_ENV === 'production') {
    throw new Error('Refusing to seed: NODE_ENV=production (the seed admin password is public)');
  }
  const config = loadConfig(process.env);
  const prisma = createPrismaClient(config.databaseUrl);
  try {
    const passwordHash = await new BcryptPasswordHasher(config.bcryptRounds).hash(ADMIN_PASSWORD);
    // An existing account with this email is made ADMIN with the documented password.
    await prisma.user.upsert({
      where: { email: ADMIN_EMAIL },
      create: { email: ADMIN_EMAIL, name: ADMIN_NAME, passwordHash, role: Role.ADMIN },
      update: { passwordHash, role: Role.ADMIN },
    });
    console.log(`Admin ready: ${ADMIN_EMAIL}`);

    const now = new Date();
    for (const sample of SAMPLE_EVENTS) {
      const data = {
        name: sample.name,
        venue: sample.venue,
        category: sample.category,
        dateTime: startOf(now, sample),
        ticketPrice: new Prisma.Decimal(sample.ticketPrice),
      };
      // Existing events keep their seat count (it may reflect bookings); the rest is refreshed.
      await prisma.event.upsert({
        where: { eventCode: sample.eventCode },
        create: { eventCode: sample.eventCode, seatsAvailable: sample.seatsAvailable, ...data },
        update: data,
      });
    }
    console.log(`Sample events ready: ${String(SAMPLE_EVENTS.length)}`);
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
