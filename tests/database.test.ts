import { readFileSync, readdirSync } from "node:fs";
import { randomUUID } from "node:crypto";
import { PGlite, type Transaction } from "@electric-sql/pglite";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { applyAction, defaultSettings } from "@/lib/domain";
import type { Workspace } from "@/lib/types";

// This is embedded PostgreSQL. Only Supabase's Auth identity and built-in roles
// are fixtures. All grants, constraints, RLS policies and RPCs come from SQL.
let db: PGlite;
const existingOwner = randomUUID();
const sentAt = new Date("2024-01-01T12:00:00.123Z");

async function signUp(
  metadata: Record<string, string> = {},
  id: string = randomUUID(),
) {
  await db.query(
    "insert into auth.users(id, email, raw_user_meta_data) values ($1, $2, $3)",
    [id, id + "@example.test", JSON.stringify(metadata)],
  );
  return id;
}

beforeAll(async () => {
  db = await PGlite.create();
  await db.exec(`
    create role anon;
    create role authenticated;
    create role service_role bypassrls;
    grant usage on schema public to anon, authenticated, service_role;
    create schema auth;
    create table auth.users (id uuid primary key, email text, raw_user_meta_data jsonb);
    create function auth.uid() returns uuid language sql stable as $$
      select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid
    $$;
    grant usage on schema auth to anon, authenticated, service_role;
    -- Exercise projects where Data API grants are permissive by default.
    alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
    alter default privileges in schema public grant execute on functions to anon, authenticated, service_role;
  `);
  await signUp({}, existingOwner);
  const migrations = new URL("../supabase/migrations/", import.meta.url);
  for (const file of readdirSync(migrations)
    .filter((name) => name.endsWith(".sql"))
    .sort()) {
    await db.exec(readFileSync(new URL(file, migrations), "utf8"));
  }
});

afterAll(async () => {
  await db?.close();
});

function asRole<T>(
  role: "anon" | "authenticated" | "service_role",
  run: (tx: Transaction) => Promise<T>,
  userId = "",
) {
  return db.transaction(async (tx) => {
    await tx.exec("set local role " + role);
    await tx.query("select set_config('request.jwt.claim.sub', $1, true)", [
      userId,
    ]);
    return run(tx);
  });
}

function load(userId: string) {
  return asRole(
    "authenticated",
    async (tx) => {
      const { rows } = await tx.query<{ data: Workspace }>(
        "select public.load_workspace() as data",
      );
      return rows[0].data;
    },
    userId,
  );
}

function save(userId: string, state: Workspace, version = state.version - 1) {
  return asRole("service_role", async (tx) => {
    const { rows } = await tx.query<{ version: number }>(
      "select public.save_workspace($1, $2, $3) as version",
      [userId, version, JSON.stringify(state)],
    );
    return rows[0].version;
  });
}

async function withQuote() {
  const userId = await signUp();
  const state = applyAction(
    await load(userId),
    {
      type: "create",
      sent: true,
      newCustomer: {
        name: "Test owner",
        email: "",
        phone: "",
        preference: "phone",
      },
      quote: {
        customerId: "",
        service: "Exterior wash",
        notes: "Door #3",
        currency: "CAD",
        amountCents: 999_999_999_999,
        followUps: true,
      },
    },
    sentAt,
  );
  expect(await save(userId, state)).toBe(1);
  return { userId, state };
}

describe("Supabase schema and authorization", () => {
  it("provisions both existing and new users without trusting metadata for ownership", async () => {
    const existing = await load(existingOwner);
    expect(existing).toMatchObject({
      version: 0,
      customers: [],
      quotes: [],
      events: [],
      activities: [],
      settings: {
        ...defaultSettings(),
        timezone: "UTC",
        email: existingOwner + "@example.test",
      },
    });
    const userId = await signUp({
      business_name: "New business",
      currency: "CAD",
      timezone: "America/Toronto",
      owner_id: existingOwner,
      workspace_id: existing.id,
    });
    const created = await load(userId);
    expect(created.id).not.toBe(existing.id);
    expect(created.settings).toMatchObject({
      businessName: "New business",
      timezone: "America/Toronto",
      currency: "CAD",
    });
    const invalid = await signUp({ timezone: "unknown", currency: "XYZ" });
    expect((await load(invalid)).settings).toMatchObject({
      timezone: "UTC",
      currency: "USD",
    });
  });

  it("filters each table and the membership view under authenticated RLS", async () => {
    const alice = await withQuote();
    const bob = await withQuote();
    const relations = [
      "workspaces",
      "workspace_memberships",
      "business_settings",
      "follow_up_schedules",
      "message_templates",
      "customers",
      "quotes",
      "follow_up_events",
      "activities",
    ];
    await asRole(
      "authenticated",
      async (tx) => {
        for (const relation of relations) {
          const key = relation === "workspaces" ? "id" : "workspace_id";
          const { rows } = await tx.query(
            `select distinct ${key} as tenant from public.${relation}`,
          );
          expect(rows, relation).toEqual([{ tenant: alice.state.id }]);
        }
        const { rows } = await tx.query(
          "select quoteloop_private.workspace_data($1) as data",
          [bob.userId],
        );
        expect(rows).toEqual([{ data: null }]);
      },
      alice.userId,
    );
    expect(await load("")).toBeNull();
    expect((await load(bob.userId)).quotes).toEqual(bob.state.quotes);
  });

  it("rejects anonymous reads and direct user writes, including privileged functions", async () => {
    const { userId, state } = await withQuote();
    const permissionDenied = { code: "42501" };
    for (const sql of [
      "select public.load_workspace()",
      "select * from public.customers",
    ]) {
      await expect(asRole("anon", (tx) => tx.query(sql))).rejects.toMatchObject(
        permissionDenied,
      );
    }
    for (const sql of [
      "update public.workspaces set version = 4",
      "delete from public.quotes",
      "insert into public.customers default values",
      "select public.save_workspace(auth.uid(), 1, '{}')",
      "select public.load_workspace_for_job(auth.uid())",
      "select public.due_workspaces()",
      "select public.delete_workspace_account(auth.uid())",
      "select public.consume_limit('fake', 1, 1)",
      "select * from quoteloop_private.rate_limits",
      "select quoteloop_private.persist_workspace(auth.uid(), 1, '{}')",
      "select quoteloop_private.delete_owner(auth.uid())",
    ]) {
      await expect(
        asRole("authenticated", (tx) => tx.query(sql), userId),
      ).rejects.toMatchObject(permissionDenied);
    }
    expect((await load(userId)).quotes).toEqual(state.quotes);
  });

  it("round-trips real commands and atomically rejects stale and mismatched saves", async () => {
    const { userId, state } = await withQuote();
    const snapshot = await load(userId);
    expect(snapshot).toEqual({
      ...state,
      activities: expect.arrayContaining(state.activities),
    });
    const changed = applyAction(snapshot, {
      type: "settings",
      settings: {
        ...snapshot.settings,
        businessName: "New name",
        schedule: [
          {
            enabled: true,
            days: 2,
            template: "Checking on [Service Description]",
          },
          { enabled: false, days: 2, template: "Disabled" },
          { enabled: true, days: 6, template: "Still interested?" },
        ],
      },
    });
    await expect(save(existingOwner, changed)).rejects.toMatchObject({
      code: "40001",
    });
    expect(await save(userId, changed)).toBe(2);
    await expect(save(userId, changed)).rejects.toMatchObject({
      code: "40001",
    });
    const refreshed = await load(userId);
    expect(refreshed.settings).toEqual(changed.settings);
    expect(refreshed.events).toEqual(expect.arrayContaining(changed.events));
    expect(refreshed.version).toBe(2);
  });

  it("prevents cross-workspace references and duplicate reminders, rolling back the entire save", async () => {
    const alice = await withQuote();
    const bob = await withQuote();
    for (const key of ["quotes", "events", "activities"] as const) {
      const bad = structuredClone(alice.state);
      bad.version++;
      bad.settings.businessName = "Should roll back";
      if (key === "quotes")
        bad.quotes[0].customerId = bob.state.customers[0].id;
      if (key === "events")
        bad.events.push({ ...bob.state.events[0], id: randomUUID() });
      if (key === "activities")
        bad.activities.push({ ...bob.state.activities[0], id: randomUUID() });
      await expect(save(alice.userId, bad)).rejects.toMatchObject({
        code: "23503",
      });
    }
    const duplicate = structuredClone(alice.state);
    duplicate.version++;
    duplicate.events.push({ ...duplicate.events[0], id: randomUUID() });
    await expect(save(alice.userId, duplicate)).rejects.toMatchObject({
      code: "23505",
    });
    const original = await load(alice.userId);
    expect(original.version).toBe(1);
    expect(original.settings).toEqual(alice.state.settings);
    expect(original.events).toHaveLength(3);
  });

  it("enforces database checks on monetary values, sent dates and completion metadata", async () => {
    const { userId, state } = await withQuote();
    const invalid = (change: (copy: Workspace) => void) => {
      const copy = structuredClone(state);
      copy.version++;
      change(copy);
      return expect(save(userId, copy)).rejects.toMatchObject({
        code: "23514",
      });
    };
    await invalid((copy) => {
      copy.quotes[0].amountCents = 0;
    });
    await invalid((copy) => {
      copy.quotes[0].amountCents = -1;
    });
    await invalid((copy) => {
      copy.quotes[0].sentAt = null;
    });
    await invalid((copy) => {
      copy.events[0].status = "completed";
    });
    await invalid((copy) => {
      copy.events[0].method = "manual";
    });
    expect((await load(userId)).version).toBe(1);
  });

  it("stores business edits, customer opt-outs and archived history without deleting records", async () => {
    const { userId, state } = await withQuote();
    const quote = state.quotes[0];
    const edited = applyAction(state, {
      type: "edit",
      id: quote.id,
      quote: {
        customerId: quote.customerId,
        service: "Wash & detail",
        amountCents: 21321,
        currency: quote.currency,
        notes: "Call first",
        followUps: true,
      },
    });
    await save(userId, edited);
    const changed = applyAction(await load(userId), {
      type: "customer",
      id: quote.customerId,
      customer: {
        name: "New customer name",
        email: "",
        phone: "",
        preference: "none",
      },
    });
    await save(userId, changed);
    await save(
      userId,
      applyAction(await load(userId), {
        type: "archive",
        id: quote.id,
        archived: true,
      }),
    );
    const saved = await load(userId);
    expect(saved.quotes[0]).toMatchObject({
      archived: true,
      service: "Wash & detail",
      amountCents: 21321,
      notes: "Call first",
    });
    expect(saved.customers[0]).toMatchObject({
      name: "New customer name",
      preference: "none",
    });
    expect(saved.events).toHaveLength(3);
    expect(saved.events.every((event) => event.status === "canceled")).toBe(
      true,
    );
    expect(saved.activities).toEqual(expect.arrayContaining(state.activities));
  });

  it("queues only simulation-enabled workspaces, then blocks completed event replay", async () => {
    const { userId, state } = await withQuote();
    const due = () =>
      asRole("service_role", async (tx) =>
        (
          await tx.query<{ user_id: string }>(
            "select * from public.due_workspaces()",
          )
        ).rows.map((row) => row.user_id),
      );
    expect(await due()).not.toContain(userId);
    const enabled = applyAction(state, {
      type: "settings",
      settings: { ...state.settings, autoSimulate: true },
    });
    await save(userId, enabled);
    expect(await due()).toContain(userId);
    const job = await asRole("service_role", async (tx) => {
      const { rows } = await tx.query<{ data: Workspace }>(
        "select public.load_workspace_for_job($1) as data",
        [userId],
      );
      return rows[0].data;
    });
    expect(job).toEqual(await load(userId));
    const processed = applyAction(job, { type: "run" });
    expect(
      processed.events.every((event) => event.status === "completed"),
    ).toBe(true);
    await save(userId, processed);
    expect(await due()).not.toContain(userId);
    const replay = structuredClone(job);
    replay.version = processed.version + 1;
    await expect(save(userId, replay)).rejects.toMatchObject({ code: "23514" });
    const accepted = applyAction(await load(userId), {
      type: "status",
      id: state.quotes[0].id,
      status: "accepted",
    });
    await save(userId, accepted);
    expect((await load(userId)).events).toEqual(processed.events);
  });

  it("cascades account deletion only within the verified owner's workspace", async () => {
    const alice = await withQuote();
    const bob = await withQuote();
    const remove = () =>
      asRole("service_role", (tx) =>
        tx.query("select public.delete_workspace_account($1)", [alice.userId]),
      );
    await remove();
    expect(await load(alice.userId)).toBeNull();
    await expect(remove()).rejects.toMatchObject({ code: "42501" });
    expect((await load(bob.userId)).events).toEqual(bob.state.events);
    const result = await db.query(
      "select * from public.activities where workspace_id = $1",
      [alice.state.id],
    );
    expect(result.rows).toEqual([]);
  });

  it("applies independent rate-limit buckets and recycles expired counters", async () => {
    const consume = (key: string) =>
      asRole("service_role", async (tx) => {
        const { rows } = await tx.query<{ ok: boolean }>(
          "select public.consume_limit($1, 2, 60) as ok",
          [key],
        );
        return rows[0].ok;
      });
    expect(await consume("a")).toBe(true);
    expect(await consume("a")).toBe(true);
    expect(await consume("a")).toBe(false);
    expect(await consume("b")).toBe(true);
    await db.exec(
      "update quoteloop_private.rate_limits set expires_at = now() - interval '1 minute'",
    );
    expect(await consume("a")).toBe(true);
    const result = await db.query(
      "select bucket, attempts from quoteloop_private.rate_limits",
    );
    expect(result.rows).toEqual([{ bucket: "a", attempts: 1 }]);
  });
});
