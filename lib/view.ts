import type { Currency, DisplayStatus, FollowUp, Quote, Workspace } from "./types";
import { statusOf } from "./domain";
import { Temporal } from "@js-temporal/polyfill";

export const sections = {
  dashboard: "Dashboard",
  quotes: "Quotes",
  customers: "Customers",
  "follow-ups": "Follow-ups",
  analytics: "Analytics",
  settings: "Settings",
};
export type Section = keyof typeof sections;

export const labels: Record<DisplayStatus, string> = {
  draft:"Draft", sent:"Sent", due:"Follow-up due", awaiting:"Awaiting response",
  accepted:"Accepted", declined:"Declined", expired:"Expired",
};

export const money = (cents: number, currency: Currency) =>
  new Intl.NumberFormat("en-US", {style:"currency", currency, minimumFractionDigits:cents % 100 ? 2 : 0, maximumFractionDigits:2}).format(cents/100);

export const date = (value: Date|string, timezone: string, options: Intl.DateTimeFormatOptions = {month:"short",day:"numeric"}) =>
  new Intl.DateTimeFormat("en-US", {timeZone:timezone,...options}).format(new Date(value));

export const dateTime = (value:string,zone:string) => date(value,zone,{month:"short",day:"numeric",hour:"numeric",minute:"2-digit"});
export function inZone(value: string, zone: string) {
  return Temporal.Instant.from(value).toZonedDateTimeISO(zone);
}
export function startDate(days: number, now: Date, zone: string) {
  const midnight = inZone(now.toISOString(),zone).startOfDay().subtract({days:days-1});
  return new Date(midnight.epochMilliseconds);
}

export function pending(state: Workspace, quote?: Quote) {
  return state.events.filter(event=>event.status==="pending" && (!quote || event.quoteId === quote.id)).sort(byDue);
}
export const byDue = (a:FollowUp,b:FollowUp) => a.dueAt.localeCompare(b.dueAt);
export const customerFor = (state:Workspace, id:string) => state.customers.find(customer=>customer.id===id)!;
export const quoteFor = (state:Workspace, id:string) => state.quotes.find(quote=>quote.id===id)!;
export type QuoteFilter = {query:string; status:string; sort:string; archived:boolean};

export function findQuotes(state:Workspace, filter:QuoteFilter, now:Date) {
  const search = filter.query.toLowerCase().trim();
  const due = new Map<string, string>();
  for (const event of pending(state)) if (!due.has(event.quoteId)) due.set(event.quoteId, event.dueAt);
  const customers = new Map(state.customers.map(c=>[c.id, c.name]));
  const results = state.quotes.filter(q =>
    q.archived === filter.archived && (!filter.status || statusOf(state,q,now)===filter.status)
    && [customers.get(q.customerId),q.service,"#"+q.number].some(field=>field?.toLowerCase().includes(search))
  );
  return results.sort((a,b)=>{
    if(filter.sort==="value") return a.currency.localeCompare(b.currency) || b.amountCents-a.amountCents;
    if(filter.sort==="due") return (due.get(a.id) ?? "z").localeCompare(due.get(b.id) ?? "z");
    return (filter.sort==="old" ? 1 : -1) * (a.createdAt.localeCompare(b.createdAt) || a.number-b.number);
  });
}
