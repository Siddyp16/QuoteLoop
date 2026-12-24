# QuoteLoop Deployment Guide & Launch Checklist

> **Do not deploy publicly, activate live billing, or send real customer communications without explicit owner approval.**

## 1. Environment Variables

| Variable | Required | Purpose |
| --- | --- | --- |
| `SUPABASE_URL` | Hosted mode | Supabase project URL |
| `SUPABASE_PUBLISHABLE_KEY` | Hosted mode | Supabase anon/publishable key |
| `SUPABASE_SECRET_KEY` | Hosted mode | Server-only secret key (**never expose to browser**) |
| `APP_ORIGIN` | Hosted mode | Canonical HTTPS origin (e.g., `https://app.quoteloop.example`) |
| `CRON_SECRET` | Optional | 32+ character random bearer token protecting `GET /api/cron` |

Leaving all four Supabase/`APP_ORIGIN` variables unset enables local demo mode (`node:sqlite`).

## 2. Supabase Setup (Hosted Mode)

1. Create a dedicated Supabase project (PostgreSQL 15+).
2. Apply migrations in filename order from `supabase/migrations/`:
   - `20261224000100_quoteloop.sql`
3. In **Settings → API**, confirm `quoteloop_private` is **not** in the exposed schemas list.
4. In **Authentication → Providers → Email**, require **email verification** before sign-in.
5. In **Authentication → URL Configuration**:
   - Set **Site URL** to `APP_ORIGIN`.
   - Add `<APP_ORIGIN>/auth/callback` and `<APP_ORIGIN>/auth/callback?recovery=1` to **Redirect URLs**.
6. Smoke-test registration, email verification, sign-in, password reset, two-account isolation, and account deletion on a staging project before inviting beta users.

## 3. Vercel Deployment

1. Import the GitHub repository into Vercel.
2. Configure Node.js version `24.x` (matches `package.json` `engines`).
3. Build command: `pnpm build` (default). Install command: `pnpm install --frozen-lockfile`.
4. Add environment variables from Section 1 (`SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_SECRET_KEY`, `APP_ORIGIN`, `CRON_SECRET`).
5. Deploy to a preview/staging URL first and verify security headers, auth redirect URLs, and workspace isolation.

## 4. Scheduled Simulation Worker (Optional)

The protected endpoint `GET /api/cron` simulates due follow-ups **only** for workspaces where the owner turned on test-mode automatic simulation. It sends no emails or texts.

Run once manually or from an external scheduler:

```bash
APP_ORIGIN=https://your-deployment.example \
CRON_SECRET=your-32-plus-char-random-secret \
pnpm simulate
```

## 5. Future Integrations (Not Active in `0.1.0`)

- **Resend (Email):** Requires verified sending domain (SPF/DKIM/DMARC), transactional outbox table, idempotency keys, explicit customer consent records, unsubscribe link handling, and owner approval.
- **Stripe (Billing):** Requires business entity/account verification, tax configuration, webhook signature verification, test-mode trial validation, refund/cancellation terms, and owner approval.

## 6. Estimated Monthly Operating Costs

*Estimates are approximate and subject to provider pricing changes; confirm current pricing before purchasing.*

| Service | Early Beta / Low Traffic | Small Paid Launch (~50–250 workspaces) |
| --- | --- | --- |
| **Vercel** | \$0/mo (Hobby) | \$20/mo (Pro) |
| **Supabase** | \$0/mo (Free tier; pauses when idle) | \$25/mo (Pro, daily backups, no auto-pause) |
| **Custom domain** | ~\$1–\$2/mo (~\$12–\$20/yr) | ~\$1–\$2/mo |
| **Resend (future)** | \$0/mo (free tier, disabled in MVP) | \$0–\$20/mo depending on email volume |
| **Stripe (future)** | \$0/mo fixed | ~2.9% + \$0.30 per successful card charge |
| **Estimated total** | **~\$1–\$2/mo** | **~\$46–\$67/mo** + payment processing fees |

At the proposed **\$19/month** subscription price, roughly **3–4 paying customers** cover the fixed infrastructure baseline for a small launch.

## 7. Owner Approvals & Commercial Launch Checklist

Before launching publicly to paying customers:

- [ ] **GitHub & Ownership:** Confirm repository ownership, configure Git identity, and enable branch protection on `main` requiring CI checks.
- [ ] **Hosting & Database Accounts:** Approve creation/ownership of production Supabase and Vercel accounts (and recurring costs above).
- [ ] **Domain & Legal:** Register domain, replace bracketed placeholders in `app/privacy/page.tsx` and `app/terms/page.tsx`, and obtain legal review.
- [ ] **Security & Isolation QA:** Run hosted two-account isolation, password reset, rate-limit, and deletion tests on staging.
- [ ] **Monitoring & Backups:** Enable uptime/error monitoring (privacy-safe) and verify database backup/restore procedure.
- [ ] **Beta Feedback:** Test with prospective service businesses and resolve critical UX or data issues.
- [ ] **Billing Approval:** Approve final pricing, trial length, refund policy, taxes, and Stripe account setup.
- [ ] **Outbound Email Approval:** Explicitly approve live email activation only after sender verification, consent rules, and opt-out flows are implemented and tested.
