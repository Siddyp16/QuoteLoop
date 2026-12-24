import { z } from "zod";
import { applyAction, DomainError } from "@/lib/domain";
import { session, limit, HttpError } from "@/lib/server/session";
import { isDemo, supabaseConfig } from "@/lib/server/config";

const json = (body: unknown, status = 200) => Response.json(body, { status, headers: {"Cache-Control":"private, no-store"} });
const requestSchema = z.strictObject({ workspaceId:z.uuid(), version:z.int().nonnegative(), action:z.unknown() });

async function handle(request?: Request) {
  try {
    if (request) {
      const expected = isDemo() ? new URL(request.url).origin : supabaseConfig().origin;
      const origin = request.headers.get("origin");
      const sameHost = isDemo() && ["localhost", "127.0.0.1"].includes(new URL(expected).hostname)
        && origin === "http://" + request.headers.get("host") && ["localhost","127.0.0.1"].includes(new URL(origin).hostname);
      if ((origin !== expected && !sameHost) || !request.headers.get("content-type")?.startsWith("application/json")) {
        return json({error:"Invalid request origin or type."},403);
      }
      if (Number(request.headers.get("content-length")) > 65536) return json({error:"Input is too large."},413);
    }
    const current = await session();
    if (!current) return json({error:"Sign in to access your workspace."},401);
    const {state, save} = current;
    await limit("workspace", 120, state.id);
    if (!request) return json(state);
    const raw = await request.text();
    if (raw.length > 65536) return json({error:"Input is too large."},413);
    const body = requestSchema.safeParse(JSON.parse(raw));
    if (!body.success) return json({error:"Check your form and try again."},400);
    if (body.data.workspaceId !== state.id) return json({error:"This workspace is unavailable."},403);
    const conflict = () => json({error:"This workspace changed in another tab. Refresh before saving again."},409);
    if (body.data.version !== state.version) return conflict();
    const next = applyAction(state, body.data.action);
    if (state !== next && !await save(next)) return conflict();
    return json(next);
  } catch (e) {
    if (e instanceof DomainError) return json({error:e.message},422);
    if (e instanceof SyntaxError) return json({error:"Invalid request."},400);
    if (e instanceof HttpError) return json({error:e.message}, e.status);
    console.error("Workspace request failed", e instanceof Error ? e.name : "unknown");
    return json({error:"We couldn’t load or save your workspace. Try again."},500);
  }
}

export function GET() { return handle() }
export function POST(request: Request) { return handle(request) }
