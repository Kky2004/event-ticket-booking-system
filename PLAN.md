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

---

# Frontend plan

### Context
The backend (cycles 0.1–48) is done, tested and documented; `README.md` has a `## Frontend` TODO and there is no `frontend/` folder yet. This plan fixes the frontend folder layout, how the app talks to the API (token, errors, 401), routing with user/admin guards, and an ordered list of small RED → GREEN (→ REFACTOR) cycles, run exactly like the backend: `test:` commit (failing test shown), `feat:` commit, optional `refactor:`, **stop for approval at the end of each group** (see revisions), CLAUDE.md commit trailer.

### Revisions agreed with user
- Visual design is fixed in F0.1 as Tailwind v4 theme tokens (see "Visual design tokens"); cycle 39 only tunes it.
- Keep a `test:` (RED) and `feat:` (GREEN) commit per cycle, but **stop for approval only at the end of each group** (F0, F1, F2, …). Tiny cycles are merged into one pair (merges marked below).
- Pin exact versions that were published **at least two weeks ago** (checked with `npm view <pkg> time`), no RC/beta/alpha; run `npm audit` after install and report the result.
- Final step F8.41: the user saves screenshots in `docs/screenshots/`; README references them.
- F0.2 also records the CORS and admin-past-events gaps in `PLAN.md` and the README.
- Same rules as backend: commits with `git commit --cleanup=verbatim` and the CLAUDE.md trailer; no test changes in a GREEN commit; every RED report says which of the new tests already pass (and why).

### Visual design tokens (F0.1, in `src/index.css` `@theme`)
- **Palette:** `ink` (slate-based neutrals 50–950) for text/surfaces; `brand` deep indigo-violet (`brand-600 #4F46E5`, hover `700`) for primary actions and links; `accent` warm amber (`#F59E0B`) for "Only N left" and highlights; `success` emerald, `danger` rose, `warning` amber for alerts/status badges. Category colours: CONCERT violet, CONFERENCE sky, SPORTS emerald, THEATRE rose (badge + thin card top stripe). Page background `ink-50`, surfaces white.
- **Type pairing:** display **Bricolage Grotesque** (headings, event names, prices) + body **Inter** (UI text), both self-hosted variable fonts via `@fontsource-variable/*` (no external CDN). Scale: `text-sm` UI, `text-base` body, `text-xl`/`text-3xl` headings, tabular numerals for prices/seats.
- **Spacing/radius:** Tailwind 4 px scale; page `max-w-6xl mx-auto px-4 sm:px-6`, sections `gap-6`, cards `p-5`, radius `rounded-2xl` cards / `rounded-xl` buttons & inputs.
- **Cards:** white, `border border-ink-200`, `shadow-sm`, hover `shadow-md -translate-y-0.5` (motion-safe only), category stripe on top, price bottom-left, Book button bottom-right.
- **Buttons:** variants primary (filled brand), secondary (white + border), ghost, danger (rose); sizes `sm`/`md` (`h-10 px-4 font-semibold`); `focus-visible:ring-2 ring-brand-500 ring-offset-2`; disabled `opacity-50 cursor-not-allowed`. Inputs `h-10`, same ring, error state rose border + message.

### Key design decisions
- **Stack (pinned exact, `--save-exact`, newest stable version that is ≥ 2 weeks old — checked with `npm view`, no RCs; `npm audit` after install; installed in F0.1: React 19.3.1, react-router-dom 7.18.7, axios 1.21.1, Vite 8.4.0, TypeScript 6.0.3, Tailwind 4.3.5, Vitest 5.1.2, jsdom 29.1.1 — jsdom 30+ needs Node 24.15+):** React + React DOM, Vite + `@vitejs/plugin-react`, TypeScript (strict, `noUncheckedIndexedAccess`, no `any`), `react-router-dom`, axios, Tailwind CSS v4 via `@tailwindcss/vite`, Vitest + jsdom + `@testing-library/react` + `@testing-library/user-event` + `@testing-library/jest-dom`, ESLint (typescript-eslint, react-hooks) + Prettier. If a setup step fails, consult the official docs — no guessing.
- **Dev wiring: Vite proxy** `/api → http://localhost:3000`. The browser sees one origin (`localhost:5173`), so the missing CORS on the backend does not block development (gap #1 below). `VITE_API_BASE_URL` defaults to `/api`.
- **Dependency inversion like the backend:** `createHttpClient()` builds one axios instance; `authApi`, `eventsApi`, `bookingsApi` are created from it and bundled into an `Api` object provided through `ApiProvider` (React context). Components only call `useApi()`. Component tests render with a hand-written **fake `Api`** (`tests/helpers/fakeApi.ts`, `vi.fn()` per method) — no network, no extra mocking library. The API modules themselves are tested with a **custom axios `adapter`** function that records the request and returns a canned response (no extra dependency).
- **Typed API layer:** `src/api/types.ts` mirrors the backend shapes: `User {id,email,name,role,createdAt}`, `Event {id,eventCode,name,venue,category,dateTime,ticketPrice:number,seatsAvailable,createdAt,updatedAt}`, `Booking`, `MyBooking` (with `event` summary), `Category`, `Role`, `BookingStatus`. API functions unwrap the envelopes (`{ event }`, `{ events }`, `{ booking }`, `{ bookings }`, `{ token, user }`).
- **Errors:** every failure becomes an `ApiError { status, code, message, details: {path,message}[] }` via `toApiError()` — backend body when present, else `NETWORK_ERROR` ("Cannot reach the server") or `UNKNOWN_ERROR`. Forms map `details[].path` to field errors (`fieldErrorsFrom(apiError)`), and known codes to friendly placement: `EVENT_CODE_TAKEN` → eventCode field, `EMAIL_TAKEN` → email field, `INSUFFICIENT_SEATS` / `EVENT_ALREADY_STARTED` / `INVALID_TICKETS` → booking dialog, `EVENT_HAS_BOOKINGS` → delete dialog, etc. Never show raw stack/HTML.
- **Token handling:**
  - On login store `{ token, user }` in `localStorage` under `etb.session` (`tokenStorage.ts`: `save/load/clear`). Survives reloads; JWT lifetime is 1 h. (Trade-off: readable by XSS; React escapes output and we never use `dangerouslySetInnerHTML`. Documented in README.)
  - `load()` decodes the JWT payload (base64url, no library, no signature check — the server verifies) and discards the session if it is malformed or `exp` is past.
  - Axios request interceptor adds `Authorization: Bearer <token>` when a session exists.
  - `AuthProvider` also schedules a logout at `exp` so an idle tab does not keep showing protected pages.
  - The stored `role` only decides what the UI *shows*; the backend enforces access (401/403).
- **On 401:** a response interceptor, for any 401 **except `POST /auth/login`** (where 401 means `INVALID_CREDENTIALS`), clears the session and calls `onUnauthorized()`. `AuthProvider` sets the user to `null`, and the guards redirect to `/login` with `state = { from: currentLocation, reason: 'expired' }`; the login page shows "Your session has expired, please log in again" and returns the user to `from` after login. The failed request still rejects, so callers stop their spinner. **On 403** (e.g. role changed server-side): show the error message, no logout.
- **Time:** "started" = `dateTime <= now`, "upcoming" = `dateTime > now` (same as backend). Pure helpers take `now: Date`; components use `useNow()` (re-renders every 30 s) so a card flips to "Started" without reload. Tests use `vi.setSystemTime`.
- **Money:** prices arrive as numbers with ≤ 2 decimals; totals are computed in integer cents (`Math.round(price*100) * tickets / 100`) so 19.99 × 3 shows 59.97. Display with `Intl.NumberFormat` and one `CURRENCY` constant (assumption: **INR**, change in one place).
- **Dates:** shown with `Intl.DateTimeFormat` in the user's local zone. Admin `datetime-local` input → `new Date(value).toISOString()` (backend requires an offset; `Z` qualifies). Search date range uses `<input type="date">`: `from` = local start of that day, `to` = local end of that day, both sent as ISO.
- **Search:** filter values live in the URL (`useSearchParams`) so a search is shareable and survives reload. The dashboard always calls `GET /api/events/search` (no filters = upcoming list). Client-side checks mirror the backend (price `^\d+(\.\d{1,2})?$`, `min ≤ max`, `from ≤ to`, text ≤ 200); server `VALIDATION_ERROR` details are still shown per field. Empty fields are omitted from the query.
- **After book / cancel / add seats** the affected list is refetched (responses don't carry the updated seat count — gap #8).
- **Register** returns no token, so the register page calls `register` then `login` with the same credentials and lands on `/events`.
- **Admin edit** is a modal on the admin page pre-filled from the list row (there is no `GET /api/events/:id`); `PUT` sends **only changed fields** (seats are not editable there — that is Add seats).
- **UI:** small in-house components (`Button`, `TextField`, `SelectField`, `Modal` with focus trap + Esc, `Alert`, `Badge`, `Spinner`, `EmptyState`, toast). Mobile-first Tailwind: 1-col cards on phones → 2/3-col grid; collapsible nav; filters collapse into a "Filters" panel on small screens. Accessible labels so tests query by role/label (`getByRole('button', { name: /book/i })`).

### Folder structure (frontend/)
```
frontend/
  package.json  vite.config.ts (react, tailwind, /api proxy, vitest jsdom config)
  tsconfig.json  tsconfig.app.json  tsconfig.node.json  eslint.config.js  .prettierrc
  index.html  .env.example (VITE_API_BASE_URL=/api)
  src/
    main.tsx                     # createRoot, providers, BrowserRouter
    App.tsx                      # <AppRoutes/> route table
    index.css                    # @import "tailwindcss"; theme tokens
    api/  httpClient.ts  apiError.ts  types.ts  authApi.ts  eventsApi.ts  bookingsApi.ts  ApiContext.tsx
    auth/ tokenStorage.ts  jwt.ts  AuthContext.tsx  RequireAuth.tsx  RequireAdmin.tsx
    lib/  money.ts  dates.ts  eventRules.ts (isSoldOut, hasStarted, bookBlockReason)
          bookingRules.ts (canCancel)  searchQuery.ts (filters <-> URL <-> API query)
          useNow.ts  fieldErrors.ts
    components/
      ui/        Button Modal TextField SelectField Alert Badge Spinner EmptyState Toast
      layout/    AppLayout NavBar
      events/    EventCard EventGrid SearchFilters BookTicketsDialog
      bookings/  BookingCard CancelBookingDialog
      admin/     EventForm EventFormDialog AddSeatsDialog DeleteEventDialog AdminEventTable
    pages/  LoginPage RegisterPage EventsPage MyBookingsPage AdminEventsPage ForbiddenPage NotFoundPage
  tests/                         # mirrors src/
    setup.ts                     # jest-dom matchers, cleanup, localStorage reset
    helpers/ fakeApi.ts  renderWithProviders.tsx (MemoryRouter + ApiProvider + AuthProvider)
             factories.ts (makeEvent, makeBooking, makeUser, makeToken(exp))  fakeAdapter.ts
    api/ auth/ lib/ components/ pages/ App.test.tsx
```

### Routing
| Path | Guard | Page |
|---|---|---|
| `/login`, `/register` | public; logged-in user → redirect `/events` | Login / Register |
| `/` | — | redirect `/events` |
| `/events` | `RequireAuth` | Events dashboard + search + Book |
| `/bookings` | `RequireAuth` | My Bookings |
| `/admin/events` | `RequireAuth` + `RequireAdmin` | Admin events (add / edit / delete / add seats) |
| `*` | — | Not found |

`RequireAuth`: no session → `<Navigate to="/login" state={{ from }} replace/>`. `RequireAdmin`: USER → `ForbiddenPage` (403 message + link to events), no redirect loop. The "Admin" nav link renders only for ADMIN. Layout routes: guarded pages share `AppLayout` (NavBar with user name, role badge, Logout).

### TDD cycles (each = `test:` RED → `feat:` GREEN → optional `refactor:`; stop for approval at the end of each group)
Merged pairs (one RED + one GREEN): 2+3 (event & booking rules), 9+10+11 (API modules), 16+17 (route guards), 22+23 (filter errors & URL restore).
**F0. Setup** (`chore:` / `docs:`, no behaviour)
- F0.1 Scaffold `frontend/` (Vite React-TS template trimmed), pinned deps, strict tsconfig, ESLint/Prettier, Tailwind v4, Vitest + RTL + jsdom + `tests/setup.ts`, `/api` proxy, scripts (`dev`, `build`, `preview`, `test`, `test:watch`, `typecheck`, `lint`, `format`, `format:check`); one smoke test that `App` renders. Root `.gitignore` covers `frontend/node_modules`, `dist`, `coverage`, `.env`.
- F0.1 also sets the design tokens above and fonts; report chosen versions, their publish dates and `npm audit` output.
- F0.2 `docs:` add frontend commands to CLAUDE.md; append this plan to `PLAN.md` as "Frontend plan"; add the CORS and admin-past-events notes to `PLAN.md` and to the README ("Future improvements" / "Frontend").

**F1. Pure helpers** (unit)
1. `money`: `totalPrice(19.99, 3) === 59.97`; `formatPrice` uses `CURRENCY`.
2. `eventRules`: `isSoldOut` (0 seats), `hasStarted` (`<= now`, boundary one second before/at start), `bookBlockReason` → `'SOLD_OUT' | 'STARTED' | null` (started wins).
3. `bookingRules.canCancel`: only CONFIRMED and event `dateTime > now`.
4. `searchQuery`: filters ↔ URL params ↔ API query (omit empty, trim text, dates → local start/end of day ISO); `validateFilters` returns field errors for bad price format, `min > max`, `from > to`.

**F2. API client and session**
5. `toApiError`: backend error body → ApiError with details; no response → `NETWORK_ERROR`; non-JSON → `UNKNOWN_ERROR`.
6. `jwt.readExpiry` + `tokenStorage`: save/load/clear; corrupt JSON, malformed token or past `exp` → `null` and storage cleared.
7. `httpClient`: adds `Bearer` only when a session exists; rejects with `ApiError`.
8. `httpClient` 401 handling: clears session + calls `onUnauthorized` for protected calls; **not** for `POST /auth/login`.
9. `authApi`: `register`, `login` (method, URL, body, unwrapped result).
10. `eventsApi`: `search(query)`, `create`, `update(id, changes)`, `remove`, `addSeats`.
11. `bookingsApi`: `book(eventId, tickets)`, `listMine`, `cancel(id)`.

**F3. Auth UI**
12. `AuthProvider`: `login` saves session and exposes `user`; `logout` clears; restores a valid stored session; `onUnauthorized` and expiry timer log out.
13. `LoginPage`: labelled fields, client checks (email format, password required), submit → `login` → navigate to `from` or `/events`; button disabled while submitting.
14. `LoginPage`: shows `INVALID_CREDENTIALS` / network errors; shows "session expired" notice when `state.reason === 'expired'`.
15. `RegisterPage`: client checks mirror backend (name 1–100, email, password 8+ chars / ≤ 72 bytes); success → register then login → `/events`; `EMAIL_TAKEN` on the email field; link to login.
16. `RequireAuth` redirect with `from`; public pages redirect a logged-in user.
17. `RequireAdmin`: USER sees Forbidden page; ADMIN sees content.
18. `AppLayout`/`NavBar`: user name, Admin link only for ADMIN, Logout → `/login`; mobile menu toggle.

**F4. Events dashboard**
19. `EventCard`: name, venue, category badge, formatted date, price, seats left ("Only N left" under 10).
20. `EventsPage`: loads via `search({})`; loading, empty ("No upcoming events"), and error (with Retry) states; grid of cards.
21. `SearchFilters`: name, venue, category select, from/to dates, min/max price; Search submits, updates URL and calls `search` with the query; Reset clears.
22. `SearchFilters`: client field errors block the request; server `VALIDATION_ERROR` details shown on the matching fields.
23. URL → filters on first load (reload keeps the search).

**F5. Booking**
24. Book button: disabled with "Sold out" at 0 seats, "Event started" when started (incl. flipping via `useNow`), enabled otherwise.
25. `BookTicketsDialog`: opens from Book; count picker (− / number / +) bounded 1..seatsAvailable; whole numbers only; live total; Confirm disabled when invalid.
26. Confirm → `book(eventId, n)` → success toast, dialog closes, events refetched; Confirm disabled while pending (no double booking).
27. Server errors (`INSUFFICIENT_SEATS`, `EVENT_ALREADY_STARTED`, `INVALID_TICKETS`, `NOT_FOUND`) shown in the dialog, list refetched.

**F6. My Bookings**
28. `MyBookingsPage`: loads `listMine`; card per booking (event name, venue, date, tickets, total, booked at, status badge); empty state with link to events; error state.
29. Cancel shown only when `canCancel`; cancelled/started bookings show why not.
30. Cancel → confirm dialog → `cancel(id)` → row shows CANCELLED + toast; `BOOKING_ALREADY_CANCELLED` / `EVENT_ALREADY_STARTED` / `NOT_BOOKING_OWNER` shown, list refetched.

**F7. Admin**
31. `AdminEventsPage`: table (cards on mobile) of upcoming events with Edit / Add seats / Delete actions and "New event" button.
32. `EventForm` create: fields + client checks (required, code ≤ 50, price format ≤ 2 dp and < 100,000,000, seats whole 0..2147483647, future date); submit → `create`, dialog closes, list refreshed.
33. Create errors: `EVENT_CODE_TAKEN` on eventCode; `VALIDATION_ERROR` details mapped to fields; other errors in an Alert.
34. Edit: pre-filled from the row; sends only changed fields; no change → Save disabled; `EVENT_CODE_TAKEN` on eventCode; 404 → message + refresh.
35. Delete: confirm dialog naming the event; 204 → row removed + toast; `EVENT_HAS_BOOKINGS` shown in the dialog.
36. `AddSeatsDialog`: whole number ≥ 1; submit → `addSeats` → row shows new count; `INVALID_SEATS` / `SEATS_LIMIT_EXCEEDED` shown.

**F8. Wiring and wrap-up**
37. `App` route table (MemoryRouter + fake Api): `/` → `/events`; unknown → Not found; login → dashboard → My Bookings flow.
38. Global 401 during a page action → redirected to `/login` with "session expired", then back to the original page after login.
39. Refactor/polish (`refactor:` only, tests green): shared UI components, responsive breakpoints, focus management in modals, loading skeletons.
40. Coverage pass (`npm test -- --coverage`, target ≥ 90 % lines on `api/`, `auth/`, `lib/`), JSDoc on exported functions/components, README `## Frontend` section (setup, run with backend, tests, coverage report, token-storage note).
41. Screenshots: the user saves them in `docs/screenshots/` (names agreed then, e.g. `login.png`, `events.png`, `book-dialog.png`, `my-bookings.png`, `admin.png`, `mobile.png`); a `docs:` commit references them in README `## Screenshots`.

### CLAUDE.md addition (F0.2)
```
## Frontend commands (run in frontend/, PowerShell)
- npm install
- npm run dev            # http://localhost:5173, proxies /api to http://localhost:3000 (start backend first)
- npm test               # Vitest run once
- npm run test:watch
- npm test -- --coverage
- npm run typecheck
- npm run lint
- npm run build          # type-check + production build to dist/
- npm run preview
```

### Backend gaps found (not fixed now)
1. **No CORS.** A browser on `:5173` calling `:3000` directly is blocked. Not needed in dev with the Vite proxy; needed if the frontend is ever served from another origin (add `cors` with an env allowlist).
2. **`GET /api/events` is upcoming-only and there is no admin "all events" list**, so admins cannot see, edit or delete past/started events (or ones whose bookings block delete) from the UI.
3. **No `GET /api/auth/me`.** The client trusts the user stored at login; a role or name change shows only after re-login, and a revoked user keeps a valid token until `exp`.
4. **Register returns no token**, so the UI makes two calls (register + login).
5. **No refresh token**; with `JWT_EXPIRES_IN=1h` users are logged out every hour mid-session.
6. **No pagination** on list, search or `/bookings/me`.
7. **No `GET /api/events/:id`**; the edit form relies on list data (stale if another admin edited).
8. **Book/cancel responses don't include the event's new seat count**, so the UI refetches.
9. **No rate limiting** on `/api/auth/login` / register (brute-force risk).
10. `/bookings/me` event summary has no `ticketPrice`/`seatsAvailable` (fine for now; noted for a "book again" feature).

### Verification
- Each cycle: `npm test` in `frontend/` shows the new test failing (RED), then all green (GREEN); `npm run typecheck` and `npm run lint` clean before each `feat:`/`refactor:` commit.
- Final: `npm test -- --coverage`, `npm run build` succeeds; backend `npm test` still green (untouched).
- Manual end-to-end: backend `npm run dev` (+ `npm run db:seed`), frontend `npm run dev`, then in the browser pane at `http://localhost:5173`: register → book (sold-out/started disabled) → My Bookings → cancel; log in as the seeded admin → add / edit / duplicate code (409) / add seats / delete; delete `etb.session` token → next action redirects to login with "session expired"; check phone width (375 px) layout.
