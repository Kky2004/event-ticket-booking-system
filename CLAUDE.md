# Event Ticket Booking System – Incubyte TDD Kata

## Stack
- backend/: Node.js + Express + TypeScript
  - Database: PostgreSQL via Prisma ORM (separate test database; never in-memory)
  - Auth: JWT (jsonwebtoken) + bcrypt for password hashing; roles: USER, ADMIN
  - Validation: zod
  - Tests: Jest + ts-jest + Supertest, coverage via `npm test -- --coverage`
- frontend/: React + TypeScript + Vite + Tailwind CSS
  - Routing: react-router-dom; HTTP: axios
  - Tests: Vitest + React Testing Library
- Dev machine: Windows, PowerShell (give PowerShell-compatible commands)

## Project structure (backend)
- src/routes → src/controllers → src/services → src/repositories (Prisma)
- src/middleware (auth, requireAdmin, error handler), src/validators, src/errors
- tests/ mirrors src/ (unit tests for services, integration tests for routes with Supertest)
- app.ts exports the Express app (no listen) so Supertest can import it; server.ts starts it

## Non-negotiable workflow
- STRICT TDD. For every feature:
  1. Write failing test(s) only → run them → show they fail → commit "test: ..." (RED)
  2. Minimal implementation → tests pass → commit "feat: ..." (GREEN)
  3. Refactor if useful → tests still pass → commit "refactor: ..."
- Never write implementation before its test. One small behaviour per cycle.
- Stop after each commit and wait for my approval before the next cycle.
- Every commit message ends with two blank lines, then:
  Co-authored-by: Claude <AI@users.noreply.github.com>
- Clean code: SOLID, strict TypeScript (no `any`), meaningful names, JSDoc on public functions,
  consistent JSON error format: { "error": { "code": "...", "message": "..." } }

## API
- POST /api/auth/register, POST /api/auth/login
- Events (protected): POST /api/events (admin), GET /api/events (upcoming),
  GET /api/events/search?name&venue&category&from&to&minPrice&maxPrice,
  PUT /api/events/:id (admin), DELETE /api/events/:id (admin)
- Bookings (protected): POST /api/events/:id/book { tickets },
  POST /api/events/:id/add-seats { seats } (admin),
  GET /api/bookings/me, POST /api/bookings/:id/cancel
- Event fields: id, eventCode (unique), name, venue, category (CONCERT|CONFERENCE|SPORTS|THEATRE),
  dateTime, ticketPrice, seatsAvailable

## Business rules (each must have tests)
- Unique event code on create AND update → 409 with clear error
- Tickets: integer >= 1 and <= seats available; on failure seats unchanged → 400
- Past events cannot be booked
- Booking stores user, event, tickets, totalPrice (price at booking time × tickets),
  bookedAt, status (CONFIRMED | CANCELLED)
- Cancel: only the owner (403 otherwise), only before the event starts, not twice;
  returns tickets to seats available
- Booking and cancellation run in a Prisma transaction so seat counts stay consistent
- Admin-only endpoints return 403 for normal users, 401 without a token

## Frontend commands (run in frontend/, PowerShell)
- npm install
- npm run dev              # http://localhost:5173, proxies /api to http://localhost:3000 (start the backend first)
- npm test                 # Vitest, run once
- npm run test:watch
- npm test -- --coverage
- npm run typecheck
- npm run lint
- npm run format:check
- npm run build            # type-check + production build to dist/
- npm run preview
- Frontend cycles: RED + GREEN commit per cycle, stop for approval at the end of each group (F1, F2, ...); see PLAN.md "Frontend plan".

## Frontend requirements
- Register/login forms, upcoming events dashboard, search & filter
- "Book" button with ticket count; disabled if sold out or event has started
- "My Bookings" page with Cancel on cancellable bookings
- Admin UI: add/update/delete events, add seats
- Responsive, visually polished Tailwind UI
