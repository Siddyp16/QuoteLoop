import { Temporal } from "@js-temporal/polyfill";
import { z } from "zod";
import {
  currencies,
  type Action,
  type CustomerInput,
  type DisplayStatus,
  type FollowUp,
  type Quote,
  type Settings,
  type Workspace,
} from "./types";

export class DomainError extends Error {
  override name = "DomainError";
}

const maxAmountCents = 999_999_999_999;

export function parseAmountCents(input: string): number {
  const decimal = input.trim();
  if (!/^(?:\d+(?:\.\d{0,2})?|\.\d{1,2})$/.test(decimal)) {
    throw new DomainError("Use a positive amount with up to two decimal places.");
  }
  const [whole, fraction = ""] = decimal.split(".");
  const cents = Number(whole + fraction.padEnd(2, "0"));
  if (cents < 1 || cents > maxAmountCents) {
    throw new DomainError("Enter an amount between 0.01 and 9,999,999,999.99.");
  }
  return cents;
}

export function defaultSettings(): Settings {
  return {
    businessName: "My business",
    email: "",
    currency: "USD",
    timezone: "America/Los_Angeles",
    followUps: true,
    autoSimulate: false,
    schedule: [
      {
        days: 1,
        enabled: true,
        template:
          "Hi [Customer Name],\n\nI wanted to follow up on the quote for [Service Description]. Do you have any questions about the work or pricing?\n\nThanks,\n[Business Name]",
      },
      {
        days: 3,
        enabled: true,
        template:
          "Hi [Customer Name],\n\nWould you like to pick a date for [Service Description]? Let me know what works for you.\n\nThanks,\n[Business Name]",
      },
      {
        days: 7,
        enabled: true,
        template:
          "Hi [Customer Name],\n\nOne last check on the quote for [Service Description]. Feel free to get in touch if you’d like to revisit it later.\n\nThanks,\n[Business Name]",
      },
    ],
  };
}

const id = z.uuid("Invalid record ID.");
const name = z
  .string()
  .trim()
  .min(1, "Enter a name.")
  .max(120)
  .regex(/^[^\p{Cc}]*$/u);
const email = z
  .string()
  .trim()
  .max(254)
  .refine(
    (value) => !value || z.email().safeParse(value).success,
    "Enter a valid email address or leave it blank.",
  );
const currency = z.enum(currencies);
const customer = z.strictObject({
  name,
  email,
  phone: z
    .string()
    .trim()
    .max(40)
    .refine(
      (value) => !value || (/^[+()\d. x#/-]+$/i.test(value) && /\d/.test(value)),
      "Enter a phone number or leave it blank.",
    ),
  preference: z.enum(["email", "phone", "none"]),
});
const quote = z.strictObject({
  customerId: z.union([id, z.literal("")]),
  service: z
    .string()
    .trim()
    .min(1, "Enter the service.")
    .max(300)
    .regex(/^[^\0]*$/),
  amountCents: z.int().min(1, "Enter a positive quote amount.").max(maxAmountCents),
  currency,
  notes: z
    .string()
    .trim()
    .max(4000)
    .regex(/^[^\0]*$/),
  followUps: z.boolean(),
});
const settings = z.strictObject({
  businessName: name,
  email,
  currency,
  timezone: z
    .string()
    .max(100)
    .regex(/^[a-zA-Z][a-zA-Z0-9_+\-/]*$/)
    .refine((value) => {
      try {
        Temporal.Instant.fromEpochMilliseconds(0).toZonedDateTimeISO(value);
        return true;
      } catch {
        return false;
      }
    }, "Choose a valid time zone."),
  followUps: z.boolean(),
  autoSimulate: z.boolean(),
  schedule: z
    .array(
      z.strictObject({
        days: z.int().min(1).max(365),
        enabled: z.boolean(),
        template: z
          .string()
          .trim()
          .min(1, "Enter a message template.")
          .max(2000)
          .regex(/^[^\0]*$/),
      }),
    )
    .length(3)
    .refine((schedule) => {
      const enabled = schedule.filter((step) => step.enabled);
      return enabled.every((step, index) => !index || step.days > enabled[index - 1].days);
    }, "Use increasing day offsets for enabled follow-ups."),
});

const actionSchema = z.discriminatedUnion("type", [
  z.strictObject({ type: z.literal("customer"), id: id.optional(), customer }),
  z.strictObject({ type: z.literal("create"), quote, newCustomer: customer.optional(), sent: z.boolean() }),
  z.strictObject({ type: z.literal("edit"), id, quote }),
  z.strictObject({
    type: z.literal("status"),
    id,
    status: z.enum(["sent", "awaiting", "accepted", "declined", "expired"]),
  }),
  z.strictObject({ type: z.literal("archive"), id, archived: z.boolean() }),
  z.strictObject({ type: z.literal("snooze"), id, dueAt: z.iso.datetime({ offset: true }) }),
  z.strictObject({ type: z.literal("complete"), id, method: z.enum(["manual", "simulated"]) }),
  z.strictObject({ type: z.literal("settings"), settings }),
  z.strictObject({ type: z.literal("run") }),
]);

function findRecord<T extends { id: string }>(records: T[], recordId: string): T {
  const record = records.find((item) => item.id === recordId);
  if (!record) throw new DomainError("Record not found in this workspace.");
  return record;
}

export function isActive(quote: Quote): boolean {
  return !quote.archived && (quote.status === "sent" || quote.status === "awaiting");
}

export function statusOf(state: Workspace, quote: Quote, now = new Date()): DisplayStatus {
  if (
    isActive(quote) &&
    state.events.some(
      (event) =>
        event.quoteId === quote.id && event.status === "pending" && Date.parse(event.dueAt) <= now.getTime(),
    )
  )
    return "due";
  return quote.status;
}

export function previewMessage(state: Workspace, event: FollowUp): string {
  if (event.status === "completed") return event.message;
  const quote = findRecord(state.quotes, event.quoteId);
  const customer = findRecord(state.customers, quote.customerId);
  const replacements: Record<string, string> = {
    "[Customer Name]": customer.name,
    "[Service Description]": quote.service,
    "[Business Name]": state.settings.businessName,
  };
  const { template } = state.settings.schedule[event.step - 1];
  return template.replace(
    /\[(Customer Name|Service Description|Business Name)\]/g,
    (token) => replacements[token],
  );
}

function canFollowUp(state: Workspace, quote: Quote): boolean {
  return (
    isActive(quote) &&
    quote.followUps &&
    state.settings.followUps &&
    findRecord(state.customers, quote.customerId).preference !== "none"
  );
}

function scheduledTime(sentAt: string, settings: Settings, index: number): number {
  // Wall-clock days make a 9am quote due at 9am even over a daylight-saving change.
  return Temporal.Instant.from(sentAt)
    .toZonedDateTimeISO(settings.timezone)
    .add({ days: settings.schedule[index].days }).epochMilliseconds;
}

function syncEvents(state: Workspace, quote: Quote, now: Date, previousSettings?: Settings) {
  if (!quote.sentAt) return;
  const eligible = canFollowUp(state, quote);
  const events = state.events.filter((event) => event.quoteId === quote.id);
  for (const [index, rule] of state.settings.schedule.entries()) {
    const step = index + 1;
    const event = events.find((item) => item.step === step);
    if (event?.status === "completed") continue;
    if (!eligible || !rule.enabled) {
      if (event) event.status = "canceled";
      continue;
    }
    const time = scheduledTime(quote.sentAt, state.settings, index);
    if (event?.status === "pending") {
      // Preserve explicit snoozes when the default schedule is edited.
      if (
        previousSettings &&
        Date.parse(event.dueAt) === scheduledTime(quote.sentAt, previousSettings, index)
      ) {
        event.dueAt = new Date(time).toISOString();
      }
      continue;
    }
    // Re-enabling follow-ups never queues missed reminders retroactively.
    if (time <= now.getTime()) continue;
    const dueAt = new Date(time).toISOString();
    if (event) {
      event.status = "pending";
      event.dueAt = dueAt;
    } else {
      state.events.push({
        id: crypto.randomUUID(),
        quoteId: quote.id,
        step,
        dueAt,
        status: "pending",
        completedAt: null,
        method: null,
        message: "",
      });
    }
  }
}

function recordActivity(state: Workspace, at: string, text: string, quote?: Quote, customerId?: string) {
  state.activities.unshift({
    id: crypto.randomUUID(),
    at,
    text,
    quoteId: quote?.id ?? null,
    customerId: quote?.customerId ?? customerId ?? null,
  });
}

function addCustomer(state: Workspace, input: CustomerInput, at: string): string {
  const id = crypto.randomUUID();
  state.customers.unshift({ ...input, id, createdAt: at });
  recordActivity(state, at, "Customer added", undefined, id);
  return id;
}

function requirePending(state: Workspace, event: FollowUp): Quote {
  const quote = findRecord(state.quotes, event.quoteId);
  if (
    event.status !== "pending" ||
    !canFollowUp(state, quote) ||
    !state.settings.schedule[event.step - 1].enabled
  ) {
    throw new DomainError("This follow-up is no longer pending.");
  }
  return quote;
}

function complete(state: Workspace, event: FollowUp, method: "manual" | "simulated", at: string) {
  if (event.status === "completed") return;
  const quote = requirePending(state, event);
  event.message = previewMessage(state, event);
  event.completedAt = at;
  event.method = method;
  event.status = "completed";
  quote.status = "awaiting";
  const verb = method === "manual" ? "completed" : "simulated";
  recordActivity(state, at, `Follow-up ${event.step} ${verb} for #${quote.number}`, quote);
}

function update(state: Workspace, action: Action, now: Date) {
  const at = now.toISOString();
  switch (action.type) {
    case "customer": {
      if (!action.id) {
        addCustomer(state, action.customer, at);
        return;
      }
      const customer = findRecord(state.customers, action.id);
      const changedPreference = customer.preference !== action.customer.preference;
      Object.assign(customer, action.customer);
      if (changedPreference) {
        for (const quote of state.quotes) {
          if (quote.customerId === customer.id) syncEvents(state, quote, now);
        }
      }
      recordActivity(state, at, "Customer updated", undefined, customer.id);
      return;
    }
    case "create": {
      if (Boolean(action.quote.customerId) === Boolean(action.newCustomer)) {
        throw new DomainError("Choose one customer or enter a new customer.");
      }
      const customerId = action.newCustomer
        ? addCustomer(state, action.newCustomer, at)
        : findRecord(state.customers, action.quote.customerId).id;
      const number = state.quotes.reduce((max, quote) => Math.max(max, quote.number), 1000) + 1;
      const quote: Quote = {
        ...action.quote,
        customerId,
        id: crypto.randomUUID(),
        number,
        createdAt: at,
        sentAt: action.sent ? at : null,
        status: action.sent ? "sent" : "draft",
        archived: false,
      };
      state.quotes.unshift(quote);
      syncEvents(state, quote, now);
      recordActivity(
        state,
        at,
        action.sent ? `Quote #${number} marked as sent` : `Quote #${number} drafted`,
        quote,
      );
      return;
    }
    case "edit": {
      const quote = findRecord(state.quotes, action.id);
      if (quote.archived || (quote.status !== "draft" && !isActive(quote))) {
        throw new DomainError("Only open quotes can be edited.");
      }
      if (quote.sentAt && action.quote.customerId !== quote.customerId) {
        throw new DomainError("The customer cannot change after a quote is sent.");
      }
      findRecord(state.customers, action.quote.customerId);
      Object.assign(quote, action.quote);
      syncEvents(state, quote, now);
      recordActivity(state, at, `Quote #${quote.number} updated`, quote);
      return;
    }
    case "status": {
      const quote = findRecord(state.quotes, action.id);
      if (quote.status === action.status) return;
      const validChange = action.status === "sent" ? quote.status === "draft" : isActive(quote);
      if (quote.archived || !validChange)
        throw new DomainError("This status change is unavailable for the quote.");
      quote.status = action.status;
      if (action.status === "sent") quote.sentAt = at;
      syncEvents(state, quote, now);
      const label = action.status === "awaiting" ? "awaiting response" : action.status;
      recordActivity(state, at, `Quote #${quote.number} marked as ${label}`, quote);
      return;
    }
    case "archive": {
      const quote = findRecord(state.quotes, action.id);
      if (quote.archived === action.archived) return;
      quote.archived = action.archived;
      syncEvents(state, quote, now);
      recordActivity(state, at, `Quote #${quote.number} ${action.archived ? "archived" : "restored"}`, quote);
      return;
    }
    case "snooze": {
      const event = findRecord(state.events, action.id);
      const quote = requirePending(state, event);
      const time = Date.parse(action.dueAt);
      if (!Number.isFinite(time) || time <= now.getTime())
        throw new DomainError("Choose a future follow-up date.");
      if (time === Date.parse(event.dueAt)) return;
      event.dueAt = new Date(time).toISOString();
      recordActivity(state, at, `Follow-up ${event.step} rescheduled for #${quote.number}`, quote);
      return;
    }
    case "complete":
      complete(state, findRecord(state.events, action.id), action.method, at);
      return;
    case "settings": {
      const previous = state.settings;
      state.settings = action.settings;
      for (const quote of state.quotes) {
        if (isActive(quote)) syncEvents(state, quote, now, previous);
      }
      recordActivity(state, at, "Business settings updated");
      return;
    }
    case "run":
      for (const event of state.events) {
        if (event.status === "pending" && Date.parse(event.dueAt) <= now.getTime()) {
          complete(state, event, "simulated", at);
        }
      }
  }
}

export function applyAction(state: Workspace, input: unknown, now = new Date()): Workspace {
  const parsed = actionSchema.safeParse(input);
  if (!parsed.success) throw new DomainError(parsed.error.issues[0].message);
  if (parsed.data.type === "run" && !state.settings.autoSimulate) return state;
  const next = structuredClone(state);
  update(next, parsed.data, now);
  // Every mutation logs an activity. Retries with no effect retain the original version.
  if (next.activities.length === state.activities.length) return state;
  next.version++;
  return next;
}
