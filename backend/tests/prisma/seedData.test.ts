import request from 'supertest';
import type { Express } from 'express';
import bcrypt from 'bcryptjs';
import { describeSeedResult, seedDatabase } from '../../prisma/seedData';
import { loadConfig } from '../../src/config/env';
import { Prisma, type PrismaClient } from '../../src/generated/prisma/client';
import { Category, Role } from '../../src/generated/prisma/enums';
import { createTestApp } from '../helpers/app';
import { createTestPrismaClient, resetDb } from '../helpers/db';

/** The documented dev-only admin login (README). Pinned here on purpose. */
const ADMIN_EMAIL = 'admin@example.com';
const ADMIN_PASSWORD = 'Admin@12345';

const NOW = new Date('2027-03-01T12:00:00.000Z');
const LATER = new Date('2027-05-01T12:00:00.000Z');

describe('seedDatabase', () => {
  const { bcryptRounds } = loadConfig(process.env);
  let prisma: PrismaClient;
  let app: Express;

  beforeAll(() => {
    prisma = createTestPrismaClient();
    app = createTestApp(prisma);
  });

  beforeEach(async () => {
    await resetDb(prisma);
  });

  afterAll(async () => {
    await prisma.$disconnect();
  });

  function seed(now: Date = NOW) {
    return seedDatabase(prisma, { now, bcryptRounds });
  }

  function login(email: string, password: string) {
    return request(app).post('/api/auth/login').send({ email, password });
  }

  /** Every event row, in a stable order, with the fields the seed could change. */
  async function eventSnapshot() {
    const events = await prisma.event.findMany({ orderBy: { eventCode: 'asc' } });
    return events.map((event) => ({
      id: event.id,
      eventCode: event.eventCode,
      name: event.name,
      venue: event.venue,
      category: event.category,
      dateTime: event.dateTime.toISOString(),
      ticketPrice: event.ticketPrice.toFixed(2),
      seatsAvailable: event.seatsAvailable,
      updatedAt: event.updatedAt.toISOString(),
    }));
  }

  describe('admin account', () => {
    it('creates admin@example.com with role ADMIN and a bcrypt hash, not the password', async () => {
      await seed();

      const users = await prisma.user.findMany();
      expect(users).toHaveLength(1);
      expect(users[0]?.email).toBe(ADMIN_EMAIL);
      expect(users[0]?.role).toBe(Role.ADMIN);
      expect(users[0]?.passwordHash).not.toContain(ADMIN_PASSWORD);
      expect(await bcrypt.compare(ADMIN_PASSWORD, users[0]?.passwordHash ?? '')).toBe(true);
    });

    it('lets the documented credentials log in through the real login route as ADMIN', async () => {
      await seed();

      const response = await login(ADMIN_EMAIL, ADMIN_PASSWORD);

      expect(response.status).toBe(200);
      const body = response.body as { token?: string; user?: { email: string; role: string } };
      expect(body.token).toEqual(expect.any(String));
      expect(body.user).toMatchObject({ email: ADMIN_EMAIL, role: 'ADMIN' });
    });

    it('leaves an existing user with that email alone: same password, same role', async () => {
      const ownPassword = 'S3cure!pass';
      const registered = await request(app)
        .post('/api/auth/register')
        .send({ email: ADMIN_EMAIL, name: 'Someone Else', password: ownPassword });
      expect(registered.status).toBe(201);
      const before = await prisma.user.findUniqueOrThrow({ where: { email: ADMIN_EMAIL } });

      const result = await seed();

      const after = await prisma.user.findUniqueOrThrow({ where: { email: ADMIN_EMAIL } });
      expect(after).toEqual(before);
      expect(after.role).toBe(Role.USER);
      expect((await login(ADMIN_EMAIL, ownPassword)).status).toBe(200);
      expect((await login(ADMIN_EMAIL, ADMIN_PASSWORD)).status).toBe(401);
      expect(result.adminCreated).toBe(false);
    });

    it('reports clearly when the existing account was left alone', async () => {
      await seed();
      const second = await seed();

      const lines = describeSeedResult(second);

      expect(lines.join('\n')).toMatch(/admin@example\.com already exists.*left unchanged/i);
    });

    it('reports when the admin was created', async () => {
      const result = await seed();

      expect(result.adminCreated).toBe(true);
      expect(describeSeedResult(result).join('\n')).toMatch(/created admin.*admin@example\.com/i);
    });
  });

  describe('sample events', () => {
    it('creates only upcoming events for the given now, covering all four categories', async () => {
      await seed();

      const events = await prisma.event.findMany();
      expect(events.length).toBeGreaterThanOrEqual(4);
      for (const event of events) {
        expect(event.dateTime.getTime()).toBeGreaterThan(NOW.getTime());
        expect(event.seatsAvailable).toBeGreaterThanOrEqual(1);
        expect(event.ticketPrice.greaterThan(0)).toBe(true);
      }
      expect(new Set(events.map((event) => event.category))).toEqual(
        new Set([Category.CONCERT, Category.CONFERENCE, Category.SPORTS, Category.THEATRE]),
      );
    });

    it('uses unique, upper-case event codes (as the API stores them)', async () => {
      await seed();

      const codes = (await prisma.event.findMany()).map((event) => event.eventCode);
      expect(new Set(codes).size).toBe(codes.length);
      for (const code of codes) {
        expect(code).toBe(code.trim().toUpperCase());
      }
    });

    it('reports how many events were created and skipped', async () => {
      const first = await seed();
      const second = await seed();

      expect(first.eventsCreated.length).toBeGreaterThanOrEqual(4);
      expect(first.eventsSkipped).toEqual([]);
      expect(second.eventsCreated).toEqual([]);
      expect([...second.eventsSkipped].sort()).toEqual([...first.eventsCreated].sort());
    });
  });

  describe('running twice', () => {
    it('leaves one admin and exactly the same events with the same seats', async () => {
      await seed(NOW);
      const usersBefore = await prisma.user.findMany();
      const eventsBefore = await eventSnapshot();

      await seed(LATER);

      expect(await prisma.user.findMany()).toEqual(usersBefore);
      expect(await prisma.user.count({ where: { email: ADMIN_EMAIL } })).toBe(1);
      expect(await eventSnapshot()).toEqual(eventsBefore);
    });

    it('does not overwrite an event whose data was changed after seeding', async () => {
      await seed(NOW);
      const [target] = await prisma.event.findMany({ orderBy: { eventCode: 'asc' }, take: 1 });
      if (target === undefined) {
        throw new Error('the seed created no events');
      }
      await prisma.event.update({
        where: { id: target.id },
        data: {
          name: 'Renamed by an admin',
          venue: 'Another venue',
          dateTime: new Date('2028-01-01T00:00:00.000Z'),
          ticketPrice: new Prisma.Decimal('1.23'),
          seatsAvailable: 7,
        },
      });
      const changed = await eventSnapshot();

      await seed(LATER);

      expect(await eventSnapshot()).toEqual(changed);
    });

    it('recreates a sample event that was deleted, without touching the others', async () => {
      await seed(NOW);
      const [deleted] = await prisma.event.findMany({ orderBy: { eventCode: 'asc' }, take: 1 });
      if (deleted === undefined) {
        throw new Error('the seed created no events');
      }
      await prisma.event.delete({ where: { id: deleted.id } });
      const others = await eventSnapshot();

      const result = await seed(NOW);

      expect(result.eventsCreated).toEqual([deleted.eventCode]);
      const after = await eventSnapshot();
      expect(after.filter((event) => event.eventCode !== deleted.eventCode)).toEqual(others);
    });
  });
});
