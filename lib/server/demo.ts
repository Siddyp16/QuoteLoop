import { DatabaseSync } from "node:sqlite";
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { createHash, randomBytes } from "node:crypto";
import { sampleWorkspace } from "@/lib/sample";
import type { Workspace } from "@/lib/types";

export const demoCookie = "quoteloop_demo";
export const sessionSeconds = 60 * 60 * 24 * 14;
let connection: DatabaseSync | undefined;

function db() {
  if (!connection) {
    const dir = join(process.cwd(), ".data");
    mkdirSync(dir, { recursive: true, mode: 0o700 });
    connection = new DatabaseSync(join(dir, "demo.sqlite"));
    connection.exec(`
      PRAGMA busy_timeout = 5000;
      PRAGMA journal_mode = WAL;
      CREATE TABLE IF NOT EXISTS workspaces (
        session TEXT PRIMARY KEY, version INTEGER, expires INTEGER, state TEXT
      );
      CREATE TABLE IF NOT EXISTS limits (
        id TEXT PRIMARY KEY, count INTEGER, expires INTEGER
      );
    `);
  }
  return connection;
}

const digest = (token: string) => createHash("sha256").update(token).digest("hex");

export function createDemo() {
  const token = randomBytes(32).toString("hex");
  const state = sampleWorkspace(new Date(), crypto.randomUUID());
  db().prepare("DELETE FROM workspaces WHERE expires <= ?").run(Date.now());
  db().prepare("INSERT INTO workspaces VALUES (?, ?, ?, ?)").run(
    digest(token), state.version, Date.now() + sessionSeconds * 1000, JSON.stringify(state));
  return token;
}

export function readDemo(token: string): Workspace | null {
  const row = db().prepare("SELECT state FROM workspaces WHERE session = ? AND expires > ?").get(digest(token), Date.now());
  return row ? JSON.parse(String(row.state)) : null;
}

export function saveDemo(token: string, before: Workspace, after: Workspace) {
  const result = db().prepare("UPDATE workspaces SET version = ?, state = ? WHERE session = ? AND version = ? AND expires > ?")
    .run(after.version, JSON.stringify(after), digest(token), before.version, Date.now());
  return result.changes === 1;
}

export function deleteDemo(token: string) {
  db().prepare("DELETE FROM workspaces WHERE session = ?").run(digest(token));
}

export function limitDemo(id: string, max: number, seconds: number) {
  const now = Date.now();
  db().prepare("DELETE FROM limits WHERE expires <= ?").run(now);
  const row = db().prepare(`INSERT INTO limits VALUES (?, 1, ?)
    ON CONFLICT(id) DO UPDATE SET count = count + 1 RETURNING count`).get(id, now + seconds * 1000);
  return !!row && Number(row.count) <= max;
}

export function pendingDemos() {
  return db().prepare(`SELECT session, state FROM workspaces WHERE expires > ?
    AND json_extract(state, '$.settings.autoSimulate') = 1
    AND EXISTS (SELECT 1 FROM json_each(state, '$.events') e
      WHERE json_extract(e.value, '$.status') = 'pending'
      AND json_extract(e.value, '$.dueAt') <= ?)
    LIMIT 50`).all(Date.now(), new Date().toISOString());
}

export function saveJobDemo(session: string, after: Workspace) {
  return db().prepare("UPDATE workspaces SET version = ?, state = ? WHERE session = ? AND version = ?")
    .run(after.version, JSON.stringify(after), session, after.version - 1).changes === 1;
}
