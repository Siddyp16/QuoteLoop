"use client";

import * as Dialog from "@radix-ui/react-dialog";
import { useActionState, useMemo, useState } from "react";
import {
  AlertTriangle,
  Archive,
  ArchiveRestore,
  CalendarClock,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  Edit3,
  ExternalLink,
  LogOut,
  Mail,
  Phone,
  Plus,
  Search,
  Send,
  Sparkles,
  UserPlus,
  X,
  XCircle,
} from "lucide-react";
import { Temporal } from "@js-temporal/polyfill";
import {
  DomainError,
  isActive,
  parseAmountCents,
  previewMessage,
  statusOf,
} from "@/lib/domain";
import {
  currencies,
  type Currency,
  type CustomerInput,
  type FollowUp,
  type Quote,
} from "@/lib/types";
import {
  customerFor,
  date,
  dateTime,
  inZone,
  labels,
  money,
  pending,
  quoteFor,
  type Section,
} from "@/lib/view";
import { deleteAccount, signOut } from "@/app/auth/actions";
import { ActivityLog } from "./dashboard";
import { Badge, Empty, Person, type Panel, useDesk } from "./desk";
import { FollowUpRow, QuoteRow } from "./lists";
import { Navigation } from "./workspace";

function toLocalInputValue(iso: string, zone: string) {
  const zdt = inZone(iso, zone);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${zdt.year}-${pad(zdt.month)}-${pad(zdt.day)}T${pad(zdt.hour)}:${pad(zdt.minute)}`;
}

function fromLocalInputValue(local: string, zone: string): string {
  const pdt = Temporal.PlainDateTime.from(local);
  return pdt.toZonedDateTime(zone).toInstant().toString();
}

function addDaysInZone(baseIso: string, days: number, zone: string): string {
  return inZone(baseIso, zone).add({ days }).toInstant().toString();
}

function formatCentsInput(cents: number) {
  return (cents / 100).toFixed(2);
}

function QuoteDetail({ id }: { id: string }) {
  const { state, now, busy, open, save } = useDesk();
  const quote = state.quotes.find((item) => item.id === id);
  if (!quote) return <Empty title="Quote not found" />;
  const customer = customerFor(state, quote.customerId);
  const displayStatus = statusOf(state, quote, now);
  const active = isActive(quote);
  const canEdit = !quote.archived && (quote.status === "draft" || active);
  const events = state.events
    .filter((event) => event.quoteId === quote.id)
    .sort((a, b) => a.step - b.step);
  const activities = state.activities.filter((activity) => activity.quoteId === quote.id);
  const zone = state.settings.timezone;

  return (
    <div className="dialog-body stack">
      <div className="detail-header">
        <div>
          <span className="detail-kicker">Quote #{quote.number}</span>
          <h3>{quote.service}</h3>
        </div>
        <div className="detail-amount">
          <strong>{money(quote.amountCents, quote.currency)}</strong>
          <Badge quote={quote} />
        </div>
      </div>

      {quote.archived && (
        <div className="notice">
          This quote is archived. History is preserved, and reminders remain paused unless restored.
        </div>
      )}

      <div className="action-strip">
        {!quote.archived && quote.status === "draft" && (
          <button
            className="btn primary"
            disabled={busy}
            onClick={() =>
              save({ type: "status", id: quote.id, status: "sent" }, `Quote #${quote.number} marked as sent`, () => ({
                type: "quote",
                id: quote.id,
              }))
            }
          >
            <Send size={15} /> Mark as sent
          </button>
        )}
        {active && (
          <>
            <button
              className="btn primary"
              disabled={busy}
              onClick={() =>
                save(
                  { type: "status", id: quote.id, status: "accepted" },
                  `Quote #${quote.number} marked accepted`,
                  () => ({ type: "quote", id: quote.id }),
                )
              }
            >
              <CheckCircle2 size={15} /> Mark accepted
            </button>
            <button
              className="btn"
              disabled={busy}
              onClick={() =>
                save(
                  { type: "status", id: quote.id, status: "declined" },
                  `Quote #${quote.number} marked declined`,
                  () => ({ type: "quote", id: quote.id }),
                )
              }
            >
              <XCircle size={15} /> Mark declined
            </button>
            <button
              className="btn"
              disabled={busy}
              onClick={() =>
                save(
                  { type: "status", id: quote.id, status: "expired" },
                  `Quote #${quote.number} marked expired`,
                  () => ({ type: "quote", id: quote.id }),
                )
              }
            >
              <Clock size={15} /> Mark expired
            </button>
            {quote.status === "sent" && (
              <button
                className="btn"
                disabled={busy}
                onClick={() =>
                  save(
                    { type: "status", id: quote.id, status: "awaiting" },
                    `Quote #${quote.number} marked awaiting response`,
                    () => ({ type: "quote", id: quote.id }),
                  )
                }
              >
                Awaiting response
              </button>
            )}
          </>
        )}
        {canEdit && (
          <button
            className="btn"
            disabled={busy}
            onClick={() => open({ type: "quoteForm", id: quote.id })}
          >
            <Edit3 size={15} /> Edit
          </button>
        )}
        <button
          className="btn"
          disabled={busy}
          onClick={() =>
            save(
              { type: "archive", id: quote.id, archived: !quote.archived },
              quote.archived ? `Quote #${quote.number} restored` : `Quote #${quote.number} archived`,
              () => ({ type: "quote", id: quote.id }),
            )
          }
        >
          {quote.archived ? <ArchiveRestore size={15} /> : <Archive size={15} />}
          {quote.archived ? "Restore" : "Archive"}
        </button>
      </div>

      <dl className="detail-grid">
        <div>
          <dt>Customer</dt>
          <dd>
            <button
              type="button"
              className="inline-link"
              onClick={() => open({ type: "customer", id: customer.id })}
            >
              {customer.name} <ExternalLink size={13} />
            </button>
            {customer.preference === "none" && (
              <span className="subtle"> (opted out of follow-ups)</span>
            )}
          </dd>
        </div>
        <div>
          <dt>Status</dt>
          <dd>{labels[displayStatus]}</dd>
        </div>
        <div>
          <dt>Created</dt>
          <dd>{dateTime(quote.createdAt, zone)}</dd>
        </div>
        <div>
          <dt>Sent</dt>
          <dd>{quote.sentAt ? dateTime(quote.sentAt, zone) : "Not sent yet"}</dd>
        </div>
        <div>
          <dt>Follow-ups</dt>
          <dd>
            {quote.followUps && state.settings.followUps && customer.preference !== "none"
              ? "Enabled"
              : "Disabled"}
          </dd>
        </div>
        <div>
          <dt>Currency</dt>
          <dd>{quote.currency}</dd>
        </div>
      </dl>

      {quote.notes && (
        <div className="detail-block">
          <h4>Internal notes</h4>
          <p className="notes-box">{quote.notes}</p>
        </div>
      )}

      <div className="detail-block">
        <h4>Follow-up schedule</h4>
        {events.length ? (
          <div className="panel records compact-records">
            {events.map((event) => (
              <FollowUpRow key={event.id} event={event} />
            ))}
          </div>
        ) : (
          <p className="subtle">
            {quote.status === "draft"
              ? "Mark this quote as sent to generate follow-up tasks."
              : "No follow-up tasks scheduled for this quote."}
          </p>
        )}
      </div>

      <div className="detail-block">
        <h4>Quote history</h4>
        <ActivityLog items={activities} />
      </div>
    </div>
  );
}

function QuoteForm({ id, customerId }: { id?: string; customerId?: string }) {
  const { state, busy, error, setError, open, save } = useDesk();
  const existing: Quote | undefined = id ? state.quotes.find((item) => item.id === id) : undefined;
  const editing = Boolean(existing);
  const lockedCustomer = Boolean(existing?.sentAt);

  const [createNewCustomer, setCreateNewCustomer] = useState(
    !editing && !customerId && state.customers.length === 0,
  );
  const [selectedCustomerId, setSelectedCustomerId] = useState(
    existing?.customerId ?? customerId ?? state.customers[0]?.id ?? "",
  );
  const [newCustomer, setNewCustomer] = useState<CustomerInput>({
    name: "",
    email: "",
    phone: "",
    preference: "email",
  });
  const [service, setService] = useState(existing?.service ?? "");
  const [amount, setAmount] = useState(existing ? formatCentsInput(existing.amountCents) : "");
  const [currency, setCurrency] = useState<Currency>(
    existing?.currency ?? state.settings.currency,
  );
  const [notes, setNotes] = useState(existing?.notes ?? "");
  const [followUps, setFollowUps] = useState(existing?.followUps ?? true);

  async function submitQuote(sent: boolean) {
    setError("");
    let amountCents: number;
    try {
      amountCents = parseAmountCents(amount);
    } catch (err) {
      setError(err instanceof DomainError ? err.message : "Enter a valid quote amount.");
      return;
    }

    if (editing && existing) {
      await save(
        {
          type: "edit",
          id: existing.id,
          quote: {
            customerId: existing.sentAt ? existing.customerId : selectedCustomerId,
            service,
            amountCents,
            currency,
            notes,
            followUps,
          },
        },
        `Quote #${existing.number} updated`,
        () => ({ type: "quote", id: existing.id }),
      );
      return;
    }

    if (!createNewCustomer && !selectedCustomerId) {
      setError("Choose a customer or add a new one.");
      return;
    }

    await save(
      {
        type: "create",
        sent,
        newCustomer: createNewCustomer ? newCustomer : undefined,
        quote: {
          customerId: createNewCustomer ? "" : selectedCustomerId,
          service,
          amountCents,
          currency,
          notes,
          followUps,
        },
      },
      sent ? "Quote created and marked as sent" : "Quote saved as draft",
      (data) => ({ type: "quote", id: data.quotes[0].id }),
    );
  }

  return (
    <form
      className="dialog-body stack"
      onSubmit={(event) => {
        event.preventDefault();
        void submitQuote(true);
      }}
    >
      {!editing && (
        <div className="segmented" role="group" aria-label="Customer selection mode">
          <button
            type="button"
            aria-pressed={!createNewCustomer}
            disabled={state.customers.length === 0}
            onClick={() => setCreateNewCustomer(false)}
          >
            Existing customer
          </button>
          <button
            type="button"
            aria-pressed={createNewCustomer}
            onClick={() => setCreateNewCustomer(true)}
          >
            <UserPlus size={14} /> New customer
          </button>
        </div>
      )}

      {createNewCustomer && !editing ? (
        <div className="inline-card stack">
          <label className="field">
            <span>Customer name</span>
            <input
              required
              maxLength={120}
              placeholder="e.g. Jordan Rivera"
              value={newCustomer.name}
              onChange={(e) => setNewCustomer({ ...newCustomer, name: e.target.value })}
            />
          </label>
          <div className="field-grid">
            <label className="field">
              <span>Email (optional)</span>
              <input
                type="email"
                maxLength={254}
                placeholder="customer@example.com"
                value={newCustomer.email}
                onChange={(e) => setNewCustomer({ ...newCustomer, email: e.target.value })}
              />
            </label>
            <label className="field">
              <span>Phone (optional)</span>
              <input
                type="tel"
                maxLength={40}
                placeholder="(555) 234-5678"
                value={newCustomer.phone}
                onChange={(e) => setNewCustomer({ ...newCustomer, phone: e.target.value })}
              />
            </label>
          </div>
          <label className="field">
            <span>Communication preference</span>
            <select
              value={newCustomer.preference}
              onChange={(e) =>
                setNewCustomer({
                  ...newCustomer,
                  preference: e.target.value as CustomerInput["preference"],
                })
              }
            >
              <option value="email">Email</option>
              <option value="phone">Phone</option>
              <option value="none">Opted out (no follow-ups)</option>
            </select>
          </label>
        </div>
      ) : (
        <label className="field">
          <span>Customer</span>
          <select
            required
            disabled={lockedCustomer}
            value={selectedCustomerId}
            onChange={(e) => setSelectedCustomerId(e.target.value)}
          >
            <option value="" disabled>
              Select a customer…
            </option>
            {state.customers
              .slice()
              .sort((a, b) => a.name.localeCompare(b.name, "en"))
              .map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                  {c.preference === "none" ? " (opted out)" : ""}
                </option>
              ))}
          </select>
          {lockedCustomer && <small>Customer cannot be changed after a quote is sent.</small>}
        </label>
      )}

      <label className="field">
        <span>Service description</span>
        <input
          required
          maxLength={300}
          placeholder="e.g. Full exterior wash & ceramic sealant"
          value={service}
          onChange={(e) => setService(e.target.value)}
        />
      </label>

      <div className="field-grid">
        <label className="field">
          <span>Quote amount</span>
          <input
            required
            inputMode="decimal"
            placeholder="250.00"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
          />
        </label>
        <label className="field">
          <span>Currency</span>
          <select
            value={currency}
            onChange={(e) => setCurrency(e.target.value as Currency)}
          >
            {currencies.map((code) => (
              <option key={code} value={code}>
                {code}
              </option>
            ))}
          </select>
        </label>
      </div>

      <label className="field">
        <span>Internal notes (optional)</span>
        <textarea
          rows={3}
          maxLength={4000}
          placeholder="Vehicle model, square footage, access code, or pricing breakdown…"
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
        />
      </label>

      <label className="toggle-row">
        <input
          type="checkbox"
          checked={followUps}
          onChange={(e) => setFollowUps(e.target.checked)}
        />
        <span>
          <strong>Schedule follow-up reminders</strong>
          <small>
            Creates reminders using your default schedule once marked sent. Stops automatically when
            accepted, declined, or expired.
          </small>
        </span>
      </label>

      {error && (
        <p role="alert" className="error">
          {error}
        </p>
      )}

      <div className="dialog-actions">
        <button type="button" className="btn" disabled={busy} onClick={() => open(null)}>
          Cancel
        </button>
        {!editing && (
          <button
            type="button"
            className="btn"
            disabled={busy}
            onClick={() => void submitQuote(false)}
          >
            Save as draft
          </button>
        )}
        <button type="submit" className="btn primary" disabled={busy}>
          {busy ? "Saving…" : editing ? "Save changes" : "Create & mark sent"}
        </button>
      </div>
    </form>
  );
}

function CustomerDetail({ id }: { id: string }) {
  const { state, open } = useDesk();
  const customer = state.customers.find((item) => item.id === id);
  if (!customer) return <Empty title="Customer not found" />;
  const quotes = state.quotes.filter((quote) => quote.customerId === customer.id);
  const activities = state.activities.filter((activity) => activity.customerId === customer.id);
  const zone = state.settings.timezone;

  return (
    <div className="dialog-body stack">
      <div className="detail-header">
        <Person
          customer={customer}
          sub={`Added ${date(customer.createdAt, zone, { month: "short", day: "numeric", year: "numeric" })}`}
        />
        <div className="flex gap-2">
          <button
            className="btn"
            onClick={() => open({ type: "customerForm", id: customer.id })}
          >
            <Edit3 size={15} /> Edit
          </button>
          <button
            className="btn primary"
            onClick={() => open({ type: "quoteForm", customerId: customer.id })}
          >
            <Plus size={15} /> New quote
          </button>
        </div>
      </div>

      <dl className="detail-grid">
        <div>
          <dt>Email</dt>
          <dd>
            {customer.email ? (
              <span className="inline-meta">
                <Mail size={14} /> {customer.email}
              </span>
            ) : (
              "—"
            )}
          </dd>
        </div>
        <div>
          <dt>Phone</dt>
          <dd>
            {customer.phone ? (
              <span className="inline-meta">
                <Phone size={14} /> {customer.phone}
              </span>
            ) : (
              "—"
            )}
          </dd>
        </div>
        <div>
          <dt>Communication preference</dt>
          <dd className="capitalize">
            {customer.preference === "none" ? "Opted out (no follow-ups)" : customer.preference}
          </dd>
        </div>
        <div>
          <dt>Total quotes</dt>
          <dd>{quotes.length}</dd>
        </div>
      </dl>

      <div className="detail-block">
        <h4>Quotes</h4>
        {quotes.length ? (
          <div className="panel records compact-records">
            {quotes.map((quote) => (
              <QuoteRow key={quote.id} quote={quote} />
            ))}
          </div>
        ) : (
          <Empty title="No quotes for this customer yet">
            <button
              className="text-button"
              onClick={() => open({ type: "quoteForm", customerId: customer.id })}
            >
              Create their first quote
            </button>
          </Empty>
        )}
      </div>

      <div className="detail-block">
        <h4>Activity</h4>
        <ActivityLog items={activities} />
      </div>
    </div>
  );
}

function CustomerForm({ id }: { id?: string }) {
  const { state, busy, error, open, save } = useDesk();
  const existing = id ? state.customers.find((item) => item.id === id) : undefined;
  const [form, setForm] = useState<CustomerInput>({
    name: existing?.name ?? "",
    email: existing?.email ?? "",
    phone: existing?.phone ?? "",
    preference: existing?.preference ?? "email",
  });

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    await save(
      { type: "customer", id: existing?.id, customer: form },
      existing ? "Customer updated" : "Customer added",
      (data) => ({
        type: "customer",
        id: existing ? existing.id : data.customers[0].id,
      }),
    );
  }

  return (
    <form className="dialog-body stack" onSubmit={handleSubmit}>
      <label className="field">
        <span>Customer name</span>
        <input
          required
          maxLength={120}
          placeholder="e.g. Morgan Taylor"
          value={form.name}
          onChange={(e) => setForm({ ...form, name: e.target.value })}
        />
      </label>

      <div className="field-grid">
        <label className="field">
          <span>Email (optional)</span>
          <input
            type="email"
            maxLength={254}
            placeholder="customer@example.com"
            value={form.email}
            onChange={(e) => setForm({ ...form, email: e.target.value })}
          />
        </label>
        <label className="field">
          <span>Phone (optional)</span>
          <input
            type="tel"
            maxLength={40}
            placeholder="+1 (555) 012-3456"
            value={form.phone}
            onChange={(e) => setForm({ ...form, phone: e.target.value })}
          />
        </label>
      </div>

      <label className="field">
        <span>Communication preference</span>
        <select
          value={form.preference}
          onChange={(e) =>
            setForm({ ...form, preference: e.target.value as CustomerInput["preference"] })
          }
        >
          <option value="email">Email</option>
          <option value="phone">Phone</option>
          <option value="none">Opted out (stop all follow-ups)</option>
        </select>
        <small>
          Choosing “Opted out” immediately cancels all pending follow-ups for this customer’s
          quotes.
        </small>
      </label>

      {error && (
        <p role="alert" className="error">
          {error}
        </p>
      )}

      <div className="dialog-actions">
        <button type="button" className="btn" disabled={busy} onClick={() => open(null)}>
          Cancel
        </button>
        <button type="submit" className="btn primary" disabled={busy}>
          {busy ? "Saving…" : existing ? "Save customer" : "Add customer"}
        </button>
      </div>
    </form>
  );
}

function EventDetail({ id }: { id: string }) {
  const { state, now, busy, error, setError, open, save } = useDesk();
  const event: FollowUp | undefined = state.events.find((item) => item.id === id);
  const zone = state.settings.timezone;
  const defaultSnooze = useMemo(() => {
    const base = event && Date.parse(event.dueAt) > now.getTime() ? event.dueAt : now.toISOString();
    return toLocalInputValue(addDaysInZone(base, 1, zone), zone);
  }, [event, now, zone]);

  const [snoozeInput, setSnoozeInput] = useState(defaultSnooze);
  const [copied, setCopied] = useState(false);

  if (!event) return <Empty title="Follow-up not found" />;
  const quote = quoteFor(state, event.quoteId);
  const customer = customerFor(state, quote.customerId);
  const overdue = event.status === "pending" && Date.parse(event.dueAt) <= now.getTime();
  const message = previewMessage(state, event);

  async function copyMessage() {
    try {
      await navigator.clipboard.writeText(message);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setError("Couldn’t copy to clipboard. You can select and copy the preview text manually.");
    }
  }

  async function snoozeTo(dueAtIso: string) {
    await save(
      { type: "snooze", id: event!.id, dueAt: dueAtIso },
      `Follow-up ${event!.step} rescheduled`,
      () => ({ type: "event", id: event!.id }),
    );
  }

  async function handleCustomSnooze(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    try {
      const iso = fromLocalInputValue(snoozeInput, zone);
      await snoozeTo(iso);
    } catch {
      setError("Choose a valid future date and time.");
    }
  }

  return (
    <div className="dialog-body stack">
      <div className="detail-header">
        <div>
          <span className="detail-kicker">
            Follow-up {event.step} · Quote #{quote.number}
          </span>
          <h3>{quote.service}</h3>
        </div>
        <span
          className={`badge ${
            overdue ? "due" : event.status === "completed" ? "accepted" : ""
          }`}
        >
          {event.status === "completed"
            ? event.method === "manual"
              ? "Completed"
              : "Simulated"
            : event.status === "canceled"
              ? "Canceled"
              : overdue
                ? "Overdue"
                : "Pending"}
        </span>
      </div>

      <dl className="detail-grid">
        <div>
          <dt>Customer</dt>
          <dd>
            <button
              type="button"
              className="inline-link"
              onClick={() => open({ type: "customer", id: customer.id })}
            >
              {customer.name} <ExternalLink size={13} />
            </button>
          </dd>
        </div>
        <div>
          <dt>Quote value</dt>
          <dd>
            <button
              type="button"
              className="inline-link"
              onClick={() => open({ type: "quote", id: quote.id })}
            >
              {money(quote.amountCents, quote.currency)} <ExternalLink size={13} />
            </button>
          </dd>
        </div>
        <div>
          <dt>{event.status === "completed" ? "Completed at" : "Scheduled for"}</dt>
          <dd>{dateTime(event.completedAt ?? event.dueAt, zone)}</dd>
        </div>
        <div>
          <dt>Contact</dt>
          <dd>{customer.email || customer.phone || "No contact info saved"}</dd>
        </div>
      </dl>

      <div className="detail-block">
        <div className="section-heading">
          <h4>Message preview</h4>
          <button type="button" className="text-button" onClick={copyMessage}>
            {copied ? <Check size={14} /> : <Copy size={14} />}
            {copied ? "Copied" : "Copy message"}
          </button>
        </div>
        <div className="message-preview">
          <pre>{message}</pre>
        </div>
        <small className="subtle">
          Outbound delivery is disabled in this release. Copy the message to send via your own email
          or phone, or run a test-mode simulation below.
        </small>
      </div>

      {event.status === "pending" && (
        <>
          <div className="action-strip">
            <button
              type="button"
              className="btn primary"
              disabled={busy}
              onClick={() =>
                save(
                  { type: "complete", id: event.id, method: "manual" },
                  `Follow-up ${event.step} marked complete`,
                  () => ({ type: "event", id: event.id }),
                )
              }
            >
              <CheckCircle2 size={15} /> Mark completed
            </button>
            <button
              type="button"
              className="btn"
              disabled={busy}
              onClick={() =>
                save(
                  { type: "complete", id: event.id, method: "simulated" },
                  `Follow-up ${event.step} simulated`,
                  () => ({ type: "event", id: event.id }),
                )
              }
            >
              <Sparkles size={15} /> Simulate follow-up
            </button>
          </div>

          <form className="inline-card stack" onSubmit={handleCustomSnooze}>
            <strong>Snooze or reschedule</strong>
            <div className="pill-row">
              {[1, 3, 7].map((days) => (
                <button
                  key={days}
                  type="button"
                  className="btn btn-sm"
                  disabled={busy}
                  onClick={() => {
                    const base =
                      Date.parse(event.dueAt) > now.getTime() ? event.dueAt : now.toISOString();
                    void snoozeTo(addDaysInZone(base, days, zone));
                  }}
                >
                  <CalendarClock size={14} /> +{days} {days === 1 ? "day" : "days"}
                </button>
              ))}
            </div>
            <div className="snooze-row">
              <label className="field flex-1">
                <span>Custom date &amp; time ({zone})</span>
                <input
                  type="datetime-local"
                  required
                  value={snoozeInput}
                  onChange={(e) => setSnoozeInput(e.target.value)}
                />
              </label>
              <button type="submit" className="btn" disabled={busy}>
                Reschedule
              </button>
            </div>
          </form>
        </>
      )}

      {error && (
        <p role="alert" className="error">
          {error}
        </p>
      )}
    </div>
  );
}

function QuickSearch() {
  const { state, now, open } = useDesk();
  const [query, setQuery] = useState("");
  const needle = query.trim().toLowerCase();

  const matchingQuotes = state.quotes
    .filter((q) => {
      const c = customerFor(state, q.customerId);
      return [c.name, q.service, "#" + q.number].some((f) => f.toLowerCase().includes(needle));
    })
    .slice(0, 5);

  const matchingCustomers = state.customers
    .filter((c) => [c.name, c.email, c.phone].some((f) => f.toLowerCase().includes(needle)))
    .slice(0, 5);

  const matchingTasks = pending(state)
    .filter((e) => {
      const q = quoteFor(state, e.quoteId);
      const c = customerFor(state, q.customerId);
      return [c.name, q.service, "#" + q.number].some((f) => f.toLowerCase().includes(needle));
    })
    .slice(0, 4);

  return (
    <div className="dialog-body stack">
      <label className="search-field">
        <Search size={17} />
        <input
          autoFocus
          type="search"
          aria-label="Search quotes, customers, and follow-ups"
          placeholder="Search by customer, service, or #quote number…"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
      </label>

      <div className="search-results stack">
        {matchingQuotes.length > 0 && (
          <div className="search-group">
            <h4>Quotes</h4>
            {matchingQuotes.map((q) => {
              const customer = customerFor(state, q.customerId);
              return (
                <button
                  key={q.id}
                  type="button"
                  className="search-item"
                  onClick={() => open({ type: "quote", id: q.id })}
                >
                  <span>
                    <strong>
                      #{q.number} · {q.service}
                    </strong>
                    <small>{customer.name}</small>
                  </span>
                  <span className="flex items-center gap-2">
                    <strong>{money(q.amountCents, q.currency)}</strong>
                    <Badge quote={q} />
                  </span>
                </button>
              );
            })}
          </div>
        )}

        {matchingCustomers.length > 0 && (
          <div className="search-group">
            <h4>Customers</h4>
            {matchingCustomers.map((c) => (
              <button
                key={c.id}
                type="button"
                className="search-item"
                onClick={() => open({ type: "customer", id: c.id })}
              >
                <span>
                  <strong>{c.name}</strong>
                  <small>{c.email || c.phone || "No contact details"}</small>
                </span>
                <span className="subtle capitalize">
                  {c.preference === "none" ? "Opted out" : c.preference}
                </span>
              </button>
            ))}
          </div>
        )}

        {matchingTasks.length > 0 && (
          <div className="search-group">
            <h4>Upcoming follow-ups</h4>
            {matchingTasks.map((e) => {
              const q = quoteFor(state, e.quoteId);
              const customer = customerFor(state, q.customerId);
              const overdue = Date.parse(e.dueAt) <= now.getTime();
              return (
                <button
                  key={e.id}
                  type="button"
                  className="search-item"
                  onClick={() => open({ type: "event", id: e.id })}
                >
                  <span>
                    <strong>
                      Follow-up {e.step} · {customer.name}
                    </strong>
                    <small>{q.service}</small>
                  </span>
                  <span className={`badge ${overdue ? "due" : ""}`}>
                    {overdue ? "Overdue" : date(e.dueAt, state.settings.timezone)}
                  </span>
                </button>
              );
            })}
          </div>
        )}

        {!matchingQuotes.length && !matchingCustomers.length && !matchingTasks.length && (
          <Empty title="No matching records" />
        )}
      </div>
    </div>
  );
}

function DeleteDialog() {
  const { demo, open } = useDesk();
  const [result, submit, pendingAction] = useActionState(deleteAccount, {});

  return (
    <form action={submit} className="dialog-body stack">
      <div className="error flex gap-3">
        <AlertTriangle size={18} className="shrink-0" />
        <span>
          {demo
            ? "This immediately deletes your local demo workspace and all demo quotes."
            : "This permanently deletes your QuoteLoop account, workspace, quotes, customers, and follow-up history. This cannot be undone."}
        </span>
      </div>

      <label className="field">
        <span>Type DELETE to confirm</span>
        <input name="confirm" required autoComplete="off" placeholder="DELETE" />
      </label>

      {!demo && (
        <label className="field">
          <span>Current password</span>
          <input
            type="password"
            name="password"
            autoComplete="current-password"
            required
          />
        </label>
      )}

      {result.error && (
        <p role="alert" className="error">
          {result.error}
        </p>
      )}

      <div className="dialog-actions">
        <button type="button" className="btn" disabled={pendingAction} onClick={() => open(null)}>
          Cancel
        </button>
        <button type="submit" className="btn danger" disabled={pendingAction}>
          {pendingAction ? "Deleting…" : demo ? "Delete demo workspace" : "Permanently delete"}
        </button>
      </div>
    </form>
  );
}

function SignOutDialog() {
  const { demo, open } = useDesk();
  return (
    <form action={signOut} className="dialog-body stack">
      <p className="subtle">
        {demo
          ? "Signing out of the local demo clears this browser’s demo workspace and returns you to the home page."
          : "You will be signed out of QuoteLoop on this browser."}
      </p>
      <div className="dialog-actions">
        <button type="button" className="btn" onClick={() => open(null)}>
          Stay signed in
        </button>
        <button type="submit" className="btn primary">
          <LogOut size={15} /> Sign out
        </button>
      </div>
    </form>
  );
}

function titleFor(panel: Panel): string {
  switch (panel.type) {
    case "quote":
      return "Quote details";
    case "quoteForm":
      return panel.id ? "Edit quote" : "New quote";
    case "customer":
      return "Customer profile";
    case "customerForm":
      return panel.id ? "Edit customer" : "New customer";
    case "event":
      return "Follow-up task";
    case "search":
      return "Quick search";
    case "delete":
      return "Confirm deletion";
    case "signout":
      return "Sign out";
    case "menu":
      return "Navigation";
  }
}

export function PanelDialog({ panel, section }: { panel: Panel; section: Section }) {
  const { open } = useDesk();
  const isMenu = panel.type === "menu";
  const isCompact = panel.type === "signout" || panel.type === "delete" || panel.type === "search";

  return (
    <Dialog.Root
      open
      onOpenChange={(nextOpen) => {
        if (!nextOpen) open(null);
      }}
    >
      <Dialog.Portal>
        <Dialog.Overlay className="dialog-overlay" />
        <Dialog.Content
          aria-describedby={undefined}
          className={
            isMenu
              ? "dialog-content dialog-menu"
              : isCompact
                ? "dialog-content dialog-compact"
                : "dialog-content dialog-drawer"
          }
        >
          {isMenu ? (
            <div className="mobile-drawer-wrap">
              <div className="dialog-head">
                <Dialog.Title>Menu</Dialog.Title>
                <Dialog.Close asChild>
                  <button className="icon-btn" aria-label="Close menu">
                    <X size={18} />
                  </button>
                </Dialog.Close>
              </div>
              <Navigation section={section} />
            </div>
          ) : (
            <>
              <div className="dialog-head">
                <Dialog.Title>{titleFor(panel)}</Dialog.Title>
                <Dialog.Close asChild>
                  <button className="icon-btn" aria-label="Close dialog">
                    <X size={18} />
                  </button>
                </Dialog.Close>
              </div>

              {panel.type === "quote" && <QuoteDetail id={panel.id} />}
              {panel.type === "quoteForm" && (
                <QuoteForm id={panel.id} customerId={panel.customerId} />
              )}
              {panel.type === "customer" && <CustomerDetail id={panel.id} />}
              {panel.type === "customerForm" && <CustomerForm id={panel.id} />}
              {panel.type === "event" && <EventDetail id={panel.id} />}
              {panel.type === "search" && <QuickSearch />}
              {panel.type === "delete" && <DeleteDialog />}
              {panel.type === "signout" && <SignOutDialog />}
            </>
          )}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
