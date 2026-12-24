# AGENTS.md — QuoteLoop Engineering Guide

Guidance for engineers and automated coding agents working in this repository.

## Core Invariants (Do Not Break)

1. **Integer monetary storage:** Store and compute quote amounts strictly as integer `amountCents` (1 to `999_999_999_999`). Never use floating-point math for stored money. Parse user input with `parseAmountCents` in `lib/domain.ts`.
2. **Single deterministic domain reducer:** All state mutations must go through `applyAction(state, input, now)` in `lib/domain.ts`. It validates input with strict Zod schemas, returns an immutable next snapshot, increments `version` only when an activity is logged, and makes no-op retries idempotent.
3. **Timezone- and DST-safe scheduling:** Compute follow-up due dates using `@js-temporal/polyfill` in the workspace's IANA timezone so a 9:00 AM quote stays due at 9:00 AM across daylight-saving transitions.
4. **Strict multi-tenant isolation:**
   - Every table in `supabase/migrations/` carries `workspace_id` with composite foreign keys `(workspace_id, ...)` to prevent cross-tenant references.
   - Row Level Security (RLS) is enabled on all public tables with owner-only `SELECT` policies. Direct table writes and privileged RPCs are revoked from `anon` and `authenticated`.
   - All mutations execute through server-side routes using validated snapshots and `save_workspace` optimistic concurrency (`version`).
5. **Immutable completed receipts & append-only history:** Completed `follow_up_events` cannot be updated (enforced in both `lib/domain.ts` and a PostgreSQL trigger). Existing `activities` rows are preserved across saves and quote archives.
6. **CSV safety:** Always neutralize leading spreadsheet formula characters (`=`, `+`, `-`, `@`, full-width equivalents) via `csvCell` in `lib/export.ts`.
7. **Zero live external side effects by default:** Do not enable live email sending (Resend), SMS, production billing (Stripe), or public deployment without explicit owner approval and verified credentials.

## Verification Commands

Always run checks before finishing a change:

```bash
pnpm typecheck
pnpm test
pnpm build
pnpm test:e2e
```

If `node`/`pnpm` are not on your shell `PATH`, ensure Node `>= 24.0.0` and pnpm `11.x` are available. Local Playwright runs automatically use `/Applications/Google Chrome.app/Contents/MacOS/Google Chrome` when present outside CI to avoid redundant browser downloads.

## Scope Guardrails

Do not add deferred post-MVP features listed in `ROADMAP.md` (live outbound email/SMS, Gmail sync, customer acceptance portals, custom PDFs, third-party CRMs, team seats, or mobile apps) unless explicitly requested and approved.

## Repository Conventions

- Keep changes minimal and scoped to the task.
- Never commit `.env*` secrets, API keys, `.data/`, or real customer records.
- Do not fabricate test results, customer counts, testimonials, or compliance claims.
- Keep `README.md`, `ARCHITECTURE.md`, `SECURITY.md`, `ROADMAP.md`, and `docs/deployment.md` synchronized with actual code.
