import { statusOf } from "./domain";
import type { Workspace } from "./types";

function csvCell(input: string | number): string {
  const text = String(input);
  // Protect user-controlled cells from formula evaluation in spreadsheets.
  const safe = /^[\s\uFEFF]*[=+@\-＝＋＠－]/u.test(text) ? "'" + text : text;
  return `"${safe.replaceAll('"', '""')}"`;
}

export function quotesCsv(state: Workspace, now = new Date()): string {
  const customers = new Map(state.customers.map((customer) => [customer.id, customer]));
  const next = new Map<string, string>();
  for (const event of state.events) {
    if (event.status !== "pending") continue;
    const earliest = next.get(event.quoteId);
    if (!earliest || Date.parse(event.dueAt) < Date.parse(earliest)) {
      next.set(event.quoteId, event.dueAt);
    }
  }
  const rows: (string | number)[][] = [
    [
      "Quote number",
      "Customer",
      "Email",
      "Phone",
      "Contact preference",
      "Service",
      "Amount",
      "Currency",
      "Status",
      "Created",
      "Sent",
      "Next follow-up",
      "Follow-ups enabled",
      "Archived",
      "Notes",
    ],
  ];
  for (const quote of state.quotes) {
    const customer = customers.get(quote.customerId);
    rows.push([
      quote.number,
      customer?.name ?? "",
      customer?.email ?? "",
      customer?.phone ?? "",
      customer?.preference ?? "",
      quote.service,
      (quote.amountCents / 100).toFixed(2),
      quote.currency,
      statusOf(state, quote, now),
      quote.createdAt,
      quote.sentAt ?? "",
      next.get(quote.id) ?? "",
      quote.followUps ? "yes" : "no",
      quote.archived ? "yes" : "no",
      quote.notes,
    ]);
  }
  return rows.map((row) => row.map(csvCell).join(",")).join("\r\n") + "\r\n";
}
