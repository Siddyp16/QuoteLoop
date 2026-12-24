import { timingSafeEqual } from "node:crypto";
import { isDemo, service } from "@/lib/server/config";
import { applyAction } from "@/lib/domain";
import { saveRemote } from "@/lib/server/session";
import { pendingDemos, saveJobDemo } from "@/lib/server/demo";
import type { Workspace } from "@/lib/types";

function authorized(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || secret.length < 32) return false;
  const provided = Buffer.from(request.headers.get("authorization") || "");
  const required = Buffer.from("Bearer " + secret);
  return provided.length === required.length && timingSafeEqual(provided, required);
}

async function processWorkspace(owner: string, local?: Workspace) {
  for (let attempt = 0; attempt < 3; attempt++) {
    const before: Workspace = local ?? (await service().rpc("load_workspace_for_job", { p_user_id:owner }).throwOnError()).data;
    if (!before) return;
    const next = applyAction(before, { type:"run" });
    if (next === before) return 0;
    const saved = local ? saveJobDemo(owner, next) : await saveRemote(owner, before, next);
    if (saved) return next.activities.length - before.activities.length;
    if (local) break; // The next run reloads the current local snapshot.
  }
  throw new Error("Concurrent workspace update");
}

export async function GET(request: Request) {
  if (!authorized(request)) return new Response(null,{status:401});
  try {
    const jobs: {owner:string; local?:Workspace}[] = isDemo()
      ? pendingDemos().map(row => ({owner:String(row.session),local:JSON.parse(String(row.state))}))
      : (await service().rpc("due_workspaces", { p_limit:50 }).throwOnError()).data.map((row:{user_id:string}) => ({owner:row.user_id}));
    let simulated = 0;
    let failures = 0;
    for (const job of jobs) {
      try {
        simulated += (await processWorkspace(job.owner,job.local)) || 0;
      } catch {
        failures++;
      }
    }
    console.info("Scheduled simulations", { checked:jobs.length, simulated, failures });
    return Response.json({ checked:jobs.length, simulated, failures },{status:failures ? 503 : 200, headers:{"Cache-Control":"no-store"}});
  } catch {
    console.error("Unable to load simulation queue");
    return new Response(null,{status:503});
  }
}
