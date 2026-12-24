import { describe, expect, it } from "vitest";
import { applyAction, defaultSettings } from "@/lib/domain";
import { findQuotes, money, startDate } from "@/lib/view";
import type { Workspace } from "@/lib/types";

const baseNow = new Date("2026-06-10T17:00:00.000Z");

function buildWorkspace(): Workspace {
  let state: Workspace = {
    id: crypto.randomUUID(),
    version: 0,
    settings: defaultSettings(),
    customers: [],
    quotes: [],
    events: [],
    activities: [],
  };

  state = applyAction(
    state,
    {
      type: "create",
      sent: true,
      newCustomer: {
        name: "Alpha Detailing Client",
        email: "alpha@example.test",
        phone: "",
        preference: "email",
      },
      quote: {
        customerId: "",
        service: "Ceramic coating",
        amountCents: 120000,
        currency: "USD",
        notes: "",
        followUps: true,
      },
    },
    new Date("2026-06-01T16:00:00.000Z"),
  );

  state = applyAction(
    state,
    {
      type: "create",
      sent: true,
      newCustomer: {
        name: "Beta Lawn Client",
        email: "beta@example.test",
        phone: "555-0199",
        preference: "phone",
      },
      quote: {
        customerId: "",
        service: "Spring lawn cleanup",
        amountCents: 35000,
        currency: "USD",
        notes: "",
        followUps: true,
      },
    },
    new Date("2026-06-09T18:00:00.000Z"),
  );

  state = applyAction(
    state,
    {
      type: "create",
      sent: false,
      newCustomer: {
        name: "Gamma Cleaning Client",
        email: "",
        phone: "",
        preference: "email",
      },
      quote: {
        customerId: "",
        service: "Deep house cleaning",
        amountCents: 55000,
        currency: "USD",
        notes: "",
        followUps: true,
      },
    },
    new Date("2026-06-10T12:00:00.000Z"),
  );

  return state;
}

describe("quote search, filtering, sorting, and formatting", () => {
  it("searches by customer name, service description, and quote number", () => {
    const state = buildWorkspace();
    const byCustomer = findQuotes(
      state,
      { query: "beta", status: "", sort: "new", archived: false },
      baseNow,
    );
    expect(byCustomer).toHaveLength(1);
    expect(byCustomer[0].service).toBe("Spring lawn cleanup");

    const byService = findQuotes(
      state,
      { query: "ceramic", status: "", sort: "new", archived: false },
      baseNow,
    );
    expect(byService).toHaveLength(1);
    expect(byService[0].amountCents).toBe(120000);

    const byNumber = findQuotes(
      state,
      { query: "#1003", status: "", sort: "new", archived: false },
      baseNow,
    );
    expect(byNumber).toHaveLength(1);
    expect(byNumber[0].status).toBe("draft");
  });

  it("filters by derived status including due, sent, draft, and archived", () => {
    let state = buildWorkspace();
    const dueQuotes = findQuotes(
      state,
      { query: "", status: "due", sort: "new", archived: false },
      baseNow,
    );
    expect(dueQuotes).toHaveLength(1);
    expect(dueQuotes[0].service).toBe("Ceramic coating");

    const sentQuotes = findQuotes(
      state,
      { query: "", status: "sent", sort: "new", archived: false },
      baseNow,
    );
    expect(sentQuotes).toHaveLength(1);
    expect(sentQuotes[0].service).toBe("Spring lawn cleanup");

    state = applyAction(
      state,
      { type: "archive", id: dueQuotes[0].id, archived: true },
      baseNow,
    );
    const archivedQuotes = findQuotes(
      state,
      { query: "", status: "", sort: "new", archived: true },
      baseNow,
    );
    expect(archivedQuotes).toHaveLength(1);
    expect(archivedQuotes[0].id).toBe(dueQuotes[0].id);
  });

  it("sorts quotes by newest, oldest, highest value, and next follow-up priority", () => {
    const state = buildWorkspace();

    const newest = findQuotes(
      state,
      { query: "", status: "", sort: "new", archived: false },
      baseNow,
    );
    expect(newest.map((q) => q.number)).toEqual([1003, 1002, 1001]);

    const oldest = findQuotes(
      state,
      { query: "", status: "", sort: "old", archived: false },
      baseNow,
    );
    expect(oldest.map((q) => q.number)).toEqual([1001, 1002, 1003]);

    const byValue = findQuotes(
      state,
      { query: "", status: "", sort: "value", archived: false },
      baseNow,
    );
    expect(byValue.map((q) => q.amountCents)).toEqual([120000, 55000, 35000]);

    const byDue = findQuotes(
      state,
      { query: "", status: "", sort: "due", archived: false },
      baseNow,
    );
    expect(byDue.map((q) => q.number)).toEqual([1001, 1002, 1003]);
  });

  it("formats currency and calculates timezone-aware period start dates", () => {
    expect(money(1900, "USD")).toBe("$19");
    expect(money(1950, "USD")).toBe("$19.50");
    const start = startDate(7, new Date("2026-06-10T17:00:00.000Z"), "America/Los_Angeles");
    expect(start.toISOString()).toBe("2026-06-04T07:00:00.000Z");
  });
});
