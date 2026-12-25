import type { Metadata } from "next";
import { sampleWorkspace } from "@/lib/sample";
import { WorkspaceApp } from "@/components/workspace";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Interactive Demo · QuoteLoop",
  description:
    "Try QuoteLoop instantly with fictional quotes and follow-ups — no signup or credit card required.",
};

export default function TryPage() {
  const now = new Date();
  const state = sampleWorkspace(now, crypto.randomUUID());
  return (
    <WorkspaceApp
      sandbox
      demo
      email=""
      initial={state}
      instant={now.toISOString()}
    />
  );
}
