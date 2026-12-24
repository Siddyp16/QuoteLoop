import { describe, expect, it } from "vitest";
import {
  applyAction,
  defaultSettings,
  DomainError,
  parseAmountCents,
  previewMessage,
  statusOf,
} from "../lib/domain";
import { quotesCsv } from "../lib/export";
import { metrics } from "../lib/metrics";
import type { CustomerInput, QuoteInput, Workspace } from "../lib/types";

const sent = new Date("2026-03-07T17:00:00Z"); // 9am before the Pacific spring clock change.
const firstDue = new Date("2026-03-08T16:00:00Z");
const contact: CustomerInput = {
  name: "Sam Doe",
  email: "sam@example.test",
  phone: "",
  preference: "email",
};
const quote: QuoteInput = {
  customerId: "",
  currency: "USD",
  service: "Window cleaning",
  amountCents: 19045,
  notes: "",
  followUps: true,
};

function empty(): Workspace {
  return {
    id: crypto.randomUUID(),
    version: 0,
    settings: defaultSettings(),
    customers: [],
    quotes: [],
    events: [],
    activities: [],
  };
}

function withQuote(state: Workspace = empty(), overrides: Partial<QuoteInput> = {}, at: Date = sent) {
  return applyAction(
    state,
    { type: "create", newCustomer: contact, quote: { ...quote, ...overrides }, sent: true },
    at,
  );
}

describe("quotes and customers", () => {
  it("creates, edits, submits and accepts without mutating earlier revisions", () => {
    const original = empty();
    const directory = applyAction(original, { type: "customer", customer: contact }, sent);
    const customerId = directory.customers[0].id;
    const input = { ...quote, customerId };
    const draft = applyAction(directory, { type: "create", quote: input, sent: false }, sent);
    const id = draft.quotes[0].id;
    expect(draft.quotes[0]).toMatchObject({ status: "draft", number: 1001, sentAt: null });
    expect(draft.events).toHaveLength(0);
    expect(original.customers).toHaveLength(0);
    const edited = applyAction(draft, { type: "edit", id, quote: { ...input, amountCents: 20000 } }, sent);
    const submitted = applyAction(edited, { type: "status", id, status: "sent" }, sent);
    expect(draft.quotes[0].amountCents).toBe(19045);
    expect(submitted.quotes[0]).toMatchObject({
      status: "sent",
      sentAt: sent.toISOString(),
      amountCents: 20000,
    });
    expect(submitted.events).toHaveLength(3);
    expect(applyAction(submitted, { type: "status", id, status: "sent" }, sent)).toBe(submitted);
    const followed = applyAction(
      submitted,
      { type: "complete", id: submitted.events[0].id, method: "simulated" },
      firstDue,
    );
    expect(followed.quotes[0].status).toBe("awaiting");
    const accepted = applyAction(followed, { type: "status", id, status: "accepted" }, firstDue);
    expect(accepted.events.map((event) => event.status)).toEqual(["completed", "canceled", "canceled"]);
    expect(accepted.activities[0]).toMatchObject({ quoteId: id, customerId, at: firstDue.toISOString() });
    expect(accepted.version).toBe(6);
    expect(metrics(accepted, "USD", undefined, firstDue)).toMatchObject({
      outstandingCents: 0,
      activeCount: 0,
      acceptanceRate: 100,
      acceptedCents: 20000,
      completionRate: 100,
    });
  });

  it.each(["accepted", "declined", "expired"])("stops reminders for %s quotes", (status) => {
    const state = withQuote();
    const id = state.quotes[0].id;
    const closed = applyAction(state, { type: "status", id, status }, sent);
    expect(closed.events.every((event) => event.status === "canceled")).toBe(true);
    expect(() =>
      applyAction(closed, { type: "complete", id: state.events[0].id, method: "manual" }, sent),
    ).toThrow(DomainError);
    expect(() => applyAction(closed, { type: "status", id, status: "sent" }, sent)).toThrow(DomainError);
    expect(() =>
      applyAction(closed, { type: "edit", id, quote: { ...quote, customerId: state.customers[0].id } }, sent),
    ).toThrow(DomainError);
  });

  it("preserves archive history and restores only future follow-ups", () => {
    const state = withQuote();
    const id = state.quotes[0].id;
    const archived = applyAction(state, { type: "archive", id, archived: true }, sent);
    expect(archived.events.every((item) => item.status === "canceled")).toBe(true);
    expect(metrics(archived, "USD", undefined, firstDue).submittedCount).toBe(0);
    const restored = applyAction(archived, { type: "archive", id, archived: false }, firstDue);
    expect(restored.events.map((e) => e.status)).toEqual(["canceled", "pending", "pending"]);
    expect(restored.events.map((e) => e.id)).toEqual(state.events.map((e) => e.id));
    expect(restored.activities).toHaveLength(state.activities.length + 2);
  });
});

describe("follow-ups", () => {
  it("uses local calendar days across both DST boundaries and derives due status at the exact instant", () => {
    const state = withQuote();
    expect(state.events.map((event) => event.dueAt)).toEqual([
      firstDue.toISOString(),
      "2026-03-10T16:00:00.000Z",
      "2026-03-14T16:00:00.000Z",
    ]);
    expect(statusOf(state, state.quotes[0], new Date(firstDue.getTime() - 1))).toBe("sent");
    expect(statusOf(state, state.quotes[0], firstDue)).toBe("due");
    const autumn = withQuote(empty(), {}, new Date("2026-10-31T16:00:00Z"));
    expect(autumn.events[0].dueAt).toBe("2026-11-01T17:00:00.000Z");
  });

  it("applies schedule and time zone changes while respecting snoozes and disabled steps", () => {
    const state = withQuote();
    const id = state.events[0].id;
    const dueAt = "2026-03-09T10:00:00.000Z";
    const snoozed = applyAction(state, { type: "snooze", id, dueAt }, firstDue);
    expect(statusOf(snoozed, snoozed.quotes[0], firstDue)).toBe("sent");
    const settings = defaultSettings();
    settings.timezone = "Asia/Kolkata";
    settings.schedule[1].days = 4;
    settings.schedule[2].enabled = false;
    const updated = applyAction(snoozed, { type: "settings", settings }, firstDue);
    expect(updated.events[0].dueAt).toBe(dueAt);
    expect(updated.events[1].dueAt).toBe("2026-03-11T17:00:00.000Z");
    expect(updated.events[2].status).toBe("canceled");
    expect(() =>
      applyAction(updated, { type: "snooze", id, dueAt: "2020-01-01T00:00:00Z" }, firstDue),
    ).toThrow(DomainError);
  });

  it("applies opt-outs to all of a customer's quotes and accepts phone-only records", () => {
    const phoneContact = { ...contact, preference: "phone", email: "", phone: "+1 (555) 123-1234" };
    const state = applyAction(
      empty(),
      { type: "create", quote, newCustomer: phoneContact, sent: true },
      sent,
    );
    const id = state.customers[0].id;
    const both = applyAction(
      state,
      { type: "create", quote: { ...quote, customerId: id }, sent: true },
      sent,
    );
    const unrelated = withQuote(both);
    const optedOut = applyAction(
      unrelated,
      { type: "customer", id, customer: { ...phoneContact, preference: "none" } },
      sent,
    );
    expect(optedOut.events.filter((event) => event.status === "canceled")).toHaveLength(6);
    expect(optedOut.events.filter((event) => event.status === "pending")).toHaveLength(3);
    const additional = applyAction(
      optedOut,
      { type: "create", quote: { ...quote, customerId: id }, sent: true },
      sent,
    );
    expect(additional.events).toHaveLength(9);
  });

  it("cancels a quote's follow-ups separately from the business-wide switch", () => {
    const state = withQuote(withQuote());
    const { id, customerId } = state.quotes[0];
    const one = applyAction(
      state,
      { type: "edit", id, quote: { ...quote, customerId, followUps: false } },
      sent,
    );
    expect(one.events.filter((event) => event.status === "pending")).toHaveLength(3);
    const all = applyAction(
      one,
      { type: "settings", settings: { ...state.settings, followUps: false, autoSimulate: true } },
      sent,
    );
    expect(all.events.every((event) => event.status === "canceled")).toBe(true);
    expect(applyAction(all, { type: "run" }, firstDue)).toBe(all);
  });

  it("simulates due tasks only when enabled and tolerates repeated runs or completions", () => {
    const state = withQuote();
    expect(applyAction(state, { type: "run" }, firstDue)).toBe(state);
    const auto = applyAction(
      state,
      { type: "settings", settings: { ...state.settings, autoSimulate: true } },
      sent,
    );
    expect(applyAction(auto, { type: "run" }, sent)).toBe(auto);
    const ran = applyAction(auto, { type: "run" }, firstDue);
    expect(ran.events[0]).toMatchObject({
      status: "completed",
      method: "simulated",
      completedAt: firstDue.toISOString(),
    });
    expect(ran.events[1].status).toBe("pending");
    expect(applyAction(ran, { type: "run" }, firstDue)).toBe(ran);
    expect(applyAction(ran, { type: "complete", id: ran.events[0].id, method: "manual" }, firstDue)).toBe(
      ran,
    );
  });

  it("renders placeholders once and saves the completed preview despite later edits", () => {
    const state = withQuote(empty(), { service: "[Customer Name] $& windows" });
    const settings = defaultSettings();
    settings.businessName = "Sam's team";
    settings.schedule[0].template = "[Customer Name] / [Service Description] / [Business Name]";
    const custom = applyAction(state, { type: "settings", settings }, sent);
    const message = "Sam Doe / [Customer Name] $& windows / Sam's team";
    expect(previewMessage(custom, custom.events[0])).toBe(message);
    const completed = applyAction(
      custom,
      { type: "complete", id: custom.events[0].id, method: "manual" },
      firstDue,
    );
    const reverted = applyAction(completed, { type: "settings", settings: defaultSettings() }, firstDue);
    expect(previewMessage(reverted, reverted.events[0])).toBe(message);
    expect(reverted.events[0].method).toBe("manual");
  });
});

describe("reporting and exports", () => {
  it("uses only submitted quotes of the selected currency and period", () => {
    const active = withQuote(empty(), { amountCents: 30000 });
    const completed = applyAction(
      active,
      { type: "complete", method: "manual", id: active.events[0].id },
      firstDue,
    );
    let state = withQuote(completed, { amountCents: 10000 });
    for (const status of ["accepted", "declined", "expired"]) {
      state = withQuote(state, { amountCents: 50000 });
      state = applyAction(state, { type: "status", id: state.quotes[0].id, status }, firstDue);
    }
    state = withQuote(state, { currency: "GBP" });
    state = withQuote(state, {}, new Date("2025-01-01T00:00Z"));
    state = applyAction(state, { type: "create", quote, sent: false, newCustomer: contact }, sent);
    expect(metrics(state, "USD", sent, firstDue)).toEqual({
      submittedCount: 5,
      totalCents: 190000,
      activeCount: 2,
      outstandingCents: 40000,
      acceptedCents: 50000,
      declinedCount: 2,
      averageCents: 38000,
      acceptanceRate: 33,
      dueCount: 1,
      completionRate: 50,
    });
    expect(metrics(state, "GBP", sent, firstDue).submittedCount).toBe(1);
    expect(metrics(state, "EUR", sent, firstDue)).toMatchObject({
      submittedCount: 0,
      averageCents: 0,
      acceptanceRate: 0,
      completionRate: 0,
    });
  });

  it("includes archived records, escapes quotes, preserves exact cents and blocks CSV formulas", () => {
    const state = withQuote(empty(), {
      service: 'Car, "premium"',
      notes: "=1+1\nsecond line",
      amountCents: 5,
    });
    const csv = quotesCsv(state, firstDue);
    expect(csv).toContain('"Car, ""premium""","0.05","USD","due"');
    expect(csv).toContain('"\'=1+1\nsecond line"');
    expect(csv).toContain(`"${firstDue.toISOString()}"`);
    const archived = applyAction(
      state,
      { type: "archive", id: state.quotes[0].id, archived: true },
      firstDue,
    );
    expect(quotesCsv(archived, firstDue)).toContain('"yes","yes","\'=1+1');
  });
});

describe("server input validation", () => {
  it("converts decimal strings to exact integer cents", () => {
    expect(parseAmountCents("0.29")).toBe(29);
    expect(parseAmountCents(" 10.1 ")).toBe(1010);
    expect(parseAmountCents(".09")).toBe(9);
    expect(parseAmountCents("9999999999.99")).toBe(999999999999);
    for (const bad of ["", "NaN", "0", "-1", "1e5", "1.333", "10000000000", "1,234", "."]) {
      expect(() => parseAmountCents(bad)).toThrow(DomainError);
    }
  });

  it("rejects invalid amounts, malformed fields and foreign workspace references", () => {
    const state = withQuote();
    const other = withQuote();
    const schedule = defaultSettings().schedule;
    schedule[1].days = 1;
    for (const input of [
      { type: "customer", customer: { ...contact, email: "bad" } },
      { type: "customer", customer: { ...contact, name: "  " } },
      { type: "create", quote: { ...quote, amountCents: 1.5 }, newCustomer: contact, sent: true },
      { type: "create", quote: { ...quote, amountCents: -5 }, newCustomer: contact, sent: true },
      { type: "create", quote: { ...quote, customerId: other.customers[0].id }, sent: true },
      { type: "create", quote, newCustomer: contact, sent: true, workspaceId: other.id },
      { type: "settings", settings: { ...state.settings, schedule } },
      { type: "settings", settings: { ...state.settings, timezone: "Mars/Space" } },
      { type: "archive", id: other.quotes[0].id, archived: true },
      { type: "complete", id: other.events[0].id, method: "manual" },
      { type: "complete", id: state.events[0].id, method: "email" },
    ]) {
      expect(() => applyAction(state, input, sent)).toThrow(DomainError);
    }
    expect(state.version).toBe(1);
  });
});
