"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { createClient } from "@supabase/supabase-js";
import { z } from "zod";
import { isDemo, service, supabaseConfig } from "@/lib/server/config";
import { authClient, HttpError, limit } from "@/lib/server/session";
import { createDemo, deleteDemo, demoCookie, readDemo, sessionSeconds } from "@/lib/server/demo";

export async function enterDemo() {
  if (!isDemo()) redirect("/register");
  await limit("demo", 20);
  const jar = await cookies();
  const token = jar.get(demoCookie)?.value;
  if (!token || !readDemo(token)) {
    jar.set(demoCookie, createDemo(), {httpOnly:true, sameSite:"lax", path:"/", maxAge:sessionSeconds});
  }
  redirect("/dashboard");
}

export async function signOut() {
  if (isDemo()) {
    const jar = await cookies();
    const token = jar.get(demoCookie)?.value;
    if (token) deleteDemo(token);
    jar.delete(demoCookie);
  } else {
    const {error} = await (await authClient()).auth.signOut({scope:"local"});
    if (error) throw new Error("Could not sign out. Please try again.");
  }
  redirect("/");
}

export type AuthResponse = {error?:string; info?:string};
const unavailable = "Unable to complete this request. Please try again.";
const emailCheck = z.email().max(254);

export async function authenticate(_: AuthResponse, form: FormData): Promise<AuthResponse> {
  if (isDemo()) return {error:"Account sign-in needs a connected Supabase project."};
  const mode = String(form.get("mode"));
  const email = String(form.get("email") || "").trim().toLowerCase();
  const password = String(form.get("password") || "");
  const business = String(form.get("businessName") || "").trim();
  if (!["register","login","forgot-password","reset-password"].includes(mode)) return {error:unavailable};
  if (mode !== "reset-password" && !emailCheck.safeParse(email).success) return {error:"Enter a valid email address."};
  if (mode !== "forgot-password" && (password.length > 256 || !password)) return {error:"Enter a valid password."};
  if (["reset-password","register"].includes(mode) && password.length < 10) return {error:"Use a password with at least 10 characters."};
  try {
    await limit("authentication", 20);
    if (email) await limit("account-authentication", 6, email);
    const {origin} = supabaseConfig();
    const {auth} = await authClient();
    if (mode === "register") {
      if (!business || business.length > 120) return {error:"Enter your business name."};
      const timezone = String(form.get("timezone") || "UTC");
      const {error} = await auth.signUp({email,password, options:{
        emailRedirectTo:origin + "/auth/callback", data:{business_name:business, timezone, currency:"USD"},
      }});
      if (error) return {error:"Couldn’t register. Check your details and password strength, then retry."};
      return {info:"Check your inbox to verify your email, then sign in."};
    }
    if (mode === "forgot-password") {
      const {error} = await auth.resetPasswordForEmail(email, { redirectTo:origin + "/auth/callback?recovery=1" });
      if (error && error.status && error.status >= 500) return {error:unavailable};
      return {info:"If the account exists, look for a password reset link in your inbox."};
    }
    if (mode === "reset-password") {
      const {data:{user}} = await auth.getUser();
      if (!user) return {error:"Request a fresh password reset link."};
      const {error} = await auth.updateUser({password});
      if (error) return {error:"Use a new, strong password or request a fresh reset link."};
    } else {
      const {error, data} = await auth.signInWithPassword({email,password});
      if (error || !data.user?.email_confirmed_at) return {error:"Check your email, password, and email verification."};
    }
  } catch(e) {
    return {error:e instanceof HttpError ? e.message : unavailable};
  }
  redirect("/dashboard");
}

export async function deleteAccount(_: AuthResponse, form: FormData): Promise<AuthResponse> {
  if (String(form.get("confirm")) !== "DELETE") return {error:"Type DELETE to confirm."};
  if (isDemo()) {
    await signOut();
    return {};
  }
  try {
    const client = await authClient();
    const {data:{user}} = await client.auth.getUser();
    if (!user?.email) return {error:"Please sign in again."};
    await limit("delete", 4, user.id);
    const {url,key} = supabaseConfig();
    const reauth = createClient(url,key,{auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}});
    const {data,error} = await reauth.auth.signInWithPassword({email:user.email,password:String(form.get("password") || "")});
    if (error || data.user?.id !== user.id) return {error:"Couldn’t verify your password."};
    const removed = await service().rpc("delete_workspace_account",{p_user_id:user.id});
    if (removed.error || removed.data !== true) return {error:"Account deletion failed. Please try again."};
    await client.auth.signOut({scope:"local"});
  } catch (e) {
    return {error:e instanceof HttpError ? e.message : unavailable};
  }
  redirect("/");
}
