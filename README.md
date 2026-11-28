# ReturnDesk

A returns desk for a small online store. Support agents raise return/replacement
requests against orders, work them through a fixed lifecycle, attach notes, and
close them out.

**Live demo:** <YOUR DEPLOYED URL HERE>
**Repo:** <YOUR GITHUB URL HERE>

## Stack

- Next.js 14 (App Router) + React 18, all client-side pages under `app/`
- API written by hand as Next.js route handlers (`app/api/**`)
- PostgreSQL via the `pg` driver with plain SQL — filtering, sorting and paging
  all run in SQL
- Tailwind CSS
- JavaScript (CommonJS for `lib/` and `scripts/` so plain Node can run the
  seed/setup scripts; ESM `import` of those CJS modules works fine under Next)

## Setup from a clean machine

1. `npm install`
2. Create a PostgreSQL database (local, Docker, or a free Neon/Supabase
   project) and copy `.env.example` to `.env`, filling in `DATABASE_URL`.
3. `npm run db:setup` — creates the tables and indexes (idempotent).
4. `npm run db:seed` — wipes and refills the database with 35 requests across
   every status and every reason, most with notes, including removed rows.
5. `npm run dev` — open http://localhost:3000

Deploying: push to GitHub, import into Vercel, set `DATABASE_URL` in the
project's environment variables, redeploy.

## API

All endpoints return JSON. Success: `{ "data": ... , "meta"?: ... }`.
Failure: `{ "error": { "code", "message", "details?" } }` with an honest status
code (400 validation, 404 not found / removed, 409 rule conflict, 500 only for
the truly unexpected).

| Method | Path | What it does |
|---|---|---|
| GET | `/api/requests` | List. Query params `q` (reference/customer/email/order), `status`, `reason`, `sort` (`created_at`, `reference`, `customer_name`, `order_number`, `status`, prefix `-` for descending), `page`, `pageSize`. All filtering/paging in SQL. |
| POST | `/api/requests` | Create. Server generates the `RTN-YYYY-XXXXXX` reference. |
| GET | `/api/requests/:id` | One request with its notes oldest-first. 404 once removed. |
| PATCH | `/api/requests/:id` | Edit customer/item details — refused once decided (Rule 4). |
| DELETE | `/api/requests/:id` | Remove from desk — soft removal, only Open/Rejected (Rule 5). |
| POST | `/api/requests/:id/notes` | Append-only note (no edit/delete endpoint exists). |
| POST | `/api/requests/:id/transition` | `{ to, resolution?, refund_amount? }` — Rules 1 and 2. |

## How the five business rules are enforced (all server-side)

1. **Status flow** — `ALLOWED_TRANSITIONS` in `lib/constants.js` is the single
   source of truth; the transition handler refuses anything else with
   `409 ILLEGAL_TRANSITION`. Completed and Rejected map to no targets.
2. **Approval needs a resolution** — transitioning to Approved requires a
   resolution of Refund/Replacement/Store Credit; Refund requires
   `refund_amount > 0`; any other resolution requires the amount to be absent
   (400 with field-level details otherwise).
3. **One live request per item** — checked in the create/edit handlers *and*
   backed by a partial unique index in `db/schema.sql`, so even a race between
   two simultaneous creates is refused. Closed (Rejected/Completed) or removed
   rows are excluded by the index, so a new request becomes possible once the
   old one closes.
4. **Locked once decided** — PATCH refuses with `409 REQUEST_LOCKED` when the
   status is Approved/Rejected/Completed. Notes remain open at every stage.
5. **Removal** — DELETE only accepts Open/Rejected (`409 REMOVAL_NOT_ALLOWED`
   otherwise) and sets `removed_at`; the row stays in the database but is
   excluded from list and detail queries. Nothing is ever hard-deleted.

## Design decisions

- **Raw SQL over an ORM.** The assignment rewards filtering/sorting/paging
  done in SQL and real constraints; writing SQL directly made the partial
  unique index natural and keeps the query layer transparent. Chosen over
  Prisma because the schema is small and constraints were the point.
- **Partial unique index for Rule 3.** The check-then-insert pattern has a
  race; the index closes it. This is the only place the database, not the
  handler, can win an argument.
- **Soft delete for Rule 5.** `removed_at` keeps the audit trail the brief
  demands ("never destroy the record") while making removed rows invisible.
- **CommonJS shared modules.** `lib/constants.js`, `lib/db.js`,
  `lib/errors.js` are CJS so the Next route handlers and the plain-Node seed
  scripts share one source of truth for statuses, transitions and the pool.
- **One error shape everywhere.** `lib/errors.js` guarantees the client can
  always show the server's reason instead of swallowing it. Postgres unique
  violations (23505) map to 409 rather than 500.
- **Search debounced 300 ms** in the list UI; empty states, loading states,
  and error banners are explicit; the UI offers only transitions legal for the
  current status (defence in depth — the server enforces independently).

## Assumptions made (brief is ambiguous on these)

- A request can be **rejected from Open or from In Review**; the diagram only
  clearly forbids e.g. Open → Completed and anything out of final states.
- "Live" in Rule 3 also excludes removed rows, and matching is on exact
  (case-sensitive) order number + item name.
- The person raising a request is an agent, so the note author defaults to
  "Support Agent" but is editable.

## What is incomplete / what I would do next

- No authentication (out of scope for the brief; would add agent login and
  audit fields on notes).
- Removed rows are invisible everywhere; a future "archive" view could list
  them for compliance.
- Money is rendered in the UI with a fixed ₹ symbol; would store a currency
  per order in a real system.

## Time spent

Roughly 6–7 hours.
