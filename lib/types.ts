export const currencies = ["USD", "CAD", "GBP", "EUR", "AUD", "NZD", "INR", "ZAR"] as const;
export type Currency = (typeof currencies)[number];
export type QuoteStatus = "draft" | "sent" | "awaiting" | "accepted" | "declined" | "expired";
export type DisplayStatus = QuoteStatus | "due";
export type CustomerInput = {
  name: string;
  email: string;
  phone: string;
  preference: "email" | "phone" | "none";
};
export type Customer = CustomerInput & {
  id: string;
  createdAt: string;
};
export type QuoteInput = {
  customerId: string;
  service: string;
  amountCents: number;
  currency: Currency;
  notes: string;
  followUps: boolean;
};
export type Quote = QuoteInput & {
  id: string;
  number: number;
  createdAt: string;
  sentAt: string | null;
  status: QuoteStatus;
  archived: boolean;
};
export type FollowUp = {
  id: string;
  quoteId: string;
  step: number;
  dueAt: string;
  status: "pending" | "completed" | "canceled";
  completedAt: string | null;
  method: "manual" | "simulated" | null;
  message: string;
};
export type Activity = {
  id: string;
  quoteId: string | null;
  customerId: string | null;
  at: string;
  text: string;
};
export type ScheduleStep = { days: number; enabled: boolean; template: string };
export type Settings = {
  businessName: string;
  email: string;
  currency: Currency;
  timezone: string;
  followUps: boolean;
  autoSimulate: boolean;
  schedule: ScheduleStep[];
};
export type Workspace = {
  id: string;
  version: number;
  settings: Settings;
  customers: Customer[];
  quotes: Quote[];
  events: FollowUp[];
  activities: Activity[];
};
export type Action =
  | { type: "customer"; id?: string; customer: CustomerInput }
  | { type: "create"; quote: QuoteInput; newCustomer?: CustomerInput; sent: boolean }
  | { type: "edit"; id: string; quote: QuoteInput }
  | { type: "status"; id: string; status: Exclude<QuoteStatus, "draft"> }
  | { type: "archive"; id: string; archived: boolean }
  | { type: "snooze"; id: string; dueAt: string }
  | { type: "complete"; id: string; method: "manual" | "simulated" }
  | { type: "settings"; settings: Settings }
  | { type: "run" };
