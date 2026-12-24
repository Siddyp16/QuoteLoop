// Run once from a scheduler, with APP_ORIGIN and CRON_SECRET set in the environment.
process.loadEnvFile?.(process.env.QUOTELOOP_ENV ?? ".env.local");
const { APP_ORIGIN, CRON_SECRET } = process.env;
if (!APP_ORIGIN || !CRON_SECRET || CRON_SECRET.length < 32) throw new Error("Set APP_ORIGIN and a CRON_SECRET of at least 32 characters.");
const destination = new URL("/api/cron", APP_ORIGIN);
if (destination.protocol !== "https:" && !["localhost","127.0.0.1"].includes(destination.hostname)) {
  throw new Error("Use HTTPS for a remote scheduler.");
}
const result = await fetch(destination, { headers: { Authorization: "Bearer " + CRON_SECRET }, redirect:"error" });
if (!result.ok) throw new Error("Simulation worker returned " + result.status);
console.log(await result.json());
