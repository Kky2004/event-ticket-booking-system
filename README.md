# Event Ticket Booking System

**Ticket Ghar**: the brand name the app shows in the browser tab and the logo.

A REST API for booking tickets to events, built as an Incubyte TDD kata. Anyone can register and log in. Users browse and search upcoming events, book tickets, list their bookings and cancel them. Admins create, update and delete events and add seats.

The backend was built strictly test-first: every behaviour has a failing-test commit (`test:`) followed by the code that makes it pass (`feat:` / `fix:`), with refactors in their own commits. `git log --oneline` shows the cycles.

## Contents

- [Tech stack](#tech-stack)
- [Prerequisites](#prerequisites)
- [Setup and run (Windows)](#setup-and-run-windows)
- [Environment variables](#environment-variables)
- [Seeded admin account (development only)](#seeded-admin-account-development-only)
- [API reference](#api-reference)
- [Design decisions and assumptions](#design-decisions-and-assumptions)
- [Test report](#test-report)
- [Future improvements](#future-improvements)
- [Frontend](#frontend)
- [Screenshots](#screenshots)
- [My AI Usage](#my-ai-usage)

## Tech stack

Backend (`backend/`):

| Area | Choice |
|---|---|
| Runtime / language | Node.js, TypeScript 5.9 (strict, no `any`) |
| Web framework | Express 5 |
| Database | PostgreSQL through Prisma ORM 7.10.1 with the `@prisma/adapter-pg` driver adapter |
| Auth | JWT (jsonwebtoken, HS256) and bcrypt password hashing (bcryptjs) |
| Validation | zod 4 |
| Tests | Jest 30, ts-jest, Supertest, against a real PostgreSQL test database (no in-memory DB) |
| Code quality | ESLint (typescript-eslint strict type-checked), Prettier |

Layers: `src/routes` → `src/controllers` → `src/services` → `src/repositories` (Prisma), with `src/middleware` (authenticate, requireAdmin, validation, error handler), `src/validators` (zod schemas) and `src/errors`. `src/app.ts` builds the Express app from its dependencies without listening, so Supertest can import it; `src/server.ts` starts it. Tests in `backend/tests/` mirror `src/`.

Frontend (`frontend/`, see [Frontend](#frontend)):

| Area | Choice |
|---|---|
| UI | React 19, TypeScript 6 (strict, no `any`), Tailwind CSS 4, self-hosted Inter and Bricolage Grotesque fonts |
| Build / dev server | Vite 8, with `/api` proxied to the backend |
| Routing / HTTP | react-router-dom 7, axios 1 |
| Tests | Vitest 5, jsdom, React Testing Library, user-event, jest-dom |
| Code quality | ESLint (typescript-eslint strict type-checked, react-hooks), Prettier |

Layers: `src/api` (HTTP client, typed API modules, `ApiError`), `src/auth` (session storage, AuthProvider, route guards), `src/lib` (pure rules: money, dates, booking, search, form checks), `src/hooks`, `src/components` (`ui`, `layout`, `events`, `bookings`, `admin`) and `src/pages`. Components reach the API only through `useApi()`. Tests in `frontend/tests/` mirror `src/`.

## Prerequisites

- **Node.js 20.19 or later** (developed on Node 24.12). Check with `node --version`.
- **PostgreSQL** installed locally (the Windows installer from postgresql.org is enough). **Docker is not used.**
- Two databases on that server:
  - `ticketing_dev` for running the API,
  - `ticketing_test` for the test suite. **The tests wipe it before every test**, and they refuse to run against a database whose name does not contain `test`.

Create the databases with `psql` (it is in `C:\Program Files\PostgreSQL\<version>\bin` if it is not on your `PATH`; it asks for the `postgres` user's password):

```powershell
psql -U postgres -c "CREATE DATABASE ticketing_dev;"
```

```powershell
psql -U postgres -c "CREATE DATABASE ticketing_test;"
```

You can also create them in pgAdmin (right-click **Databases** → **Create** → **Database…**).

## Setup and run (Windows)

All commands run in PowerShell from the `backend` folder.

```powershell
cd backend
```

1. Install dependencies. This also generates the Prisma client (`postinstall` runs `prisma generate`).

   ```powershell
   npm install
   ```

2. Create the two env files from the examples, then edit both: set your PostgreSQL password in `DATABASE_URL` and a `JWT_SECRET` of at least 32 characters (a different one in each file). See [Environment variables](#environment-variables).

   ```powershell
   Copy-Item .env.example .env
   ```

   ```powershell
   Copy-Item .env.test.example .env.test
   ```

   To generate a secret:

   ```powershell
   node -e "console.log(require('crypto').randomBytes(48).toString('base64url'))"
   ```

3. Apply the migrations to `ticketing_dev`:

   ```powershell
   npx prisma migrate dev
   ```

   (`npm run prisma:migrate` runs the same command.) You do not need to migrate `ticketing_test` yourself: the test run applies the migrations to it first (`prisma migrate deploy`).

4. Seed the development database with the admin account and five sample events:

   ```powershell
   npx prisma db seed
   ```

   (`npm run db:seed` runs the same command.) The seed only creates what is missing: an existing user with the admin email and existing events are left unchanged, so it is safe to run again. It refuses to run when `NODE_ENV=production`.

5. Start the API in watch mode. It listens on `http://localhost:3000` (or `PORT`).

   ```powershell
   npm run dev
   ```

   Check it:

   ```powershell
   Invoke-RestMethod http://localhost:3000/api/health
   ```

   For a compiled build instead: `npm run build`, then `npm start` (runs `dist/server.js`).

6. Run the tests (Jest, one file at a time against `ticketing_test`):

   ```powershell
   npm test
   ```

   With coverage:

   ```powershell
   npm test -- --coverage
   ```

Other scripts: `npm run typecheck` (`tsc --noEmit`), `npm run lint`, `npm run format` / `npm run format:check`, `npm run test:watch`.

## Environment variables

Read from `backend/.env` (API, migrations, seed) and `backend/.env.test` (tests). Both files are git-ignored; the committed `.env.example` and `.env.test.example` show the format. The API refuses to start if a required value is missing or invalid.

| Variable | Required | Default | Description |
|---|---|---|---|
| `DATABASE_URL` | yes | – | PostgreSQL URL, e.g. `postgresql://postgres:YOUR_PASSWORD@localhost:5432/ticketing_dev?schema=public`. In `.env.test` it must point at a database whose name contains `test`. |
| `JWT_SECRET` | yes | – | HS256 signing secret, at least 32 characters. Use different values for dev and test. |
| `JWT_EXPIRES_IN` | no | `1h` | Token lifetime: a whole number followed by `s`, `m`, `h` or `d` (e.g. `15m`, `7d`). |
| `BCRYPT_ROUNDS` | no | `10` | bcrypt cost factor, an integer from 4 to 31. `.env.test.example` uses 4 to keep tests fast; never use 4 outside tests. |
| `PORT` | no | `3000` | Port the API listens on. |
| `NODE_ENV` | no | – | `test` is set by Jest (Prisma then reads `.env.test`). The seed refuses to run when it is `production`. |

## Seeded admin account (development only)

`npx prisma db seed` creates this admin if no user has the email yet:

| Email | Password | Role |
|---|---|---|
| `admin@example.com` | `Admin@12345` | ADMIN |

> **Development only.** These credentials are public. Never seed a shared or production database with them; the seed refuses to run when `NODE_ENV=production`. Registration always creates `USER` accounts, so the seed is the only way to get an admin.

If a user with `admin@example.com` already exists, the seed leaves that account exactly as it is (role and password untouched) and says so in its output.

## API reference

Base URL: `http://localhost:3000/api`. Request and response bodies are JSON (`Content-Type: application/json`).

### Authentication

Every endpoint except `GET /api/health`, `POST /api/auth/register` and `POST /api/auth/login` needs a token from login:

```
Authorization: Bearer <token>
```

The token is an HS256 JWT with the user's id (`sub`) and `role`, valid for `JWT_EXPIRES_IN`. A missing, malformed or expired token gives **401 `UNAUTHORIZED`**. Admin-only endpoints give **403 `FORBIDDEN`** to a valid `USER` token.

### Error format

Every error has the same shape. `details` is present for field-level problems and lists each failing field once (submitted values are never echoed back):

```json
{
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "Invalid request",
    "details": [{ "path": "email", "message": "Email must be a valid email address" }]
  }
}
```

### Endpoints

| Method | Path | Access | Success |
|---|---|---|---|
| GET | `/api/health` | public | 200 `{ status }` |
| POST | `/api/auth/register` | public | 201 `{ user }` |
| POST | `/api/auth/login` | public | 200 `{ token, user }` |
| POST | `/api/events` | admin | 201 `{ event }` |
| GET | `/api/events` | user or admin | 200 `{ events }` |
| GET | `/api/events/search` | user or admin | 200 `{ events }` |
| PUT | `/api/events/:id` | admin | 200 `{ event }` |
| DELETE | `/api/events/:id` | admin | 204 (no body) |
| POST | `/api/events/:id/add-seats` | admin | 200 `{ event }` |
| POST | `/api/events/:id/book` | user or admin | 201 `{ booking }` |
| GET | `/api/bookings/me` | user or admin | 200 `{ bookings }` |
| POST | `/api/bookings/:id/cancel` | user or admin (owner only) | 200 `{ booking }` |

Any other path gives 404 `NOT_FOUND` (`"Route GET /api/nope not found"`). A body that is not valid JSON gives 400 `INVALID_JSON`.

For endpoints with an `:id`, checks run in this order: token (401) → admin role where required (403) → `:id` is a UUID (400 `VALIDATION_ERROR` on `id`) → body → business rules (404, 409, 400).

The examples below are real responses from the API (ids and timestamps will differ).

### Health

`GET /api/health` → **200**

```json
{ "status": "ok" }
```

### Register

`POST /api/auth/register`

| Field | Rule |
|---|---|
| `email` | valid email; stored trimmed and lower-cased, so it is unique regardless of case |
| `name` | 1–100 characters after trimming |
| `password` | at least 8 characters, at most 72 bytes (bcrypt's limit) |

```json
{ "email": "Asha@Example.com", "name": "Asha", "password": "S3cure!pass" }
```

**201** — always role `USER`; the password hash is never returned:

```json
{
  "user": {
    "id": "a5ff04a4-2d19-4aa2-abf5-2d6c76c269a0",
    "email": "asha@example.com",
    "name": "Asha",
    "role": "USER",
    "createdAt": "2026-12-12T13:51:14.868Z"
  }
}
```

Errors: 400 `VALIDATION_ERROR`, 409 `EMAIL_TAKEN`. Example 400 for `{ "email": "x", "name": "", "password": "short" }`:

```json
{
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "Invalid request",
    "details": [
      { "path": "email", "message": "Email must be a valid email address" },
      { "path": "name", "message": "Name is required" },
      { "path": "password", "message": "Password must be at least 8 characters" }
    ]
  }
}
```

### Login

`POST /api/auth/login` with `{ "email": "asha@example.com", "password": "S3cure!pass" }` (email case and surrounding spaces are ignored) → **200**

```json
{
  "token": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...",
  "user": {
    "id": "a5ff04a4-2d19-4aa2-abf5-2d6c76c269a0",
    "email": "asha@example.com",
    "name": "Asha",
    "role": "USER",
    "createdAt": "2026-12-12T13:51:14.868Z"
  }
}
```

Errors: 400 `VALIDATION_ERROR`; 401 `INVALID_CREDENTIALS` ("Invalid email or password", the same for an unknown email and a wrong password).

### Event object

Every event endpoint returns events in this shape. `ticketPrice` is a JSON number; it is stored as `Decimal(10,2)`.

```json
{
  "id": "1523ce90-7d60-4be7-9094-506354be2e21",
  "eventCode": "SUMMER-FEST",
  "name": "Summer Fest",
  "venue": "City Arena",
  "category": "CONCERT",
  "dateTime": "2027-06-20T18:30:00.000Z",
  "ticketPrice": 19.99,
  "seatsAvailable": 100,
  "createdAt": "2026-12-12T13:51:14.904Z",
  "updatedAt": "2026-12-12T13:51:14.904Z"
}
```

### Create an event (admin)

`POST /api/events`

| Field | Rule |
|---|---|
| `eventCode` | 1–50 characters; stored trimmed and upper-cased; unique (case-insensitive in effect) |
| `name`, `venue` | 1–200 characters after trimming |
| `category` | `CONCERT`, `CONFERENCE`, `SPORTS` or `THEATRE` (exact, upper case) |
| `dateTime` | ISO 8601 date-time with a time zone offset, e.g. `2027-06-20T18:30:00Z`; must be in the future |
| `ticketPrice` | JSON number, ≥ 0, below 100,000,000, at most 2 decimal places |
| `seatsAvailable` | whole number from 0 to 2,147,483,647 |

Unknown fields (e.g. `id`, `createdAt`) are ignored.

```json
{
  "eventCode": "summer-fest",
  "name": "Summer Fest",
  "venue": "City Arena",
  "category": "CONCERT",
  "dateTime": "2027-06-20T18:30:00Z",
  "ticketPrice": 19.99,
  "seatsAvailable": 100
}
```

**201** `{ "event": { … } }` with `eventCode` `"SUMMER-FEST"` (see [Event object](#event-object)).

Errors: 400 `VALIDATION_ERROR` (including a past `dateTime`: detail "Event date and time must be in the future"), 401, 403, 409 `EVENT_CODE_TAKEN`:

```json
{ "error": { "code": "EVENT_CODE_TAKEN", "message": "An event with this event code already exists" } }
```

### List upcoming events

`GET /api/events` → **200** `{ "events": [ … ] }`: only events whose `dateTime` is after now, sorted by `dateTime` then `eventCode`. An empty list is `{ "events": [] }`.

### Search events

`GET /api/events/search?name=summer&category=CONCERT&minPrice=10&maxPrice=50` → **200** `{ "events": [ … ] }`

Results are always upcoming events only, sorted like the list. Every given filter must match (AND). With no filters it returns the same as `GET /api/events`. Unknown parameters are ignored.

| Param | Rule | Invalid → 400 `VALIDATION_ERROR` |
|---|---|---|
| `name`, `venue` | trimmed, 1–200 characters; case-insensitive "contains"; `%`, `_` and `\` match literally | empty or whitespace only, over 200 characters |
| `category` | exact upper case `CONCERT`, `CONFERENCE`, `SPORTS`, `THEATRE` | lower case, unknown, empty, padded (the message lists the allowed values) |
| `from`, `to` | ISO 8601 date-time with offset; inclusive; `from` = `to` allowed | date only, no offset, free text, empty; `from` later than `to` (detail on `from`) |
| `minPrice`, `maxPrice` | decimal with at most 2 places (`19.99`, `0`), below 100,000,000; inclusive; equal allowed | `NaN`, `1e3`, `-5`, `+5`, `0x10`, `19.999`, empty; `minPrice` above `maxPrice` (detail on `minPrice`) |

Each parameter may be given only once (a repeated one gives 400 "… must be given only once"). Example 400 for `category=opera`:

```json
{
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "Invalid request",
    "details": [
      { "path": "category", "message": "Category must be one of: CONCERT, CONFERENCE, SPORTS, THEATRE" }
    ]
  }
}
```

### Update an event (admin)

`PUT /api/events/:id` is a **partial** update: send any of `eventCode`, `name`, `venue`, `category`, `dateTime`, `ticketPrice` (same rules as create; at least one field). `seatsAvailable` cannot be changed here (it is ignored if sent); use add-seats.

```json
{ "ticketPrice": 24.5 }
```

**200** `{ "event": { … "ticketPrice": 24.5 … } }`

Errors: 400 `VALIDATION_ERROR` (bad `id`, bad field, a past `dateTime`, or an empty body: detail on `body`, "At least one field is required"), 401, 403, 404 `NOT_FOUND` ("Event not found"), 409 `EVENT_CODE_TAKEN` (another event has the code; keeping its own code is fine). Other fields of an event that has already started may still be edited.

### Delete an event (admin)

`DELETE /api/events/:id` → **204** with no body.

Errors: 400 `VALIDATION_ERROR` (`id` not a UUID), 401, 403, 404 `NOT_FOUND`, 409 `EVENT_HAS_BOOKINGS` if the event has any booking, confirmed or cancelled:

```json
{ "error": { "code": "EVENT_HAS_BOOKINGS", "message": "This event has bookings and cannot be deleted" } }
```

### Add seats (admin)

`POST /api/events/:id/add-seats` with `{ "seats": 50 }` → **200** `{ "event": { … } }` with the new `seatsAvailable`.

`seats` must be a JSON number that is a whole number from 1 to 2,147,483,647, and the total may not pass 2,147,483,647. Seats may be added to an event that has already started. Concurrent additions are never lost (one atomic increment).

Errors: 400 `INVALID_SEATS`, 400 `SEATS_LIMIT_EXCEEDED`, 400 `VALIDATION_ERROR` (bad `id`, body not an object), 401, 403, 404 `NOT_FOUND`.

```json
{
  "error": {
    "code": "INVALID_SEATS",
    "message": "Seats must be a whole number from 1 to 2147483647",
    "details": [{ "path": "seats", "message": "Seats must be a whole number from 1 to 2147483647" }]
  }
}
```

### Book tickets

`POST /api/events/:id/book` with `{ "tickets": 3 }` → **201**

```json
{
  "booking": {
    "id": "6ce1b0a1-91e1-4d33-976e-cca447fa0488",
    "userId": "a5ff04a4-2d19-4aa2-abf5-2d6c76c269a0",
    "eventId": "1523ce90-7d60-4be7-9094-506354be2e21",
    "tickets": 3,
    "totalPrice": 73.5,
    "status": "CONFIRMED",
    "bookedAt": "2026-12-12T13:51:14.957Z",
    "cancelledAt": null
  }
}
```

`totalPrice` is the event's ticket price at booking time × tickets, computed exactly with decimals (19.99 × 3 = 59.97). Later price changes do not affect existing bookings. The seat count goes down in the same transaction.

Checks, in order: `tickets` is a whole number from 1 to 2,147,483,647 (400 `INVALID_TICKETS`, even for an unknown event) → the event exists (404 `NOT_FOUND`) → it has not started (400 `EVENT_ALREADY_STARTED`) → enough seats are left (400 `INSUFFICIENT_SEATS`). On any rejection nothing is stored and the seats are unchanged.

```json
{
  "error": {
    "code": "INSUFFICIENT_SEATS",
    "message": "Not enough seats available for this booking",
    "details": [{ "path": "tickets", "message": "Not enough seats available for this booking" }]
  }
}
```

Also: 400 `VALIDATION_ERROR` (bad `id`, body not an object), 401.

### My bookings

`GET /api/bookings/me` → **200**: the caller's bookings (confirmed and cancelled), newest first, each with an event summary.

```json
{
  "bookings": [
    {
      "id": "6ce1b0a1-91e1-4d33-976e-cca447fa0488",
      "eventId": "1523ce90-7d60-4be7-9094-506354be2e21",
      "tickets": 3,
      "totalPrice": 73.5,
      "status": "CONFIRMED",
      "bookedAt": "2026-12-12T13:51:14.957Z",
      "cancelledAt": null,
      "event": {
        "id": "1523ce90-7d60-4be7-9094-506354be2e21",
        "eventCode": "SUMMER-FEST",
        "name": "Summer Fest",
        "venue": "City Arena",
        "category": "CONCERT",
        "dateTime": "2027-06-20T18:30:00.000Z"
      }
    }
  ]
}
```

Errors: 401.

### Cancel a booking

`POST /api/bookings/:id/cancel` (no body) → **200** `{ "booking": { … } }` with `"status": "CANCELLED"` and `cancelledAt` set. The tickets go back to the event's seats in the same transaction.

Checks, in order: the booking exists (404 `NOT_FOUND`, "Booking not found") → the caller booked it (403 `NOT_BOOKING_OWNER`; admins too) → it is not already cancelled (409 `BOOKING_ALREADY_CANCELLED`) → the event has not started (400 `EVENT_ALREADY_STARTED`). Also 400 `VALIDATION_ERROR` for an `id` that is not a UUID ("Booking id must be a valid UUID") and 401.

```json
{ "error": { "code": "BOOKING_ALREADY_CANCELLED", "message": "This booking is already cancelled" } }
```

### Error codes

| Status | Code | When |
|---|---|---|
| 400 | `VALIDATION_ERROR` | Body, `:id` or query parameters fail validation (message "Invalid request", with `details`); also a past event `dateTime` and an event code that is empty after trimming |
| 400 | `INVALID_JSON` | The body is not valid JSON |
| 400 | `INVALID_TICKETS` | `tickets` is not a whole number from 1 to 2,147,483,647 |
| 400 | `INSUFFICIENT_SEATS` | More tickets than seats left (also when the last seats are taken concurrently) |
| 400 | `EVENT_ALREADY_STARTED` | Booking, or cancelling a booking, for an event whose `dateTime` is at or before now |
| 400 | `INVALID_SEATS` | `seats` is not a whole number from 1 to 2,147,483,647 |
| 400 | `SEATS_LIMIT_EXCEEDED` | Adding seats would take the event past 2,147,483,647 |
| 401 | `UNAUTHORIZED` | Missing, malformed or expired token (or the token's user no longer exists, when booking) |
| 401 | `INVALID_CREDENTIALS` | Login with an unknown email or a wrong password |
| 403 | `FORBIDDEN` | A non-admin calls an admin-only endpoint |
| 403 | `NOT_BOOKING_OWNER` | Cancelling someone else's booking |
| 404 | `NOT_FOUND` | Unknown event, booking or route |
| 409 | `EMAIL_TAKEN` | Registering an email that already has an account |
| 409 | `EVENT_CODE_TAKEN` | Creating or updating an event with another event's code |
| 409 | `EVENT_HAS_BOOKINGS` | Deleting an event that has bookings |
| 409 | `BOOKING_ALREADY_CANCELLED` | Cancelling a booking twice |
| 500 | `INTERNAL_ERROR` | Unexpected error (details are logged on the server, never returned) |

## Design decisions and assumptions

Design:

- **Composition root.** `createApp(deps)` wires repositories → services → controllers. Services depend on repository interfaces, so service unit tests use hand-written fakes, while route tests use Supertest against the real PostgreSQL test database.
- **Injected clock.** Services get a `Clock` (`now()`), so "upcoming", "past" and "already started" are deterministic in tests.
- **One error format.** `AppError(status, code, message, details?)` and its subclasses, turned into `{ "error": { code, message, details? } }` by one error middleware. Unknown errors become 500 `INTERNAL_ERROR` without leaking internals.
- **Seat safety.** Booking runs in a Prisma transaction with a conditional update (`seatsAvailable >= tickets`, decrement) before the booking insert, so two parallel bookings for the last seats can never both succeed and seats never go negative. Cancelling flips the status only if it is still `CONFIRMED` and returns the seats in the same transaction, so a double cancel returns seats once. Adding seats is one conditional increment.
- **Exact money.** `ticketPrice` and `totalPrice` are `Decimal(10,2)` and computed with `Prisma.Decimal`, never JS floats; they are serialised as JSON numbers.
- **Database decides conflicts.** Unique violations (email, event code) and the booking foreign key on delete are mapped from Prisma errors (P2002 / P2003), so races between a check and a write still give the right 409.
- **Run-time checks for counts.** `tickets` and `seats` are checked in the services (not only by zod), so their specific error codes apply to any caller.

Assumptions (where the kata left a choice):

- Registration always creates a `USER`; admins come from the seed script.
- Creating an event requires a future `dateTime`.
- `PUT` is a partial update and never changes `seatsAvailable` (that is add-seats; a sent `seatsAvailable` is ignored). A new `dateTime` must be in the future, but other fields of an event that has already started may still be edited.
- Deleting an event that has any booking (confirmed or cancelled) is refused with 409 `EVENT_HAS_BOOKINGS`.
- `GET /api/events` and search return only upcoming events (`dateTime` strictly after now), sorted by `dateTime` then `eventCode`. Name and venue search is case-insensitive "contains".
- "Started" means `dateTime` at or before now: booking and cancelling are allowed until the exact start time.
- Only the booker can cancel a booking, admins included.
- Seats may be added to an event that has already started.
- Event codes and emails are normalised (codes trimmed and upper-cased, emails trimmed and lower-cased) so they are unique regardless of case.

## Test report

`npm test -- --coverage`, run on 2026-12-12 (Node 24.12.0, PostgreSQL test database): **44 suites, 719 tests, all passing.** Coverage is measured over `backend/src` (excluding the generated Prisma client and `server.ts`); the seed in `prisma/` is tested but not part of the coverage numbers.

```
------------------------------|---------|----------|---------|---------|-------------------
File                          | % Stmts | % Branch | % Funcs | % Lines | Uncovered Line #s
------------------------------|---------|----------|---------|---------|-------------------
All files                     |   98.62 |    95.83 |   99.31 |    98.6 |
 src                          |   96.55 |      100 |      50 |   96.55 |
  app.ts                      |   96.55 |      100 |      50 |   96.55 | 58
 src/config                   |     100 |      100 |     100 |     100 |
  env.ts                      |     100 |      100 |     100 |     100 |
 src/controllers              |   93.18 |       50 |     100 |   93.18 |
  auth.controller.ts          |     100 |      100 |     100 |     100 |
  booking.controller.ts       |   85.71 |       50 |     100 |   85.71 | 75,87,94
  event.controller.ts         |     100 |      100 |     100 |     100 |
 src/errors                   |     100 |      100 |     100 |     100 |
  AppError.ts                 |     100 |      100 |     100 |     100 |
  domainErrors.ts             |     100 |      100 |     100 |     100 |
  httpErrors.ts               |     100 |      100 |     100 |     100 |
 src/lib                      |     100 |      100 |     100 |     100 |
  clock.ts                    |     100 |      100 |     100 |     100 |
  prisma.ts                   |     100 |      100 |     100 |     100 |
 src/middleware               |     100 |      100 |     100 |     100 |
  authenticate.ts             |     100 |      100 |     100 |     100 |
  errorHandler.ts             |     100 |      100 |     100 |     100 |
  notFound.ts                 |     100 |      100 |     100 |     100 |
  requireAdmin.ts             |     100 |      100 |     100 |     100 |
  validate.ts                 |     100 |      100 |     100 |     100 |
 src/repositories             |   97.02 |    95.52 |     100 |      97 |
  prismaBooking.repository.ts |     100 |      100 |     100 |     100 |
  prismaErrors.ts             |    91.3 |     93.1 |     100 |    91.3 | 15,39
  prismaEvent.repository.ts   |   97.77 |    96.15 |     100 |   97.72 | 128
  prismaUser.repository.ts    |     100 |      100 |     100 |     100 |
 src/routes                   |     100 |      100 |     100 |     100 |
  auth.routes.ts              |     100 |      100 |     100 |     100 |
  booking.routes.ts           |     100 |      100 |     100 |     100 |
  event.routes.ts             |     100 |      100 |     100 |     100 |
  health.routes.ts            |     100 |      100 |     100 |     100 |
 src/services                 |   99.05 |    98.27 |     100 |   99.04 |
  auth.service.ts             |     100 |      100 |     100 |     100 |
  booking.service.ts          |   97.05 |    94.44 |     100 |   97.05 | 127
  event.service.ts            |     100 |      100 |     100 |     100 |
 src/services/security        |     100 |       75 |     100 |     100 |
  bcryptPasswordHasher.ts     |     100 |      100 |     100 |     100 |
  tokenService.ts             |     100 |       75 |     100 |     100 | 98
 src/utils                    |     100 |      100 |     100 |     100 |
  isWholeNumberFromOneTo.ts   |     100 |      100 |     100 |     100 |
  normalizeEmail.ts           |     100 |      100 |     100 |     100 |
  normalizeEventCode.ts       |     100 |      100 |     100 |     100 |
 src/validators               |     100 |    96.42 |     100 |     100 |
  auth.schemas.ts             |     100 |      100 |     100 |     100 |
  booking.schemas.ts          |     100 |      100 |     100 |     100 |
  common.ts                   |     100 |      100 |     100 |     100 |
  event.schemas.ts            |     100 |    96.15 |     100 |     100 | 168
------------------------------|---------|----------|---------|---------|-------------------

=============================== Coverage summary ===============================
Statements   : 98.62% ( 573/581 )
Branches     : 95.83% ( 207/216 )
Functions    : 99.31% ( 144/145 )
Lines        : 98.6% ( 567/575 )
================================================================================
Test Suites: 44 passed, 44 total
Tests:       719 passed, 719 total
Snapshots:   0 total
Time:        58.115 s
Ran all test suites.
```

## Future improvements

- **Pagination** for `GET /api/events`, search and `GET /api/bookings/me` (they return every matching row today).
- **Login rate limiting** and lockout after repeated failures, to slow down password guessing.
- **Token revocation**: tokens stay valid until they expire (no logout, no server-side revocation list or refresh tokens).
- **Role changes need a new token**: the role is read from the JWT, so promoting or demoting a user only takes effect after they log in again.
- **Prices as JSON numbers with 2 decimals**: prices are stored exactly as `Decimal(10,2)` but serialised as plain JSON numbers (`24.5`, not `24.50`); a decimal string or integer cents would keep the exact value and formatting for clients.
- Admin endpoints to manage users and roles (today admins only come from the seed).
- Structured request logging and a request id in error responses.
- An OpenAPI description of the API.
- **CORS**: the API sends no CORS headers, so a browser page on another origin cannot call it. The frontend's Vite dev server proxies `/api` to the backend, so development works on one origin; serving the frontend from a different origin later needs the `cors` middleware with an allowlist from an environment variable.
- **Admin view of past events**: `GET /api/events` and search return upcoming events only, and there is no admin "all events" list, so admins cannot see, edit or delete events that have already started from the UI (nor clean up past events whose bookings block deletion).

## Frontend

A React single-page app in `frontend/` (React 19, TypeScript, Vite, Tailwind CSS, react-router-dom, axios), built test-first with Vitest and React Testing Library. It covers registration and login, the upcoming-events dashboard with search and filters, booking, My Bookings with cancellation, and the admin page (create, edit, delete, add seats). The UI is responsive from 375 px phones upwards. The cycle-by-cycle plan is the "Frontend plan" in `PLAN.md`.

### Run it with the backend

The frontend calls the API at `/api`. In development, Vite proxies `/api` to the backend on `http://localhost:3000`, so the browser sees a single origin and the backend needs no CORS.

1. Start the backend first ([Setup and run](#setup-and-run-windows), steps 1 to 5), in its own PowerShell window:

   ```powershell
   cd backend
   ```

   ```powershell
   npm run dev
   ```

2. In a second window, install and start the frontend (Node 22.12 or later):

   ```powershell
   cd frontend
   ```

   ```powershell
   npm install
   ```

   ```powershell
   npm run dev
   ```

3. Open `http://localhost:5173`. Register a user, or log in as the [seeded admin](#seeded-admin-account-development-only) to see the Admin page.

`frontend/.env.example` documents the one setting, `VITE_API_BASE_URL` (default `/api`). Copy it to `.env` only to change it. A base URL on another origin needs CORS on the backend (see [Known limitations](#known-limitations)).

For a production build: `npm run build` (type-check, then build to `frontend/dist/`), then `npm run preview` to serve it on `http://localhost:4173`. The preview server uses the same `/api` proxy.

### Tests and checks

Run these in `frontend/`:

```powershell
npm test
```

```powershell
npm test -- --coverage
```

Other scripts: `npm run test:watch`, `npm run typecheck`, `npm run lint`, `npm run format` / `npm run format:check`. The HTML coverage report is written to `frontend/coverage/index.html`.

- Tests live in `frontend/tests/` and mirror `src/`. They run in jsdom with the time zone fixed to Asia/Kolkata, so date formatting and `datetime-local` conversions are deterministic.
- Page and component tests render through `renderWithProviders` (MemoryRouter, ApiProvider with a hand-written fake `Api`, and AuthProvider on real token storage) and drive the UI with user-event, querying by role and label.
- The API modules and the HTTP client are tested with a fake axios adapter, with no network and no mocking library.
- `tests/App.flow.test.tsx` and `tests/App.sessionExpiry.test.tsx` render the whole app wired exactly like `main.tsx` (`createAppServices`: the real client, token storage and 401 signal) on a fake backend. They cover login, navigation and session expiry end to end.
- Time-based behaviour (sold out, started, cancellable, the 30-second clock) uses Vitest fake timers.

### Test report

`npm test -- --coverage`, run on 2026-12-12 (Node 24.12.0): **42 test files, 561 tests, all passing.** Coverage is measured over `frontend/src`, excluding `main.tsx`. The text reporter lists only folders and files below 100% in some column. `src` (the root: `App.tsx`, `appServices.ts`), `src/auth`, `src/hooks` and `src/lib` are at 100% in every column, and `src/api` is at 100% lines.

```
-------------------|---------|----------|---------|---------|-------------------
File               | % Stmts | % Branch | % Funcs | % Lines | Uncovered Line #s
-------------------|---------|----------|---------|---------|-------------------
All files          |   98.85 |    96.66 |    99.3 |    98.8 |
 src/api           |     100 |    98.43 |     100 |     100 |
  httpClient.ts    |     100 |    96.96 |     100 |     100 | 57
 ...mponents/admin |   97.29 |    93.54 |     100 |   97.24 |
  ...atsDialog.tsx |   96.77 |    83.33 |     100 |   96.77 | 50
  ...entDialog.tsx |   95.65 |    92.85 |     100 |   95.65 | 47
  ...ormDialog.tsx |   97.77 |    97.22 |     100 |   97.67 | 92
 ...nents/bookings |   96.29 |     90.9 |     100 |   96.29 |
  BookingCard.tsx  |     100 |       90 |     100 |     100 | 104
  ...ingDialog.tsx |   94.44 |    91.66 |     100 |   94.44 | 53
 ...ponents/events |   98.59 |       98 |     100 |   98.52 |
  ...etsDialog.tsx |   96.55 |    97.05 |     100 |   96.55 | 58
 ...ponents/layout |     100 |    95.83 |     100 |     100 |
  NavBar.tsx       |     100 |    95.83 |     100 |     100 | 51
 src/components/ui |   97.14 |    90.69 |     100 |    97.1 |
  Modal.tsx        |   94.11 |    70.37 |     100 |   94.11 | 67-68
 src/pages         |    97.4 |    94.59 |   96.66 |   97.25 |
  ...ventsPage.tsx |   97.67 |    93.33 |   94.11 |    97.5 | 45
  EventsPage.tsx   |   97.87 |    97.67 |     100 |   97.67 | 135
  LoginPage.tsx    |   96.96 |    92.85 |     100 |   96.87 | 37
  ...kingsPage.tsx |   96.42 |    92.85 |      90 |   96.15 | 39
  RegisterPage.tsx |    97.5 |       90 |     100 |   97.43 | 43
-------------------|---------|----------|---------|---------|-------------------
=============================== Coverage summary ===============================
Statements   : 98.85% ( 1033/1045 )
Branches     : 96.66% ( 667/690 )
Functions    : 99.3% ( 286/288 )
Lines        : 98.8% ( 990/1002 )
================================================================================
```

### Session and token storage

- After login, the session (`{ token, user }`) is stored in `localStorage` under `etb.session`, so it survives a reload. On load, an entry that is malformed or whose JWT `exp` has passed is discarded. The client never verifies the signature; the backend does that on every request.
- The trade-off: `localStorage` can be read by any script running on the page, so an injected script (XSS) could steal the token. The mitigations:
  - React escapes everything it renders.
  - The app never uses `dangerouslySetInnerHTML`; names, venues and messages from the API render as plain text.
  - There are no third-party scripts, and the fonts are self-hosted.
  - The token lives for only 1 hour.
- An httpOnly cookie would keep the token away from scripts, but it needs backend changes (cookie issuing, CSRF protection).
- The Bearer token is sent only while a session exists and only to the API base URL. Tokens and passwords are never logged or put in URLs.
- A 401 from the API (other than a failed login) clears the session and sends the user to `/login` with "Your session has expired. Please log in again." After logging in, they return to the page they were on, including its search. The session also ends when the token's `exp` passes. A late 401 for a request sent with an older token never ends a newer session.
- Admins use only the admin area: after login, and on `/`, `/events` or `/bookings`, an ADMIN goes to `/admin/events`, and their nav shows only the Admin link. This is a UI rule; the backend is unchanged and still lets any logged-in user, admins included, book.
- The stored role only decides what the UI shows (the Admin link and page). The backend enforces it: a 403 shows "You need an admin account to do this." and does not log the user out.

### Known limitations

- **Started events cannot be managed by admins.** The admin page lists events through the upcoming-only search, because the API has no "all events" list. Events that have started cannot be edited, deleted or given more seats from the UI. The page says so.
- **No CORS for other origins.** The API sends no CORS headers. The frontend works through the Vite `/api` proxy (dev and preview) or behind a reverse proxy on the same origin, but not from another origin.
- **No pagination.** The events list, search and My Bookings show every matching row, because the API does not paginate.
- **No refresh token.** Sessions last as long as the JWT (1 hour by default). The user is then sent to the login page and must log in again.
- No `GET /api/auth/me` and no `GET /api/events/:id`. The client trusts the user stored at login, so a role change shows after the next login. The edit form is filled from the list row, so another admin's concurrent change can be stale until the list reloads.

## Screenshots

![Login page: a deep indigo panel with the Ticket Ghar logo and tagline beside the login form](docs/screenshots/login.png)

*Login: the split layout, with the brand panel on the left and the form on the right.*

![Events dashboard: the Upcoming events hero with the search and filter form, above the first event cards](docs/screenshots/events.png)

*Events dashboard: search and filters in the hero, then event cards with category colours.*

![Book tickets dialog for Rock Night Live: price per ticket, seats left, a ticket count picker, the total and a Confirm booking button](docs/screenshots/book-dialog.png)

*Booking: pick the number of tickets and see the total before confirming.*

![My bookings page: bookings drawn as tickets, one confirmed with a Cancel booking button and two cancelled](docs/screenshots/my-bookings.png)

*My Bookings: confirmed bookings can be cancelled before the event starts; cancelled ones show when.*

![Admin Manage events page: a table of upcoming events with code, event, date, price, seats and Edit, Add seats and Delete actions](docs/screenshots/admin.png)

*Admin: create events and edit, add seats to or delete upcoming ones.*

![Events dashboard on a phone: the hero with a Filters button and the first event card](docs/screenshots/mobile.png)

*Phone view: the filters fold behind a button and the cards stack in one column.*

## My AI Usage

### Tools used
- **Claude Code** (Anthropic): wrote most of the backend and frontend code and tests, one TDD cycle at a time.
- **Claude in claude.ai (chat)**: used as a planning and review partner. It helped me set up the workflow, review Claude Code's plans and commit summaries, decide whether to approve each cycle, and write the prompts I gave Claude Code.

### How I used them
1. **Rules first.** Before any code, I wrote a `CLAUDE.md` with the strict Red-Green-Refactor workflow, the commit message format, and the business rules from the assessment. Claude Code read it in every session.
2. **Plan before code.** Claude Code produced a backend plan (folder layout, Prisma schema, about 48 small TDD cycles). I reviewed it before approving and asked for changes: pin exact Prisma versions, use `Decimal` for all money maths, move "delete an event with bookings" after the booking cycles, skip Docker, and stop for my approval after each completed cycle. The same process was used for a separate frontend plan.
3. **One cycle at a time.** Each cycle had a `test:` commit (failing tests, run to show they fail) and a `feat:` commit, with `refactor:` commits where useful. I read each summary and checked the commit log before approving the next cycle. Every AI-assisted commit has a `Co-authored-by` trailer.
4. **Checking AI claims.** For database behaviour I asked Claude Code to confirm in a real run instead of trusting its memory, for example the exact error Prisma 7 throws for duplicate keys and foreign-key violations. For concurrency rules (last seats, duplicate emails and event codes, double cancel, add seats) I asked for tests that force a real race, plus mutation checks: temporarily break the code, confirm the tests fail, restore it.
5. **Design decisions by me.** I chose the stack, the colour palette, the admin-only area (admins land on the admin page and don't use the user pages), the app name, and what to leave out (pagination, rate limiting, refresh tokens, CORS), and I recorded these as known limitations.
6. **Transcripts.** All Claude Code session files and the claude.ai planning chat are in `prompts/` exactly as exported, with only credentials redacted. [If you added a share link, mention it here.]

### Where the AI got things wrong, and what I did
- **Seed script:** the first version overwrote an existing `admin@example.com` account's role and password, which I had told it not to do. I asked for a test-first redo that only creates what is missing.
- **Tests that could never pass:** several tests it wrote were wrong (a timer assertion, an element role clash, a helper that overwrote the event name). Each was fixed in its own `test:` commit before the implementation, so no GREEN commit contains test changes.
- **Races that didn't race:** early concurrency tests often passed without the requests ever overlapping. I had them rewritten with a barrier so only the database constraint decides the winner, and confirmed they fail when the protection is removed.
- **Early passes and miscounts:** some "failing" tests already passed and a few commit messages had wrong counts. I asked for these to be explained in the commit messages or corrected before pushing.
- **Late 401 bug:** a slow request returning 401 after a re-login could log out the new session; it was found during the frontend wrap-up and fixed test-first.

### Reflection
AI made me much faster, especially on repetitive parts such as validation, error mapping and test setup, and the small-cycle workflow kept the history readable. The main lesson is that the AI is confident even when it is wrong, so passing tests were not enough: I needed real runs against the database, mutation checks and a browser check of the UI. It also tended to produce tests that pass early, which only the RED step exposes. The design decisions and the final judgement on every cycle stayed mine, and I can explain each part of the code. If I did it again, I would write the wiring and a browser check into the plan earlier, and I would add backend CORS and pagination from the start.

### Results
- Backend: [719] tests, [98.6]% line coverage. Frontend: [597] tests, [98.8]% line coverage. (Update these numbers from your last test runs.)
