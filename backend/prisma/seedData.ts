/**
 * Development seed data and logic: one admin account and a few upcoming sample events.
 * The entry point is prisma/seed.ts; this module never reads the environment.
 */
import { Category, Prisma, Role, type PrismaClient } from '../src/generated/prisma/client';
import { BcryptPasswordHasher } from '../src/services/security/bcryptPasswordHasher';

/** Documented dev-only admin login (see README). Never use these outside local development. */
export const SEED_ADMIN_EMAIL = 'admin@example.com';
export const SEED_ADMIN_PASSWORD = 'Admin@12345';
const SEED_ADMIN_NAME = 'Admin';

const DEFAULT_BCRYPT_ROUNDS = 10;
const DAY_MS = 24 * 60 * 60 * 1000;

/** Options for seedDatabase. */
export interface SeedOptions {
  /** The current time; sample event dates are counted from it, so they are upcoming. */
  now: Date;
  /** bcrypt cost factor for the admin's password hash (BCRYPT_ROUNDS); 10 by default. */
  bcryptRounds?: number;
}

/** What seedDatabase did. */
export interface SeedResult {
  /** True if the admin account was created; false if a user with that email already existed. */
  adminCreated: boolean;
  /** Codes of the sample events created by this run. */
  eventsCreated: string[];
  /** Codes of the sample events that already existed and were left unchanged. */
  eventsSkipped: string[];
}

/** A sample event; its start is `daysFromNow` days after now, at `hourUtc`:00 UTC. */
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
 * Seeds the admin account and the sample events, creating only what is missing. An existing
 * user with the admin email is left completely unchanged (no role change, no password reset),
 * and existing events (matched by eventCode) are never updated, so the seed is safe to rerun.
 *
 * @param prisma - Client connected to the database to seed.
 * @param options - The current time and the bcrypt cost factor.
 * @returns What was created and what was left unchanged.
 */
export async function seedDatabase(
  prisma: PrismaClient,
  options: SeedOptions,
): Promise<SeedResult> {
  const adminCreated = await createAdminIfMissing(
    prisma,
    options.bcryptRounds ?? DEFAULT_BCRYPT_ROUNDS,
  );
  const eventsCreated: string[] = [];
  const eventsSkipped: string[] = [];
  for (const sample of SAMPLE_EVENTS) {
    const created = await createEventIfMissing(prisma, sample, options.now);
    (created ? eventsCreated : eventsSkipped).push(sample.eventCode);
  }
  return { adminCreated, eventsCreated, eventsSkipped };
}

/**
 * Human-readable log lines for a seed run.
 *
 * @param result - What seedDatabase did.
 * @returns One line about the admin account and one about the sample events.
 */
export function describeSeedResult(result: SeedResult): string[] {
  const adminLine = result.adminCreated
    ? `Created admin account ${SEED_ADMIN_EMAIL} (role ADMIN).`
    : `A user with email ${SEED_ADMIN_EMAIL} already exists: left unchanged (role and password not touched).`;
  const eventsLine =
    `Sample events: ${String(result.eventsCreated.length)} created, ` +
    `${String(result.eventsSkipped.length)} already existed and were left unchanged.`;
  return [adminLine, eventsLine];
}

/** Creates the admin unless a user has its email; true if it was created. */
async function createAdminIfMissing(prisma: PrismaClient, bcryptRounds: number): Promise<boolean> {
  const existing = await prisma.user.findUnique({ where: { email: SEED_ADMIN_EMAIL } });
  if (existing !== null) {
    return false;
  }
  const passwordHash = await new BcryptPasswordHasher(bcryptRounds).hash(SEED_ADMIN_PASSWORD);
  // createMany + skipDuplicates: a user registered between the check and here is not touched.
  const { count } = await prisma.user.createMany({
    data: [{ email: SEED_ADMIN_EMAIL, name: SEED_ADMIN_NAME, passwordHash, role: Role.ADMIN }],
    skipDuplicates: true,
  });
  return count === 1;
}

/** Creates the sample event unless its eventCode exists; true if it was created. */
async function createEventIfMissing(
  prisma: PrismaClient,
  sample: SampleEvent,
  now: Date,
): Promise<boolean> {
  const { count } = await prisma.event.createMany({
    data: [
      {
        eventCode: sample.eventCode,
        name: sample.name,
        venue: sample.venue,
        category: sample.category,
        dateTime: startOf(now, sample),
        ticketPrice: new Prisma.Decimal(sample.ticketPrice),
        seatsAvailable: sample.seatsAvailable,
      },
    ],
    skipDuplicates: true,
  });
  return count === 1;
}

/** The sample's start: `daysFromNow` days after now, at `hourUtc`:00 UTC on that day. */
function startOf(now: Date, sample: SampleEvent): Date {
  const start = new Date(now.getTime() + sample.daysFromNow * DAY_MS);
  start.setUTCHours(sample.hourUtc, 0, 0, 0);
  return start;
}
