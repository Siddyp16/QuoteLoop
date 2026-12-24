# Changelog

All notable changes to QuoteLoop are documented in this file. The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/).

## [0.1.0] - 2026-12-24

### Added
- **Core domain & scheduling:** Pure immutable reducer (`lib/domain.ts`) with strict Zod v4 validation, integer-cent currency handling, DST-safe `@js-temporal/polyfill` 1/3/7-day scheduling, automatic cancellation on terminal states/archive/opt-out, and duplicate prevention.
- **Database & security:** Version-controlled Supabase PostgreSQL migration (`supabase/migrations/20261224000100_quoteloop.sql`) with composite `(workspace_id, ...)` foreign keys, strict RLS policies, server-only RPCs, optimistic concurrency (`version`), rate limiting, and completed follow-up immutability trigger.
- **Local demo mode:** Zero-credential `node:sqlite` workspace persistence with fictional sample data (`Evergreen Services`) and 14-day cookie-backed sessions.
- **Workspace UI:** Dashboard with charts & activity log, Quotes list with search/filter/sort/archive/CSV export, Customers directory, Follow-ups queue with message preview/copy/complete/simulate/snooze, Analytics view, Business Settings, JSON/CSV exports, proposed Pro plan summary, confirmed account/demo deletion, `⌘K` quick search, and responsive mobile drawer navigation.
- **Marketing & legal drafts:** Public landing page with fictional dashboard preview, workflow walkthrough, proposed \$19/month pricing, FAQ, and draft Privacy Policy / Terms of Service templates.
- **Testing & CI:** Vitest unit tests (`tests/domain.test.ts`, `tests/view.test.ts`), embedded PostgreSQL/RLS tests (`tests/database.test.ts`), Playwright E2E suite (`tests/e2e.spec.ts`), and GitHub Actions workflow (`.github/workflows/ci.yml`).
- **Documentation:** `README.md`, `AGENTS.md`, `ARCHITECTURE.md`, `SECURITY.md`, `ROADMAP.md`, `CHANGELOG.md`, `docs/database.md`, and `docs/deployment.md`.

### Notes
- Outbound email/SMS delivery and live Stripe billing remain disabled pending owner approval and pre-launch review.
