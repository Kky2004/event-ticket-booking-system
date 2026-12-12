# Backend plan — Event Ticket Booking System (TDD kata)

## Context
The repo holds only `CLAUDE.md` (no git yet, no code). This plan fixes the backend folder layout, the Prisma schema, and an ordered list of small RED → GREEN → (REFACTOR) cycles, so that implementation can proceed one approved commit at a time as CLAUDE.md requires. Frontend is out of scope here.

## Revisions agreed with user
- Pin Prisma **7.10.1** exactly (npm `latest` is `8.0.0-rc.43`, a release candidate; 7.10.1 is the newest stable) for `prisma`, `@prisma/client`, `@prisma/adapter-pg`, installed with `--save-exact`. Follow the Prisma 7 docs: DB URL in `prisma.config.ts` (`datasource.url = env("DATABASE_URL")`, `import "dotenv/config"`), schema `datasource` has only `provider`, generator `prisma-client` with required `output` (`src/generated/prisma`, git-ignored) and `moduleFormat = "cjs"` so ts-jest can stay CommonJS; `PrismaClient` built with `new PrismaPg({ connectionString })`; seed via `migrations.seed: "tsx prisma/seed.ts"`, run explicitly with `npx prisma db seed`. Node 24.12 / TS ≥ 5.4 satisfy minimums.
- Money math with `Prisma.Decimal` only (no JS float multiplication); cycle 32 includes `19.99 × 3 = 59.97`.
- Delete-event-with-bookings moves to cycle 44a (after cancel), removed from section 3.
- Seed creates a documented admin user (`admin@example.com` / `Admin@12345`, dev-only); README lists the credentials.
- Stop for approval after each **completed cycle** (RED + GREEN [+ refactor] commits), not after every commit.
- Commit trailer exactly as CLAUDE.md, no other co-author line.
- On approval: copy this plan to `PLAN.md` at the repo root (uncommitted at first), then start cycle 0.1. Commit `PLAN.md` as a `docs:` commit right after the `chore:` setup commits (0.1, 0.2).
- If any Prisma 7 config step fails, consult the official Prisma 7 docs — no guessing.

## Key design decisions
- **Composition root:** `createApp(deps)` in `src/app.ts` wires repositories → services → controllers; `server.ts` only calls `listen`. Services take repository interfaces in their constructor (DIP), so service unit tests use hand-written fakes / jest mocks, while route integration tests hit the real Postgres test DB via Supertest.
- **Test DB:** `.env.test` → `DATABASE_URL=postgresql://.../ticketing_test`. Jest `globalSetup` runs the non-destructive `prisma migrate deploy` (Prisma 7 blocks AI-run `migrate reset` without explicit user consent); a `tests/helpers/db.ts` `resetDb()` truncates all tables in `beforeEach`. Jest runs with `--runInBand`.
- **Clock:** a `Clock` interface (`now(): Date`) injected into services, so "past event" / "event started" rules are deterministic in unit tests.
- **Errors:** `AppError(status, code, message)` + subclasses (`ValidationError` 400, `UnauthorizedError` 401, `ForbiddenError` 403, `NotFoundError` 404, `ConflictError` 409); one error middleware emits `{ "error": { "code", "message" } }`. Zod failures → 400 `VALIDATION_ERROR`; unknown errors → 500 `INTERNAL_ERROR`.
- **Seat safety:** booking does `event.updateMany({ where: { id, seatsAvailable: { gte: tickets } }, data: { seatsAvailable: { decrement: tickets } } })` inside `prisma.$transaction`; `count === 0` → 400 and the booking insert never happens. Cancel increments seats and flips status in the same transaction.
- **Money:** `ticketPrice` / `totalPrice` are `Decimal(10,2)`; serialised as numbers in JSON.
- **Assumptions (flag if wrong):** register always creates `USER` (admin comes from a seed script); create requires a future `dateTime`; `PUT` is a partial update and does **not** change `seatsAvailable` (that's `add-seats`; a sent `seatsAvailable` is stripped); a `dateTime` sent in `PUT` must be in the future, but the other fields of an event that has already started may still be edited; deleting an event that has bookings → 409 `EVENT_HAS_BOOKINGS`; `GET /api/events` and search return only upcoming events, sorted by `dateTime` asc; name/venue search is case-insensitive "contains".

## Folder structure (backend/)
```
backend/
  package.json  tsconfig.json  jest.config.ts  .env.example  .env.test.example
  prisma/
    schema.prisma
    migrations/
    seed.ts                      # admin user + sample events
  src/
    app.ts                       # createApp(deps) – no listen
    server.ts                    # loads env, createApp(), listen
    config/env.ts                # zod-validated env (DATABASE_URL, JWT_SECRET, JWT_EXPIRES_IN, BCRYPT_ROUNDS)
    lib/prisma.ts  lib/clock.ts
    errors/AppError.ts  errors/httpErrors.ts
    middleware/authenticate.ts  requireAdmin.ts  errorHandler.ts  validate.ts
    validators/auth.schemas.ts  event.schemas.ts  booking.schemas.ts
    routes/auth.routes.ts  event.routes.ts  booking.routes.ts
    controllers/auth.controller.ts  event.controller.ts  booking.controller.ts
    services/auth.service.ts  event.service.ts  booking.service.ts
    services/security/passwordHasher.ts  tokenService.ts   # bcrypt / jwt wrappers
    repositories/user.repository.ts  event.repository.ts  booking.repository.ts
    types/express.d.ts           # req.user: { id, role }
  tests/
    setup/globalSetup.ts  setup/jest.setup.ts
    helpers/db.ts  helpers/factories.ts  helpers/auth.ts   # resetDb, makeEvent, tokenFor(role)
    services/*.test.ts           # unit
    middleware/*.test.ts         # unit
    routes/*.test.ts             # integration (Supertest + test DB)
```

## Prisma schema
```prisma
generator client {
  provider     = "prisma-client"
  output       = "../src/generated/prisma"
  moduleFormat = "cjs"
}
datasource db { provider = "postgresql" }   // URL lives in prisma.config.ts (Prisma 7)

enum Role          { USER ADMIN }
enum Category      { CONCERT CONFERENCE SPORTS THEATRE }
enum BookingStatus { CONFIRMED CANCELLED }

model User {
  id           String    @id @default(uuid())
  email        String    @unique
  name         String
  passwordHash String
  role         Role      @default(USER)
  createdAt    DateTime  @default(now())
  bookings     Booking[]
}

model Event {
  id             String    @id @default(uuid())
  eventCode      String    @unique
  name           String
  venue          String
  category       Category
  dateTime       DateTime
  ticketPrice    Decimal   @db.Decimal(10, 2)
  seatsAvailable Int
  createdAt      DateTime  @default(now())
  updatedAt      DateTime  @updatedAt
  bookings       Booking[]
  @@index([dateTime])
  @@index([category])
}

model Booking {
  id          String        @id @default(uuid())
  userId      String
  eventId     String
  tickets     Int
  totalPrice  Decimal       @db.Decimal(10, 2)
  status      BookingStatus @default(CONFIRMED)
  bookedAt    DateTime      @default(now())
  cancelledAt DateTime?
  user        User          @relation(fields: [userId], references: [id])
  event       Event         @relation(fields: [eventId], references: [id], onDelete: Restrict)
  @@index([userId])
  @@index([eventId])
}
```

## TDD cycles (each = `test:` RED commit → `feat:` GREEN commit → optional `refactor:`; stop for approval after each completed cycle)
Commit trailer (per CLAUDE.md): two blank lines, then `Co-authored-by: Claude <AI@users.noreply.github.com>`.

**0. Setup** (tooling only — `chore:` commits, no behaviour)
- 0.1 `git init`, root `.gitignore`, backend `package.json`, strict `tsconfig`, Jest + ts-jest config, ESLint/Prettier.
- 0.2 Prisma 7.10.1 (pinned) + `prisma.config.ts` + schema above + first migration; `.env.example`, `.env.test.example`; test globalSetup + `resetDb`; smoke test that the CJS-generated client loads under ts-jest.

**1. App skeleton**
1. `GET /api/health` → 200 `{ status: "ok" }` (proves app/Supertest/DB wiring).
2. Unknown route → 404 `{ error: { code: "NOT_FOUND" } }`.
3. Error handler: thrown `AppError` → its status/code; unknown error → 500 `INTERNAL_ERROR` (unit).

**2. Auth**
4. AuthService.register hashes password and returns user without hash (unit, fake repo + hasher).
5. register with existing email → `ConflictError EMAIL_TAKEN` (unit).
6. `POST /api/auth/register` → 201 with user, role USER, no `passwordHash` (integration).
7. register validation: bad email / short password / missing name → 400 `VALIDATION_ERROR`.
8. register duplicate email → 409 (integration). The Prisma user repository must map Prisma `P2002` (unique violation) to the same 409 `EMAIL_TAKEN`, covering the race where two registrations pass the `findByEmail` check at once.
9. AuthService.login returns JWT with `sub` + `role` (unit).
10. login wrong password / unknown email → 401 `INVALID_CREDENTIALS` (same message for both).
11. `POST /api/auth/login` integration: 200 + token; 400 on invalid body.
12. `authenticate` middleware: no header → 401 `UNAUTHORIZED`; malformed/expired token → 401; valid → `req.user` set.
13. `requireAdmin`: USER → 403 `FORBIDDEN`; ADMIN → next().

**3. Events CRUD**
14. EventService.create persists and returns event (unit).
15. create with duplicate eventCode → `ConflictError EVENT_CODE_TAKEN` (unit).
16. `POST /api/events` admin → 201 (integration).
17. `POST /api/events` → 401 without token, 403 as USER.
18. create validation: bad category, past dateTime, price < 0, seats non-integer/negative, missing fields → 400.
    The zod schema checks shape only (types, ranges, valid ISO date); the past-dateTime 400 comes from EventService (cycle 14).
    ticketPrice must have at most 2 decimal places and be below 100,000,000 (DB column is `Decimal(10,2)`); both → 400.
19. `POST /api/events` duplicate code → 409 (integration, relies on DB unique too — map Prisma `P2002` → 409).
20. `GET /api/events` returns only upcoming, sorted by dateTime asc; 401 without token.
21. `PUT /api/events/:id` partial update → 200 (admin); 404 unknown id; 400 invalid id/body.
    Order: auth (cycle 23) → `:id` format (400) → body (400, at least one known field) → service (404 `NOT_FOUND`, past `dateTime` 400). Editing other fields of an already-started event is allowed.
22. update to another event's eventCode → 409; updating to its own code → 200.
23. `PUT` → 401 / 403 for non-admin.
24. `DELETE /api/events/:id` → 204; 404 unknown; 401/403.
    Guards are added in the same cycle (401/403 tests in RED), so DELETE is never unguarded in a commit. Order: auth → `:id` format (400) → existence (404).

**4. Search**
26. `GET /api/events/search` with no filters = upcoming list.
27. `name` and `venue` partial, case-insensitive.
28. `category` exact; invalid category → 400.
29. `from` / `to` date range (inclusive); `from > to` → 400.
30. `minPrice` / `maxPrice`; `min > max` → 400; non-numeric → 400.
31. filters combine (AND); 401 without token.

**Search query params (final, after cycles 26-31).** `GET /api/events/search`, any authenticated user (401 first, before any 400). Results are always upcoming only (`dateTime` strictly after the Clock's now), sorted by `dateTime` asc then `eventCode` asc; every given filter is ANDed; no match -> 200 `{ events: [] }`. Unknown params are ignored. Every param must be given once (repeated -> 400 "<Label> must be given only once"). Each bad param gives exactly one detail; the cross-field checks run only when both of their values parsed.

| Param | Rule | Invalid -> 400 `VALIDATION_ERROR` |
|---|---|---|
| `name`, `venue` | trimmed, 1-200 chars; case-insensitive "contains"; `%`, `_`, `\` match literally (escaped in the repository, since Prisma 7.10.1 does not) | empty / whitespace-only, over 200 chars |
| `category` | exact, uppercase `CONCERT \| CONFERENCE \| SPORTS \| THEATRE` (as on create) | lowercase, unknown, empty, padded; message lists the values |
| `from`, `to` | ISO 8601 date-time with offset (as create's `dateTime`), parsed to Date; inclusive (`gte` / `lte`); `from == to` allowed; a past `from` never returns started events | date-only, no offset, free text, empty; `from > to` -> detail on `from` |
| `minPrice`, `maxPrice` | `/^\d+(\.\d{1,2})?$/`, below 100,000,000, parsed to an exact `Prisma.Decimal`; inclusive; `0` allowed; `minPrice == maxPrice` allowed | `NaN`, `1e3`, `-5`, `+5`, `0x10`, `19.999`, empty, >= 100000000; `minPrice > maxPrice` -> detail on `minPrice` |

**5. Booking**
32. BookingService.book: creates CONFIRMED booking, `totalPrice = ticketPrice × tickets` via `Prisma.Decimal` (assert 19.99 × 3 = 59.97 exactly), decrements seats (unit, fake repo + clock).
33. tickets not an integer / < 1 → 400 `INVALID_TICKETS`.
    Final rule: tickets must be a whole number from 1 to 2147483647 (the `Int` column maximum); 0, negatives, fractions, NaN, Infinity, strings, null and undefined → 400 `INVALID_TICKETS` (a `BadRequestError`, not the generic `VALIDATION_ERROR`) with one detail on `tickets`. The check runs in `BookingService.book` **before the event lookup**, so an invalid count for an unknown event gets 400, not 404; on rejection the repository's `book()` is never called and seats are unchanged.
34. tickets > seatsAvailable → 400 `INSUFFICIENT_SEATS`, seats unchanged (integration asserts DB).
    Done as unit tests only (fake repos + fixed Clock). Check order in `BookingService.book`: ticket format (33) → event lookup → seats left. A sold-out event (0 seats) gets `INSUFFICIENT_SEATS` for any valid count; booking exactly the seats left succeeds. `insufficientSeatsError()` (a `BadRequestError` with one detail on `tickets`) never says how many seats are left. The repository's atomic `book()` throws the same error when the seats run out between the read and the write (tested with the in-memory fake losing the race). **The real-DB assertion (seats unchanged in PostgreSQL) comes with cycle 36**, together with the Prisma repository's conditional update in a transaction (`count === 0` → `insufficientSeatsError()`).
35. past/started event → 400 `EVENT_ALREADY_STARTED`; unknown event → 404.
    Done as unit tests only (fake repos + fixed Clock). "Started" means `dateTime <= now` (the opposite of the strict "upcoming" rule): one second before start is accepted, exactly at start is rejected. **Final check order in `BookingService.book`: ticket format (33, 400 `INVALID_TICKETS`) → event lookup (404 `NOT_FOUND` via `eventNotFoundError()`) → started (400 `EVENT_ALREADY_STARTED`) → seats left (34, 400 `INSUFFICIENT_SEATS`)**. So invalid tickets for an unknown event → 400, and a started sold-out event → `EVENT_ALREADY_STARTED`. Every rejection happens before the repository's `book()`, so nothing is stored and seats are unchanged. `eventAlreadyStartedError()` is reused by cancel (cycle 42). The repository's atomic `book()` also rejects with `eventNotFoundError()` if the event is deleted between the read and the write (tested with the in-memory fake); the Prisma repository in cycle 36 must map that case the same way.
36. `POST /api/events/:id/book` integration: 201 with booking; 401 without token; seats decremented in DB.
    Done. Route order: authenticate (401; USER and ADMIN both allowed) → `:id` UUID (400) → body is a JSON object (400; `tickets` passed through, the service owns `INVALID_TICKETS`) → `BookingService.book` (check order of cycle 35). Response 201 `{ booking }` with `totalPrice` as a number and `bookedAt` as ISO. `PrismaBookingRepository.book` runs in `prisma.$transaction`: conditional `event.updateMany` (`seatsAvailable >= tickets`, decrement), then `booking.create`; `count === 0` → look the event up → `eventNotFoundError()` or `insufficientSeatsError()`, nothing written. Booking tokens need a real user (`makeUser`): a valid token for a deleted user makes `booking.create` fail with P2003 on `Booking_userId_fkey` (confirmed in a real run, seat decrement rolled back), mapped to 401 `UNAUTHORIZED`. Rejections are asserted in the DB (no booking row, event row unchanged), which completes cycle 34's real-DB check.
37. totalPrice uses price at booking time (book, then admin changes price → booking unchanged).
38. Concurrency: two parallel bookings for the last seats → exactly one succeeds, seats never negative (proves transaction + conditional update).
39. `GET /api/bookings/me` → only the caller's bookings, newest first, with event summary.
    Done. Any authenticated user (USER or ADMIN; 401 otherwise). 200 `{ bookings: [...] }` (or `[]`), CONFIRMED and CANCELLED, ordered by `bookedAt` desc then `id` asc (ids are text columns, so the tie-break follows the database's text collation). Each item: `id, eventId, tickets, totalPrice` (number)`, status, bookedAt, cancelledAt` (ISO or null) and `event: { id, eventCode, name, venue, category, dateTime }`; no `userId`, no other event fields (picked field by field in `toMyBookingResponse`).

**6. Cancel**
40. BookingService.cancel: status → CANCELLED, `cancelledAt` set, seats returned (unit).
41. not owner → 403 `NOT_BOOKING_OWNER`; unknown booking → 404.
    Done as unit tests only (fake repos + fixed Clock). Check order in `BookingService.cancel`: `findById` (unknown → 404 `NOT_FOUND` "Booking not found" via `bookingNotFoundError()`) → owner (`booking.userId !== userId` → 403 `NOT_BOOKING_OWNER` via `notBookingOwnerError()`). Only the booker may cancel: an ADMIN who did not book gets 403 too (the service only receives the caller's id), and the owner check also applies to an already cancelled booking, so non-owners learn nothing about its state. The 403 message names no owner and no booking details. The repository's atomic `cancel()` rejects with the same 404 if the booking vanishes between the read and the write (tested with the fake); the Prisma version in cycle 44 must do the same.
42. event already started → 400 `EVENT_ALREADY_STARTED`.
    Done as unit tests only (fake repos + fixed Clock). "Started" means `event.dateTime <= now`, the same rule as booking: one second before start the cancel works, exactly at start it is rejected with `eventAlreadyStartedError()` (no event time in the message). The event's dateTime comes from `EventRepository.findById(booking.eventId)` (no repository interface change). Check order in `BookingService.cancel` after this cycle: booking lookup (404) → owner (403) → started (400) → atomic `cancel()`. Cycle 43 put "already cancelled" (409) after the owner check and before the started check (see item 43).
43. already cancelled → 409 `BOOKING_ALREADY_CANCELLED`.
    Done as unit tests only (fake repos + fixed Clock). **Final check order in `BookingService.cancel`: booking lookup (404 `NOT_FOUND`) → owner (403 `NOT_BOOKING_OWNER`) → already cancelled (409 `BOOKING_ALREADY_CANCELLED`) → started (400 `EVENT_ALREADY_STARTED`) → atomic `cancel()`**. So a cancelled booking on a started event gets 409. A second cancel changes nothing: seats are not returned twice and `cancelledAt` keeps its first value; the error reveals no dates. The repository's atomic `cancel()` rejects with the same 409 if a concurrent cancel won between the read and the write (tested with the fake; seats returned exactly once); the Prisma version in cycle 44 must do the same (e.g. a conditional update on `status = CONFIRMED` inside the transaction).
44. `POST /api/bookings/:id/cancel` integration: 200, seats restored in DB atomically; 401 without token.
    Done. Route order: authenticate (401; USER and ADMIN) → `:id` UUID (400 "Booking id must be a valid UUID") → `BookingService.cancel` (order of item 43). Response 200 `{ booking }` in the book response shape. `PrismaBookingRepository.cancel` runs in `prisma.$transaction`: `booking.updateMany({ where: { id, status: CONFIRMED } })` → `count === 0` → look the booking up → `bookingNotFoundError()` or `bookingAlreadyCancelledError()`, nothing written; only on `count === 1` the event's seats are incremented by the booking's tickets. `findById` returns the plain booking; the service reads the event's dateTime through `EventRepository.findById`. Race test: two parallel cancels through `BarrierBookingRepository` → exactly one 200 and one 409, seats returned once.
44a. `DELETE /api/events/:id` for an event with bookings → 409 `EVENT_HAS_BOOKINGS`.
    The `Booking.event` relation is `onDelete: Restrict`, so deleting such an event fails in the database with a foreign-key violation (expected Prisma P2003; confirm the shape in a real run). 44a maps that to 409 `EVENT_HAS_BOOKINGS` in `PrismaEventRepository.delete` (and may add a service-level check); cycle 24's delete does not handle it.
    Done. Confirmed in a real run: Prisma 7.10.1 + PrismaPg throws P2003 with `meta.modelName: 'Event'` and `meta.driverAdapterError.cause = { originalCode: '23001', kind: 'RestrictViolation', constraint: { index: 'Booking_eventId_fkey' } }`. `PrismaEventRepository.delete` maps only that constraint (via `isForeignKeyViolationOn`) to 409 `EVENT_HAS_BOOKINGS` "This event has bookings and cannot be deleted" (no booking details or counts); everything else is rethrown. **Cancelled bookings count too**: the foreign key blocks the delete for any booking row, CONFIRMED or CANCELLED. No service-level check: the database decides, so a booking created after the existence check still gives 409. Nothing is deleted on a conflict. Auth and the 404/400 rules from cycle 24 are unchanged.

**7. Add seats**
45. EventService.addSeats increments seats (unit); 404 unknown event.
    Done as unit tests only (fake repos + fixed Clock). `EventService.addSeats(id, seats)`: `findById` (unknown → 404 via `eventNotFoundError()`, repository not called) → `EventRepository.addSeats`, one atomic increment (never read-then-write), so two admins adding seats at once cannot lose an update; it rejects with the same 404 if the event vanishes between the read and the write. Returns the updated event; only `seatsAvailable` (and `updatedAt`) change. **Adding seats to an event that has already started is allowed** (the kata has no rule against it). Validation of `seats` and the 2147483647 limit: cycle 46; the Prisma `addSeats`: cycle 47.
46. seats must be integer ≥ 1 → 400.
    Done as unit tests only (fake repos + fixed Clock). `seats` must be a whole number from 1 to 2147483647, as a real number type (0, negatives, fractions, NaN, Infinity, strings, null, undefined → 400 `INVALID_SEATS`, a `BadRequestError` with one detail on `seats`; same style as `INVALID_TICKETS`; the service owns the check, the cycle 47 route schema only checks the body is an object). **Check order in `EventService.addSeats`: seats format (400 `INVALID_SEATS`) → event lookup (404 `NOT_FOUND`) → total limit (400 `SEATS_LIMIT_EXCEEDED` if `seatsAvailable + seats > 2147483647`) → atomic `addSeats`**. So invalid seats for an unknown event → 400. Reaching exactly 2147483647 is accepted. The repository's atomic `addSeats` rejects with the same `SEATS_LIMIT_EXCEEDED` if another admin's addition makes the total pass the limit between the read and the write (tested with the fake); the Prisma version in cycle 47 must do the same (e.g. a conditional update `seatsAvailable <= 2147483647 - seats`). The limit message reveals no seat counts.
47. `POST /api/events/:id/add-seats` integration: 200 with new count; 401 / 403 for non-admin.
    Done. Route order: authenticate (401) → requireAdmin (403) → `:id` UUID (400) → body is a JSON object (400; `seats` passed through, the service owns `INVALID_SEATS`) → `EventService.addSeats` (order of item 46). Response 200 `{ event }` via `toEventResponse`. `PrismaEventRepository.addSeats` is one conditional statement, `event.updateMany({ where: { id, seatsAvailable: { lte: 2147483647 - seats } }, data: { seatsAvailable: { increment: seats } } })` (accepted by Prisma 7.10.1, confirmed in a real run); count 0 → missing event 404, otherwise `SEATS_LIMIT_EXCEEDED`; it returns the row read right after the increment. Race tests (barrier on `findById`): two parallel +50 → both 200 and +100; near the limit → one 200 and one 400.

**8. Wrap-up refactors**
48. Coverage pass (`npm test -- --coverage`), JSDoc on public functions, seed script, README with: API section, test report (coverage output), PostgreSQL setup instructions without Docker (Windows install, create dev + test DBs, env files), admin credentials, and a placeholder section for the `prompts/` folder.

## Verification
- After every cycle: `npm test` in `backend/` shows the new test failing (RED) then all green (GREEN).
- Final: `npm test -- --coverage` (target ≥ 90% lines on services/middleware), `npx tsc --noEmit` clean, `npm run lint` clean.
- Manual smoke: `npx prisma migrate dev`, `npx prisma db seed`, `npm run dev`, then register → login → create event (admin) → book → my bookings → cancel via PowerShell `Invoke-RestMethod`.

## Prerequisites from you
- A local PostgreSQL with two databases (e.g. `ticketing_dev`, `ticketing_test`) and their URLs for `.env` / `.env.test`.
