# QuoteLoop Security Policy & Controls

> **Important disclaimer:** QuoteLoop is an early MVP (`0.1.0`). While security controls are implemented and tested locally, this application has **not** undergone an independent penetration test or formal legal/compliance audit. Do not represent it as production-certified or legally compliant until independently reviewed.

## Implemented Controls

### Authentication & Session Management
- **Hosted mode:** Uses Supabase Auth (no custom password storage). Email verification (`email_confirmed_at`) is required before loading or mutating a workspace.
- **Cookies:** Session cookies are set with `httpOnly: true`, `sameSite: "lax"`, and `secure: true` when `APP_ORIGIN` uses HTTPS.
- **Proxy refresh:** `proxy.ts` refreshes Supabase Auth sessions on protected routes and sets `Cache-Control: private, no-store`.
- **Destructive actions:** Account deletion requires typing `DELETE` and re-authenticating with the owner's current password before executing `delete_workspace_account`.

### Multi-Tenant Isolation
- **Application layer:** `/api/workspace` verifies session ownership and checks `body.workspaceId === state.id` (returns `403` on mismatch).
- **Database layer:** PostgreSQL Row Level Security (RLS) is enabled on every public table (`workspaces`, `business_settings`, `follow_up_schedules`, `message_templates`, `customers`, `quotes`, `follow_up_events`, `activities`) with owner-only `SELECT` policies.
- **Composite foreign keys:** Include `workspace_id` so cross-tenant links between quotes, customers, follow-ups, and activities fail at the database level (`23503`).
- **Locked-down writes:** Direct `INSERT`/`UPDATE`/`DELETE` grants and privileged RPCs are revoked from `anon` and `authenticated`. Only the server-side secret key executes write RPCs.

### Input Validation & Injection Protection
- **Strict Zod schemas:** Every API action uses `z.strictObject` / discriminated unions with length limits, email/phone/timezone checks, and integer bounds for `amountCents`.
- **Request size & type limits:** `POST /api/workspace` enforces `application/json` and rejects bodies over 64 KB (`413`).
- **Origin verification:** State-changing requests must match the configured `APP_ORIGIN` (or `localhost`/`127.0.0.1` in local demo mode).
- **SQL injection:** All PostgreSQL and SQLite queries use parameterized statements or typed JSON recordsets.
- **XSS protection:** React escapes rendered user content by default; no `dangerouslySetInnerHTML` is used.
- **CSV formula injection:** `lib/export.ts` prefixes cells starting with `=`, `+`, `-`, `@` (including full-width variants and leading whitespace/BOM) with a single quote.

### Rate Limiting, Headers & Auditability
- **Rate limiting:** Fixed-window counters in SQLite (demo) and `quoteloop_private.rate_limits` (Supabase) protect demo entry, authentication, account deletion, and workspace API requests.
- **Security headers (`next.config.ts`):** `X-Content-Type-Options: nosniff`, `Referrer-Policy: no-referrer`, `Permissions-Policy`, and `Content-Security-Policy` (`frame-ancestors 'none'; object-src 'none'; base-uri 'self'; form-action 'self'`). `X-Powered-By` is disabled.
- **Cron protection:** `/api/cron` requires `Authorization: Bearer <CRON_SECRET>` with a minimum 32-character secret compared via `crypto.timingSafeEqual`.
- **Audit trail:** Every state change appends an immutable `activities` record. Completed `follow_up_events` cannot be altered (blocked by PostgreSQL trigger `prevent_follow_up_replay`).

### Secrets & Environment Hygiene
- `.env*` files and `.data/` are ignored by `.gitignore`. Only `.env.example` (containing empty placeholders) is tracked.
- Never commit `SUPABASE_SECRET_KEY`, `CRON_SECRET`, future email/billing keys, or real customer data.

## Pre-Launch Security Review Checklist

Before commercial launch, complete and verify:
- [ ] Repeat Auth, email verification, password recovery, cross-account isolation, cron, and deletion tests against a disposable hosted Supabase project.
- [ ] Confirm `quoteloop_private` is excluded from Supabase Data API exposed schemas.
- [ ] Enable HTTPS-only hosting, configure a 32+ char `CRON_SECRET`, and verify production error monitoring does not log PII.
- [ ] Obtain legal review of the draft Privacy Policy (`app/privacy/page.tsx`) and Terms of Service (`app/terms/page.tsx`), including data retention and backup policies.
- [ ] Review customer consent, unsubscribe/opt-out enforcement, and sender domain verification (SPF/DKIM/DMARC) before enabling any live outbound email integration.
- [ ] Conduct an independent security review if handling high-value or regulated customer data.

## Reporting a Vulnerability

Before public launch, confirm a monitored security contact email (`siddharthpetrovic@gmail.com`) and response SLA.
