import { createServerClient } from "@supabase/ssr";
import { createHash } from "node:crypto";
import { cookies, headers } from "next/headers";
import type { Workspace } from "../types";
import { demoCookie, limitDemo, readDemo, saveDemo } from "./demo";
import { isDemo, service, supabaseConfig } from "./config";

export class HttpError extends Error {
  constructor(public status: number, message: string) { super(message) }
}

export async function authClient(readOnly = false) {
  const jar = await cookies();
  const {url, key, origin} = supabaseConfig();
  return createServerClient(url, key, {
    cookies: {
      getAll: () => jar.getAll(),
      setAll(changes) {
        if (readOnly) return; // Proxy has already persisted any refresh for server components.
        for (const {name, value, options} of changes) {
          jar.set(name, value, {...options, sameSite: "lax", httpOnly: true, secure: origin.startsWith("https:")});
        }
      }
    }
  });
}

export async function limit(scope: string, max: number, subject?: string, seconds = 60) {
  const h = await headers();
  const ip = process.env.VERCEL ? h.get("x-vercel-forwarded-for")?.split(",")[0] : "local";
  const id = createHash("sha256").update(scope + ":" + (subject || ip || "unknown")).digest("hex");
  let allowed;
  if (isDemo()) allowed = limitDemo(id, max, seconds);
  else {
    const { data, error } = await service().rpc("consume_limit", { p_key:id, p_max:max, p_seconds:seconds });
    if (error) throw new HttpError(503, "Please try again in a moment.");
    allowed = data === true;
  }
  if (!allowed) throw new HttpError(429, "Too many requests. Please wait a minute and try again.");
}

export async function session(readOnly = false) {
  if (isDemo()) {
    const token = (await cookies()).get(demoCookie)?.value;
    if (!token) return null;
    const state = readDemo(token);
    if (!state) return null;
    return { state, demo: true, email: "", save: (next: Workspace) => saveDemo(token, state, next) };
  }
  const client = await authClient(readOnly);
  const {data: { user }} = await client.auth.getUser();
  if (!user || !user.email_confirmed_at) return null;
  const { data, error } = await client.rpc("load_workspace");
  if (error || !data) throw new HttpError(503, "Unable to load your workspace. Please try again.");
  const state = data as Workspace;
  return { state, demo: false, email: user.email ?? "", save: (next: Workspace) => saveRemote(user.id, state, next) };
}

export async function saveRemote(userId: string, before: Workspace, next: Workspace) {
  const {error, data} = await service().rpc("save_workspace", {
    p_user_id: userId, p_workspace: next, p_expected_version: before.version,
  });
  if (error?.code === "40001") return false;
  if (error || data !== next.version) throw new HttpError(503, "Unable to save changes. Please try again.");
  return true;
}
