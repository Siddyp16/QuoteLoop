import { applyAction, defaultSettings } from "./domain";
import type { Action, QuoteStatus, Workspace } from "./types";

const examples: [number, string, string, number, QuoteStatus][] = [
  [42, "Rowan Miles", "Fence staining", 1250, "accepted"],
  [37, "Drew Chen", "Patio cleaning", 450, "expired"],
  [29, "Jordan Evans", "Driveway sealing", 1450, "accepted"],
  [27, "Noah Becker", "Front yard refresh", 2850, "sent"],
  [26, "Avery King", "Garden bed edging", 560, "declined"],
  [24, "Drew Chen", "Walkway cleaning", 480, "accepted"],
  [23, "Rachel Green", "Spring yard cleanup", 780, "accepted"],
  [21, "Lena Torres", "Lawn installation", 3100, "accepted"],
  [19, "Elijah Davis", "Patio restoration", 1670, "awaiting"],
  [18, "Ari Carter", "Garden maintenance", 360, "declined"],
  [17, "Sasha Wood", "Exterior window cleaning", 525, "accepted"],
  [15, "Quinn Baker", "Stone walkway repair", 1890, "accepted"],
  [14, "Isabel Park", "Hedge trimming", 340, "expired"],
  [13, "Jules Flores", "Mulching & edging", 965, "awaiting"],
  [11, "Evan Reed", "Fence pressure washing", 675, "accepted"],
  [10, "Oliver Kim", "Deck restoration", 2320, "accepted"],
  [9, "Luis Martin", "Window cleaning", 495, "declined"],
  [8, "Mia Rodriguez", "Backyard landscaping", 3250, "awaiting"],
  [7.15, "Maya Patel", "Driveway & walkway cleaning", 860, "awaiting"],
  [6, "Jamie Clark", "Drip irrigation", 1680, "accepted"],
  [5, "Jordan Evans", "Garden cleanup", 680, "accepted"],
  [4.1, "James Wilson", "Front yard landscaping", 2400, "awaiting"],
  [3.03, "Olivia Bennett", "Deck refinishing", 1520, "awaiting"],
  [2.4, "Liam Cooper", "Mulch delivery & installation", 760, "awaiting"],
  [1.06, "Sofia Chen", "Exterior window cleaning", 480, "sent"],
  [0.65, "Marcus Rivera", "Lawn aeration", 620, "sent"],
  [0.22, "Amelia Price", "Patio pressure washing", 740, "sent"],
  [0.06, "Avery King", "Seasonal pruning", 360, "draft"],
];

export function sampleWorkspace(now: Date, id: string): Workspace {
  let state: Workspace = {
    id, version:0, settings: {...defaultSettings(), businessName: "Evergreen Services", email: "team@example.test"},
    customers: [], quotes: [], events: [], activities: []
  };
  const run = (action: Action, time: number) => {
    state = applyAction(state, action, new Date(time));
  };
  for (const [age, name, service, dollars, status] of examples) {
    const sent = now.getTime() - Math.round(age * 86400000);
    const customer = state.customers.find(c => c.name === name);
    run({
      type: "create", sent: status !== "draft",
      newCustomer: customer ? undefined : {
        name, email: name.toLowerCase().replaceAll(" ", ".") + "@example.test",
        phone: "", preference: "email",
      },
      quote: {customerId: customer?.id ?? "", service, amountCents: dollars * 100, currency: "USD", notes:"", followUps:true},
    }, sent);
    const quote = state.quotes[0];
    const events = state.events.filter(event => event.quoteId === quote.id);
    if (status === "awaiting" || age > 9) {
      for (const event of events) {
        const completed = Date.parse(event.dueAt) + 900000;
        if (completed < now.getTime() && (age > 9 || event.step < (age > 6 ? 3 : 2))) {
          run({ type:"complete", id:event.id, method:"manual" }, completed);
        }
      }
    }
    if (status === "declined" || status === "expired" || status === "accepted") {
      run({type:"status", id:quote.id, status}, Math.min(sent + 8 * 86400000, now.getTime() - age * 3600000));
    }
  }
  state.activities.sort((a, b) => b.at.localeCompare(a.at));
  return state;
}
