import { expect, test, type Page } from "@playwright/test";

function trackPageErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on("pageerror", (error) => {
    errors.push(error.message);
  });
  return errors;
}

async function enterDemoWorkspace(page: Page) {
  await page.goto("/demo");
  await expect(page.getByRole("heading", { name: "Explore QuoteLoop" })).toBeVisible();
  await page.getByRole("button", { name: /Sign in to demo|Resume demo/i }).click();
  await page.waitForURL("**/dashboard");
  await expect(page.getByRole("heading", { level: 1, name: "Dashboard" })).toBeVisible();
}

function parseCurrencyDollars(text: string): number {
  const cleaned = text.replace(/[^0-9.-]/g, "");
  return Number.parseFloat(cleaned);
}

test.describe("QuoteLoop marketing and legal pages", () => {
  test("renders landing page, demo preview, pricing, FAQ, and draft legal notices", async ({
    page,
  }) => {
    const pageErrors = trackPageErrors(page);

    await page.goto("/");
    await expect(page.getByRole("heading", { level: 1 })).toContainText("Never miss a");
    await expect(page.getByText("QuoteLoop Pro")).toBeVisible();
    await expect(page.getByText("$19")).toBeVisible();
    await expect(page.getByText("Demo workspace with fictional customers and quotes")).toBeVisible();

    await page.getByRole("link", { name: "Privacy" }).click();
    await page.waitForURL("**/privacy");
    await expect(page.getByText("Draft for review.")).toBeVisible();

    await page.getByRole("link", { name: "Terms of service" }).click();
    await page.waitForURL("**/terms");
    await expect(page.getByText("Draft for review.")).toBeVisible();

    expect(pageErrors).toEqual([]);
  });

  test("supports instant no-signup interactive sandbox at /try without server auth", async ({
    page,
  }) => {
    const pageErrors = trackPageErrors(page);

    await page.goto("/try");
    await expect(page.getByRole("heading", { level: 1, name: "Dashboard" })).toBeVisible();
    await expect(page.getByRole("region", { name: "Interactive demo notice" })).toBeVisible();

    // Create a quote purely in browser memory and verify Quotes + Follow-ups update.
    await page.getByRole("button", { name: "New quote" }).click();
    const dialog = page.getByRole("dialog");
    await dialog.getByLabel("Service description").fill("Sandbox driveway wash");
    await dialog.getByLabel("Quote amount").fill("325.00");
    await dialog.getByRole("button", { name: "Create & mark sent" }).click();

    await expect(dialog.getByRole("heading", { name: "Quote details" })).toBeVisible();
    await expect(dialog.locator(".follow-row")).toHaveCount(3);
    await dialog.getByRole("button", { name: "Close dialog" }).click();

    await page.getByRole("link", { name: "Quotes" }).click();
    await expect(page.getByRole("heading", { level: 1, name: "Quotes" })).toBeVisible();
    await expect(page.getByText("Sandbox driveway wash")).toBeVisible();

    expect(pageErrors).toEqual([]);
  });
});

test.describe("QuoteLoop core end-to-end workflow", () => {
  test("completes full quote lifecycle from customer creation to acceptance and dashboard update", async ({
    page,
  }) => {
    const pageErrors = trackPageErrors(page);

    await enterDemoWorkspace(page);

    const acceptedStatCard = page.locator("article.stat", { hasText: "Accepted value" });
    const initialAcceptedText = await acceptedStatCard.locator("strong").innerText();
    const initialAccepted = parseCurrencyDollars(initialAcceptedText);

    // 1. Navigate to Customers and create a new customer.
    await page.getByRole("link", { name: "Customers" }).click();
    await expect(page.getByRole("heading", { level: 1, name: "Customers" })).toBeVisible();
    await page.getByRole("button", { name: "New customer" }).click();
    const dialog = page.getByRole("dialog");
    await expect(dialog.getByRole("heading", { name: "New customer" })).toBeVisible();
    await dialog.getByLabel("Customer name").fill("Taylor Brooks");
    await dialog.getByLabel("Email (optional)").fill("taylor.brooks@example.test");
    await dialog.getByLabel("Phone (optional)").fill("555-0142");
    await dialog.getByRole("button", { name: "Add customer" }).click();

    await expect(dialog.getByRole("heading", { name: "Customer profile" })).toBeVisible();
    await expect(dialog.getByText("Taylor Brooks", { exact: true })).toBeVisible();

    // 2. Create a draft quote for Taylor Brooks.
    await dialog.getByRole("button", { name: "New quote" }).click();
    await expect(dialog.getByRole("heading", { name: "New quote" })).toBeVisible();
    await dialog.getByLabel("Service description").fill("Full ceramic detail");
    await dialog.getByLabel("Quote amount").fill("850.00");
    await dialog.getByLabel("Internal notes (optional)").fill("Two-stage polish included");
    await dialog.getByRole("button", { name: "Save as draft" }).click();

    await expect(dialog.getByRole("heading", { name: "Quote details" })).toBeVisible();
    await expect(dialog.getByText("Full ceramic detail")).toBeVisible();
    await expect(dialog.getByText("Mark this quote as sent to generate follow-up tasks.")).toBeVisible();

    // 3. Mark the quote as sent and verify 3 follow-up tasks appear.
    await dialog.getByRole("button", { name: "Mark as sent" }).click();
    await expect(dialog.getByRole("button", { name: "Mark accepted" })).toBeVisible();
    await expect(dialog.locator(".follow-row")).toHaveCount(3);

    // 4. Open Follow-up 1, verify preview, and simulate completion.
    await dialog.locator(".follow-row").first().click();
    await expect(dialog.getByRole("heading", { name: "Follow-up task" })).toBeVisible();
    await expect(dialog.locator(".message-preview")).toContainText("Hi Taylor Brooks,");
    await expect(dialog.locator(".message-preview")).toContainText("Full ceramic detail");
    await dialog.getByRole("button", { name: "Simulate follow-up" }).click();
    await expect(dialog.locator(".badge", { hasText: "Simulated" })).toBeVisible();

    // 5. Return to the quote and accept it.
    await dialog.getByRole("button", { name: "$850" }).click();
    await expect(dialog.getByRole("heading", { name: "Quote details" })).toBeVisible();
    await dialog.getByRole("button", { name: "Mark accepted" }).click();

    // 6. Verify follow-up 1 stayed simulated and follow-ups 2 and 3 were canceled.
    await expect(dialog.locator(".follow-row", { hasText: "Simulated" })).toHaveCount(1);
    await expect(dialog.locator(".follow-row", { hasText: "Canceled" })).toHaveCount(2);

    // 7. Close dialog and verify dashboard statistics updated by $850.
    await dialog.getByRole("button", { name: "Close dialog" }).click();
    await page.getByRole("link", { name: "Dashboard" }).click();
    await expect(page.getByRole("heading", { level: 1, name: "Dashboard" })).toBeVisible();
    const updatedAcceptedText = await acceptedStatCard.locator("strong").innerText();
    expect(parseCurrencyDollars(updatedAcceptedText)).toBeCloseTo(initialAccepted + 850, 2);

    expect(pageErrors).toEqual([]);
  });

  test("supports searching, filtering, sorting, archiving, CSV export, quick search, snoozing, and settings", async ({
    page,
  }) => {
    const pageErrors = trackPageErrors(page);

    await enterDemoWorkspace(page);

    // Quotes search, status filter, sort, archive/restore, CSV download
    await page.getByRole("link", { name: "Quotes" }).click();
    await page.getByLabel("Search quotes").fill("Deck restoration");
    await expect(page.locator(".quote-row.record-row")).toHaveCount(1);

    // Archive and restore the matched quote
    await page.locator(".quote-row.record-row").first().click();
    const dialog = page.getByRole("dialog");
    await dialog.getByRole("button", { name: "Archive" }).click();
    await expect(dialog.getByRole("button", { name: "Restore" })).toBeVisible();
    await dialog.getByRole("button", { name: "Restore" }).click();
    await expect(dialog.getByRole("button", { name: "Archive" })).toBeVisible();
    await dialog.getByRole("button", { name: "Close dialog" }).click();

    await page.getByLabel("Search quotes").fill("");
    await page.getByLabel("Sort quotes").selectOption("value");
    await page.getByLabel("Filter by status").selectOption("accepted");
    await expect(page.locator(".quote-row.record-row").first()).toContainText("Accepted");
    await page.getByLabel("Filter by status").selectOption("");

    const [download] = await Promise.all([
      page.waitForEvent("download"),
      page.getByRole("button", { name: "Export CSV" }).click(),
    ]);
    expect(download.suggestedFilename()).toBe("quoteloop-quotes.csv");

    // Quick search (⌘K / Search button)
    await page.getByRole("button", { name: /Search/i }).click();
    await expect(dialog.getByRole("heading", { name: "Quick search" })).toBeVisible();
    await dialog.getByLabel("Search quotes, customers, and follow-ups").fill("Deck restoration");
    await expect(dialog.locator(".search-item", { hasText: "Deck restoration" }).first()).toBeVisible();
    await dialog.getByRole("button", { name: "Close dialog" }).click();

    // Snooze a follow-up (dialog remains open; verify toast after closing since modal hides background ARIA tree)
    await page.getByRole("link", { name: "Follow-ups" }).click();
    await page.locator(".follow-row.record-row").first().click();
    const beforeDue = await dialog.locator("dd").nth(2).innerText();
    await dialog.getByRole("button", { name: "+3 days" }).click();
    await expect(dialog.locator("dd").nth(2)).not.toHaveText(beforeDue);
    await dialog.getByRole("button", { name: "Close dialog" }).click();
    await expect(page.getByRole("status")).toContainText("rescheduled");

    // Update Business Settings
    await page.getByRole("link", { name: "Settings" }).click();
    await page.getByLabel("Business name", { exact: true }).fill("Apex Detailing Co.");
    await page.getByRole("button", { name: "Save settings" }).first().click();
    await expect(page.getByRole("status")).toContainText("Business settings saved");
    await expect(page.locator(".rail-account")).toContainText("Apex Detailing Co.");

    // Analytics page renders date range and outcomes table
    await page.getByRole("link", { name: "Analytics" }).click();
    await expect(page.getByRole("heading", { name: "Outcomes by submission date" })).toBeVisible();

    expect(pageErrors).toEqual([]);
  });
});

test.describe("Security and responsive layout", () => {
  test("blocks unauthenticated API access, cross-workspace writes, and unauthorized cron calls", async ({
    request,
    page,
  }) => {
    const pageErrors = trackPageErrors(page);

    const unauthGet = await request.get("/api/workspace");
    expect(unauthGet.status()).toBe(401);

    const unauthCron = await request.get("/api/cron");
    expect(unauthCron.status()).toBe(401);

    // Sign into demo and test cross-workspace protection
    await enterDemoWorkspace(page);
    const getRes = await page.request.get("/api/workspace");
    expect(getRes.status()).toBe(200);
    const workspace = await getRes.json();

    const foreignWrite = await page.request.post("/api/workspace", {
      headers: {
        "Content-Type": "application/json",
        Origin: new URL(page.url()).origin,
      },
      data: {
        workspaceId: "00000000-0000-4000-8000-000000000001",
        version: workspace.version,
        action: { type: "run" },
      },
    });
    expect(foreignWrite.status()).toBe(403);

    const invalidPayload = await page.request.post("/api/workspace", {
      headers: {
        "Content-Type": "application/json",
        Origin: new URL(page.url()).origin,
      },
      data: {
        workspaceId: workspace.id,
        version: workspace.version,
        action: { type: "customer", customer: { name: "   ", email: "bad", phone: "", preference: "email" } },
      },
    });
    expect(invalidPayload.status()).toBe(422);

    expect(pageErrors).toEqual([]);
  });

  test("renders cleanly on mobile viewport with drawer navigation", async ({ page }) => {
    const pageErrors = trackPageErrors(page);

    await page.setViewportSize({ width: 390, height: 844 });
    await enterDemoWorkspace(page);

    await expect(page.getByRole("button", { name: "Open menu" })).toBeVisible();
    await page.getByRole("button", { name: "Open menu" }).click();
    const drawer = page.getByRole("dialog");
    await drawer.getByRole("link", { name: "Quotes" }).click();
    await expect(page.getByRole("heading", { level: 1, name: "Quotes" })).toBeVisible();

    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(overflow).toBeLessThanOrEqual(2);

    expect(pageErrors).toEqual([]);
  });
});
