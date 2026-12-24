import { sampleWorkspace } from "@/lib/sample";
import { WorkspaceApp } from "./workspace";

export function DashboardPreview() {
  const now = new Date("2026-06-17T19:00:00Z");
  const state = sampleWorkspace(now, "bb703198-edc7-4395-984e-9c601f0eaf2f");
  return <div className="preview-viewport"><WorkspaceApp preview demo email="" initial={state} instant={now.toISOString()}/></div>;
}
