# QuoteLoop

**Never forget to follow up on a quote again.**

QuoteLoop is a focused B2B micro-SaaS for independent service businesses — mobile car detailers, auto detailing shops, landscapers, residential cleaners, pressure washers, window cleaners, and independent contractors. It gives solo owners and small crews (under 10 employees) one uncluttered workspace to track estimates, run consistent follow-up schedules, and see which quotes turn into accepted jobs.

> **Status:** Early MVP (`0.1.0`) — ready for local demonstration and controlled beta testing. Live outbound emails, production billing, and public deployment are intentionally disabled pending owner approval and external review.

## Core MVP Features

- **Dashboard:** Outstanding quote value, active quotes, follow-ups due, accepted quote value, acceptance rate, outcome donut chart, submission-vs-outstanding trend chart, upcoming follow-ups, and recent activity. Accepted value is clearly distinguished from completed sales or profit.
- **Quote Management:** Create, edit, draft/send, accept, decline, expire, archive/restore, search, filter by status, sort by date/value/follow-up priority, and export formula-safe CSV records.
- **Customer Directory:** Lightweight contact records with email/phone optionality, communication preferences (including opt-out), associated quotes, and activity history.
- **Follow-Up System:** Configurable 3-step schedule (default: **1, 3, and 7 local calendar days** after sending), timezone- and DST-aware due dates, editable message templates with placeholders (`[Customer Name]`, `[Service Description]`, `[Business Name]`), message previews, clipboard copy, manual completion, test-mode simulation, snoozing/rescheduling, duplicate prevention, and automatic cancellation on acceptance, decline, expiration, archive, opt-out, or disable.
- **Analytics:** Date-range and currency filters with cohort-based submission metrics, average quote amount, acceptance rate (decisions only), follow-up completion rate, and period outcome table.
- **Business Settings:** Business profile, currency, timezone, schedule & templates, simulation toggle, proposed plan overview, CSV/JSON workspace export, and confirmed account/demo deletion.
- **Marketing Site & Legal Drafts:** Public landing page with interactive-style fictional demo preview, workflow walkthrough, proposed pricing (**\$19/month**), FAQ, and clearly marked draft Privacy Policy and Terms of Service pages.

## Technology Stack

- **Framework:** Next.js 16 (App Router) + React 19 + TypeScript 5.9
- **Styling & UI:** Tailwind CSS v4, Radix UI (`@radix-ui/react-dialog`), Lucide icons, Inter Variable font
- **Validation & Time:** Zod v4, `@js-temporal/polyfill` (DST-safe wall-clock scheduling)
- **Database & Auth:** PostgreSQL with Supabase Auth and Row Level Security (`supabase/migrations/`)
- **Local Demo Mode:** Built-in `node:sqlite` store (`.data/demo.sqlite`) requiring zero external credentials or paid services
- **Local Database Testing:** `@electric-sql/pglite` (embedded PostgreSQL in Vitest)
- **Testing & CI:** Vitest, Playwright, GitHub Actions (`.github/workflows/ci.yml`)
- **Hosting & Future Services:** Vercel-compatible; Resend (future email) and Stripe (future billing) are intentionally not activated in `0.1.0`

## Prerequisites

- **Node.js** `>= 24.0.0` (uses built-in `node:sqlite`)
- **pnpm** `11.x`

## Quickstart (Local Demo Mode)

No `.env` file, database server, or external account is required:

```bash
pnpm install --frozen-lockfile
pnpm dev
```

Open `http://127.0.0.1:3000`, click **Try the demo** (or visit `/demo`), and click **Sign in to demo**. A fictional workspace ("Evergreen Services") is created in `.data/demo.sqlite` and linked via an HTTP-only cookie for up to 14 days. Signing out deletes the local demo workspace.

> **Important:** Outbound email/SMS delivery is disabled in demo mode. All follow-ups are previews or simulations only.

## Supabase Mode (Optional Hosted Setup)

Copy `.env.example` to `.env.local` and set all four required variables:

```bash
SUPABASE_URL=
SUPABASE_PUBLISHABLE_KEY=
SUPABASE_SECRET_KEY=
APP_ORIGIN=http://127.0.0.1:3000
```

Apply `supabase/migrations/20261224000100_quoteloop.sql` to a dedicated PostgreSQL 15+ Supabase project and require email verification in Supabase Auth. See [docs/deployment.md](docs/deployment.md) and [docs/database.md](docs/database.md) for full instructions.

## Available Scripts

| Command | Description |
| --- | --- |
| `pnpm dev` | Start the Next.js development server on `127.0.0.1:3000` |
| `pnpm build` | Build the production Next.js bundle |
| `pnpm start` | Serve the production build |
| `pnpm typecheck` | Run `next typegen` and `tsc --noEmit` |
| `pnpm test` | Run Vitest unit and embedded PostgreSQL/RLS tests |
| `pnpm test:e2e` | Run Playwright end-to-end tests |
| `pnpm simulate` | Trigger `/api/cron` once using `APP_ORIGIN` and `CRON_SECRET` |

## Project Structure

```text
app/
  page.tsx                 Marketing landing page
  [section]/page.tsx       Auth routes & workspace sections
  api/workspace/route.ts   Authenticated, version-checked workspace API
  api/cron/route.ts        Protected test-mode follow-up simulation worker
  auth/actions.ts          Demo entry, sign-out, auth & account deletion actions
  auth/callback/route.ts   Supabase PKCE callback
  privacy/ & terms/        Editable legal templates (marked draft for review)
  globals.css              Design tokens and responsive application styles
components/
  workspace.tsx            App shell, navigation rail, toolbar, toast, auto-sim hook
  dashboard.tsx            Dashboard KPIs, trend & outcome charts, analytics view
  lists.tsx                Quotes, Customers, and Follow-ups list views
  panels.tsx               Radix drawers/dialogs for details, forms, search, sign-out
  settings.tsx             Business profile, follow-up schedule, templates, exports
lib/
  domain.ts                Pure immutable reducer, Zod schemas, Temporal scheduler
  metrics.ts               Cohort-based reporting calculations
  export.ts                Formula-safe CSV exporter
  sample.ts                Fictional demo workspace seed data
  view.ts                  Formatting, filtering, sorting, and timezone helpers
  server/                  Config, local SQLite demo store, session & rate limiting
supabase/migrations/       Version-controlled PostgreSQL schema, RLS, and RPCs
tests/                     Domain, view, embedded PostgreSQL/RLS, and Playwright E2E tests
```

## Documentation

- [ARCHITECTURE.md](ARCHITECTURE.md) — System design, data flow, and concurrency model
- [SECURITY.md](SECURITY.md) — Security controls, tenant isolation, and pre-launch review notes
- [AGENTS.md](AGENTS.md) — Engineering invariants and guidelines for contributors and coding agents
- [ROADMAP.md](ROADMAP.md) — Phase status, known limitations, and deferred features
- [CHANGELOG.md](CHANGELOG.md) — Release history
- [docs/database.md](docs/database.md) — Schema, RLS policies, RPCs, and verification notes
- [docs/deployment.md](docs/deployment.md) — Supabase/Vercel deployment, estimated costs, and owner launch checklist
