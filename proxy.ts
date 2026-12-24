import { createServerClient } from "@supabase/ssr";
import { NextRequest, NextResponse } from "next/server";
import { isDemo, supabaseConfig } from "@/lib/server/config";

export async function proxy(request: NextRequest) {
  if (isDemo()) return NextResponse.next();
  const {url, key, origin} = supabaseConfig();
  let response = NextResponse.next({request});
  const client = createServerClient(url, key, {
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll(changes, responseHeaders) {
        for (const {name, value} of changes) request.cookies.set(name, value);
        response = NextResponse.next({request});
        for (const {name, value, options} of changes) {
          response.cookies.set(name, value, {...options, sameSite:"lax", httpOnly:true, secure:origin.startsWith("https:")});
        }
        for (const [name,value] of Object.entries(responseHeaders ?? {})) response.headers.set(name, value);
      },
    },
  });
  await client.auth.getUser();
  response.headers.set("Cache-Control","private, no-store");
  return response;
}

export const config = {matcher:["/dashboard","/quotes","/follow-ups","/customers","/analytics","/settings","/reset-password"]};
