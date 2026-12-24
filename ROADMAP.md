# QuoteLoop Roadmap

## Completed Phases (`0.1.0` MVP)

### Phase 1 — Foundation
- [x] Next.js 16, React 19, TypeScript, Tailwind CSS v4, and Radix Dialog setup
- [x] Light-neutral / dark-navy / teal design system with responsive mobile layouts
- [x] Normalized multi-tenant PostgreSQL schema, RLS policies, triggers, and RPCs
- [x] Local zero-credential demo mode backed by `node:sqlite`
- [x] Supabase Auth flows (register, login, logout, email verification, recovery, password reset)

### Phase 2 — Core MVP
- [x] Dashboard with real-data KPIs, trend chart, outcome donut chart, follow-up queue, and activity log
- [x] Quote management (create, edit, draft/send, accept, decline, expire, archive/restore, search, filter, sort, CSV export)
- [x] Customer directory with optional contact info, preferences, opt-out handling, and history
- [x] Follow-up system (1/3/7-day default schedule, DST-safe timing, custom intervals, editable templates, message previews, copy, manual complete, test-mode simulation, snooze/reschedule, auto-cancellation, duplicate prevention)
- [x] Analytics page with date-range & currency filters and cohort outcome table
- [x] Business settings, JSON/CSV exports, proposed plan panel, and confirmed deletion flow
- [x] Fictional sample workspace seed (`Evergreen Services`)

### Phase 3 — Marketing & Infrastructure
- [x] Public landing page with fictional dashboard preview, workflow walkthrough, pricing (\$19/mo proposed), FAQ, and draft legal pages
- [x] `.env.example`, `/api/cron` simulation worker, and `scripts/simulate.mjs`
- [x] GitHub Actions CI workflow (`.github/workflows/ci.yml`)
- [x] Deployment, cost estimation, database, architecture, and security documentation

### Phase 4 — Quality Assurance
- [x] Domain unit tests, view/filter/sort tests, embedded PostgreSQL/RLS tests
- [x] Playwright E2E tests covering full quote lifecycle, security checks, and mobile viewport
- [x] Production build and typecheck verification

---

## Known Limitations & Technical Debt

| Priority | Area | Limitation / Note |
| --- | --- | --- |
| High | Storage scaling | `load_workspace` / `save_workspace` transfer the full workspace JSON snapshot per request. Sufficient for small solo businesses; move to paginated reads and command-specific SQL transactions before high-volume growth. |
| High | Hosted verification | Supabase Auth, email verification, password reset, and PostgREST grants have been verified via embedded PGlite; they still must be smoke-tested against a real disposable Supabase project before beta. |
| Medium | Follow-up steps | Schedule is fixed to 3 configurable steps (any step can be enabled/disabled). Variable-length sequences are deferred until user feedback justifies them. |
| Medium | Outbound delivery | Follow-up emails are simulated/previewed only. Users copy messages into their own email or phone app. |
| Medium | Error monitoring | Errors currently log to server console (`console.error`). Add a privacy-safe hosted error tracker before public beta. |
| Low | Git initialization | Configure local `git config user.name` and `user.email` before creating the initial commit and pushing to GitHub. |
| Low | Billing UI | Subscription status card is informational only; no Stripe checkout or webhook handler is active yet. |

---

## Next Priorities — Beta Testing & Commercial Launch

1. **Hosted Supabase smoke test:** Provision a staging Supabase project, apply migrations, and test registration, verification, recovery, two-account isolation, simulation cron, and account deletion.
2. **Closed beta with 5–10 service businesses:** Recruit solo detailers, cleaners, landscapers, or contractors to validate the 2-minute onboarding, quote workflow, and follow-up cadence.
3. **Legal & privacy sign-off:** Replace bracketed placeholders in `app/privacy/page.tsx` and `app/terms/page.tsx` and obtain legal review.
4. **Pricing validation:** Confirm willingness to pay **\$19/month** (with optional 14-day free trial) before integrating live billing.
5. **Approved live email pilot (optional):** Once validated, add a transactional outbox, provider-side idempotency, verified sending domain (Resend), explicit opt-in consent, and one-click unsubscribe before turning on automated sending.

---

## Explicitly Deferred Features (Do Not Build Yet)

Per product scope, the following are deferred until validated by paying customers:

- Live automated email follow-ups
- SMS integrations
- Gmail integrations
- Customer quote acceptance links
- Custom branded quote PDFs
- Third-party CRM integrations
- Team management / multi-seat roles
- Recurring customer reminders
- Referral programs
- Advanced reporting / revenue attribution
- Native mobile applications
