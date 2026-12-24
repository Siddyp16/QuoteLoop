import { isActive } from "./domain";
import type { Currency, Workspace } from "./types";

function percentage(part: number, total: number): number {
  return total ? Math.round((part / total) * 100) : 0;
}

// Each period is a cohort of quotes submitted in the window, with current outcomes.
export function metrics(state: Workspace, currency: Currency, from?: Date, now = new Date()) {
  const start = from?.getTime() ?? -Infinity;
  const end = now.getTime();
  const submitted = new Set<string>();
  let totalCents = 0;
  let activeCount = 0;
  let outstandingCents = 0;
  let acceptedCount = 0;
  let acceptedCents = 0;
  let declinedCount = 0;
  for (const quote of state.quotes) {
    if (quote.archived || quote.currency !== currency || !quote.sentAt) continue;
    const sent = Date.parse(quote.sentAt);
    if (sent < start || sent > end) continue;
    submitted.add(quote.id);
    totalCents += quote.amountCents;
    if (isActive(quote)) {
      activeCount++;
      outstandingCents += quote.amountCents;
    } else if (quote.status === "accepted") {
      acceptedCount++;
      acceptedCents += quote.amountCents;
    } else if (quote.status === "declined" || quote.status === "expired") {
      declinedCount++;
    }
  }

  let dueCount = 0;
  let completed = 0;
  for (const event of state.events) {
    if (!submitted.has(event.quoteId)) continue;
    if (event.status === "completed") completed++;
    if (event.status === "pending" && Date.parse(event.dueAt) <= end) dueCount++;
  }
  return {
    totalCents,
    activeCount,
    outstandingCents,
    acceptedCents,
    declinedCount,
    dueCount,
    acceptanceRate: percentage(acceptedCount, acceptedCount + declinedCount),
    averageCents: submitted.size ? Math.round(totalCents / submitted.size) : 0,
    completionRate: percentage(completed, completed + dueCount),
    submittedCount: submitted.size,
  };
}
