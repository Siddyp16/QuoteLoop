# QuoteLoop database

Use a dedicated Supabase project running PostgreSQL 15 or newer. Apply the files in [supabase/migrations](../supabase/migrations) in filename order as the migration owner. Keep `quoteloop_private` outside the schemas exposed through the Data API. Require email verification in Supabase Auth. The local demonstration uses a separate SQLite store and needs no migration.

## Ownership and records

Each account in `auth.users` owns one row in `workspaces`. The unique owner foreign key is the source of truth for the owner-only `workspace_memberships` view. The view uses the caller's permissions. The sign-up trigger provisions defaults in the same transaction and the first migration provisions existing accounts too. The trigger uses Auth's ID for ownership and accepts business name, currency and time zone as display defaults from registration.

| Table                           | Relationship and purpose                                                                                                                                                           |
| ------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `business_settings`             | One row per workspace with contact details, default currency, time zone and reminder switches. Scheduled simulation starts off.                                                    |
| `follow_up_schedules`           | Three ordered steps per workspace. Enabled steps initially run 1, 3 and 7 local calendar days after a quote is sent.                                                               |
| `message_templates`             | One editable template per workspace and step.                                                                                                                                      |
| `customers`                     | Names, optional contact details and communication preferences. The `none` preference stops follow-ups.                                                                             |
| `quotes`                        | A quote belongs to a customer in the same workspace. Each workspace has its own quote numbers. Amounts use integer hundredths of the recorded currency. Archiving retains history. |
| `follow_up_events`              | One row per quote and schedule step. A completed event records the timestamp, method and message snapshot.                                                                         |
| `activities`                    | Append-only application history, optionally linked to the workspace's customer and quote.                                                                                          |
| `quoteloop_private.rate_limits` | Shared fixed-window counters keyed by a hash of a scope and subject. The next request can reclaim up to 100 expired entries.                                                       |

Composite foreign keys include `workspace_id` so a quote, event or activity cannot reference a record in another business. PostgreSQL stores instants as `timestamptz` and the read RPC formats them as UTC ISO strings. The application uses the workspace time zone when calculating due dates. A due quote is derived from the current time and pending events.

## Access and concurrency

Anonymous API clients receive no table or function grants. Authenticated clients can call `load_workspace()` and select their own rows under row-level security. The app refreshes and verifies the user with Supabase Auth before reading. The read RPC takes its identity from `auth.uid()` and returns the state and version from a single database snapshot.

The following RPCs require a server-only Supabase secret. The service role can bypass row-level security. The API must derive the user ID from a verified account, validate actions and compute the next state on the server.

- `save_workspace` compares the owner ID, workspace ID and prior version in one conditional update. It requires a one-step version increase. A conflict raises SQLSTATE `40001`. A constraint failure rolls back the version and all records. Existing activities are preserved.
- `due_workspaces` selects the oldest eligible workspaces for scheduled simulation. `load_workspace_for_job` loads each by owner ID. Concurrent workers may read the same version, but only one can commit. A unique key on workspace, quote and step prevents duplicate events. A database trigger protects completed receipts. Simulating a follow-up has no external side effect.
- `consume_limit` counts requests atomically. The first accepted request starts the window. Blocked requests leave the expiry time intact.
- `delete_workspace_account` deletes a verified owner from Auth, cascading through the workspace and its records. The server checks the typed confirmation and reauthenticates the same account before calling it. Deletion is permanent in the active database. Backup retention follows the provider's settings.

Public RPCs run with caller permissions. Privileged helpers run in the private schema with an empty search path and explicitly qualified objects. Review grants and the sign-up trigger when changing the schema. See [Supabase's row-level security guide](https://supabase.com/docs/guides/database/postgres/row-level-security) and [Auth user management guide](https://supabase.com/docs/guides/auth/managing-user-data).

## Verification and limits

Run `pnpm exec vitest run tests/database.test.ts`. The tests run migrations against transient PostgreSQL via PGlite. Fixtures supply the Supabase roles, a minimal Auth user table and a JWT subject for `auth.uid()`. Tests cover onboarding, tenant filtering across every relation, denied writes and privileged functions, invalid references, stale updates, duplicate prevention, job processing, rate limiting and deletion.

Before beta, repeat registration, verification, sign-in, recovery, two-account isolation, scheduled simulation and account deletion against a disposable Supabase project. This catches hosted Auth, PostgREST and role configuration differences. Verify backups and a restore before applying migrations to a populated project.

Reads and saves currently transfer a whole workspace. This suits the initial small-business workflow, with writes serialized per workspace. Measure payload size and latency as histories grow. Move to paginated reads and command-specific transactions before a high-volume rollout. A future live sender would also require a transactional outbox and provider-side idempotency.
