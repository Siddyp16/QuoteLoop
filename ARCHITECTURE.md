# QuoteLoop Architecture

QuoteLoop is a single-repository Next.js App Router application designed for simplicity, deterministic behavior, low operating cost, and strict multi-tenant isolation.

## High-Level Components

```text
Browser (React 19)
  ├── Marketing & Legal Pages (app/page.tsx, app/privacy, app/terms)
  └── Workspace Client Shell (components/workspace.tsx)
        ├── Navigation, Dashboard/Analytics, Quotes, Customers, Follow-ups, Settings
        ├── Accessible Radix Dialogs/Drawers (components/panels.tsx)
        └── POST /api/workspace  ──► Server Validation (Zod) + applyAction()
                                       ├── Demo Mode: node:sqlite (.data/demo.sqlite)
                                       └── Hosted Mode: Supabase Auth + PostgreSQL RPCs
Scheduler (scripts/simulate.mjs / Vercel Cron)
  └── GET /api/cron (Bearer CRON_SECRET) ──► Simulates due follow-ups only
```

## Domain State Machine (`lib/domain.ts`)

All workspace state transitions execute inside the pure `applyAction(state, input, now)` function:

- **Input validation:** Strict Zod v4 schemas reject unknown keys, malformed UUIDs, negative or non-integer cents, invalid timezones, and out-of-order schedule steps.
- **Quote statuses:** `draft`, `sent`, `awaiting`, `accepted`, `declined`, `expired`. The UI status **`due`** (`Follow-up due`) is derived dynamically by comparing pending follow-up `dueAt` timestamps against the current time.
- **Status transitions:**
  - `draft` → `sent` (sets `sentAt` and schedules eligible follow-up events)
  - `sent` / `awaiting` → `awaiting`, `accepted`, `declined`, or `expired`
  - Terminal statuses (`accepted`, `declined`, `expired`) and archived quotes cancel all remaining pending follow-ups and cannot be edited or re-sent.
- **Follow-up scheduling:** Uses `@js-temporal/polyfill` to add calendar days in the workspace's IANA timezone, preserving local wall-clock time across DST changes. Editing the default schedule preserves explicit manual snoozes. Re-enabling follow-ups never retroactively queues past-due steps.
- **Message rendering:** Replaces `[Customer Name]`, `[Service Description]`, and `[Business Name]` in a single pass. Completed events store a snapshot of the rendered message so future template edits never rewrite history.

## Dual Persistence Layer

The same domain logic runs against two storage backends selected automatically by `lib/server/config.ts`:

### 1. Local Demo Mode (`lib/server/demo.ts`)
- Active when `VERCEL`, `SUPABASE_URL`, `SUPABASE_SECRET_KEY`, and `SUPABASE_PUBLISHABLE_KEY` are unset.
- Stores each browser session's workspace in `.data/demo.sqlite` (`node:sqlite`, WAL mode) keyed by a SHA-256 hash of an HTTP-only random cookie (`quoteloop_demo`, 14-day lifetime).
- Uses SQLite `version` checks for optimistic concurrency and a `limits` table for rate limiting.

### 2. Supabase PostgreSQL Mode (`supabase/migrations/`)
- One workspace per `auth.users` account, provisioned automatically by a `SECURITY DEFINER` trigger (`quoteloop_private.on_signup`).
- Composite foreign keys include `workspace_id` across `customers`, `quotes`, `follow_up_events`, and `activities`.
- `load_workspace()` reads a single MVCC snapshot under caller permissions (`auth.uid()`).
- `save_workspace()` runs server-side with the Supabase secret key, atomically incrementing `version` only when `id`, `owner_id`, and `p_expected_version` match (otherwise raises SQLSTATE `40001`).
- See [docs/database.md](docs/database.md) for table definitions, indexes, triggers, and RPC permissions.

## Analytics & Cohort Semantics (`lib/metrics.ts`)

Metrics evaluate unarchived quotes **submitted within the selected date window** and matching the **selected currency**:

- **Outstanding value:** Sum of `amountCents` for active (`sent` or `awaiting`) quotes.
- **Accepted value:** Sum of `amountCents` for `accepted` quotes (agreement prior to work/payment — never presented as profit or completed revenue).
- **Acceptance rate:** `accepted / (accepted + declined + expired)` — undecided quotes are excluded from the denominator.
- **Follow-up completion rate:** `completed / (completed + currentlyDue)`.

## Scheduled Simulation Worker (`app/api/cron/route.ts`)

- Protected by constant-time comparison (`timingSafeEqual`) against `CRON_SECRET` (minimum 32 characters).
- Processes up to 50 eligible workspaces where `autoSimulate` is enabled and at least one follow-up is overdue.
- Retries up to 3 times on optimistic concurrency conflicts in Supabase mode.
- **Never delivers external emails or SMS messages.**

## Notable Departures from Preferred Stack

- **`node:sqlite` for local demo mode:** Chosen so the demo runs out of the box on Node 24 with zero external services, credentials, or Docker containers.
- **`@electric-sql/pglite` for database tests:** Runs the real PostgreSQL migration SQL, RLS policies, triggers, and RPCs directly inside Vitest without requiring a hosted Supabase project.
- **No shadcn/ui code-generation wrapper:** Lightweight custom CSS tokens (`app/globals.css`) paired with `@radix-ui/react-dialog` keep bundle size and dependencies minimal while preserving accessible dialog behavior.
- **Resend and Stripe deferred:** Outbound email and live billing require owner approval, account setup, and legal/compliance review before activation.
