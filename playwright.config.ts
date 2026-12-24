import { existsSync } from "node:fs";
import { defineConfig, devices } from "@playwright/test";

const port = Number(process.env.PLAYWRIGHT_PORT || 3100);
const baseURL = `http://127.0.0.1:${port}`;
const hasBuild = existsSync(".next/BUILD_ID");
const localChrome = "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const useLocalChrome = !process.env.CI && existsSync(localChrome);

export default defineConfig({
  testDir: "./tests",
  testMatch: "**/*.spec.ts",
  fullyParallel: false,
  retries: process.env.CI ? 1 : 0,
  timeout: 45_000,
  expect: { timeout: 10_000 },
  reporter: process.env.CI ? [["github"], ["html", { open: "never" }]] : "list",
  use: {
    baseURL,
    trace: "on-first-retry",
  },
  projects: [
    {
      name: "chromium",
      use: {
        ...devices["Desktop Chrome"],
        ...(useLocalChrome ? { launchOptions: { executablePath: localChrome } } : {}),
      },
    },
  ],
  webServer: {
    command: hasBuild
      ? `"${process.execPath}" ./node_modules/next/dist/bin/next start --hostname 127.0.0.1 --port ${port}`
      : `"${process.execPath}" ./node_modules/next/dist/bin/next dev --hostname 127.0.0.1 --port ${port}`,
    url: baseURL,
    reuseExistingServer: !process.env.CI,
    timeout: 90_000,
  },
});
