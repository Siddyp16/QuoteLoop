import { NextRequest, NextResponse } from "next/server";
import { authClient } from "@/lib/server/session";
import { isDemo, supabaseConfig } from "@/lib/server/config";

export async function GET(request: NextRequest) {
  if (isDemo()) return NextResponse.redirect(new URL("/demo", request.url));
  const { origin } = supabaseConfig();
  const code = request.nextUrl.searchParams.get("code");
  const recovery = request.nextUrl.searchParams.get("recovery") === "1";
  const result = code && await (await authClient()).auth.exchangeCodeForSession(code);
  const target = result && !result.error ? (recovery ? "/reset-password" : "/dashboard") : "/login?invalid=1";
  const response = NextResponse.redirect(new URL(target,origin));
  response.headers.set("Cache-Control","private, no-store");
  return response;
}
