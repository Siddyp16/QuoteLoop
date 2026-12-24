import { createClient } from "@supabase/supabase-js";

export function isDemo() {
  return !process.env.VERCEL && !process.env.SUPABASE_URL && !process.env.SUPABASE_SECRET_KEY && !process.env.SUPABASE_PUBLISHABLE_KEY;
}

export function supabaseConfig() {
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_PUBLISHABLE_KEY;
  if (!url || !key || !process.env.APP_ORIGIN) throw new Error("Missing Supabase or APP_ORIGIN configuration");
  return { url, key, origin: new URL(process.env.APP_ORIGIN).origin };
}

export function service() {
  const {url} = supabaseConfig();
  const key = process.env.SUPABASE_SECRET_KEY;
  if (!key) throw new Error("Missing Supabase server key");
  return createClient(url, key, { auth: {autoRefreshToken: false, persistSession: false, detectSessionInUrl: false} });
}
