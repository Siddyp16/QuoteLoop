"use client";
import Link from "next/link";
import { useActionState, useEffect, useState } from "react";
import { authenticate } from "@/app/auth/actions";

export function AuthForm({mode}:{mode:string}) {
  const [result,submit,busy] = useActionState(authenticate,{});
  const [zone,setZone] = useState("UTC");
  useEffect(()=>setZone(Intl.DateTimeFormat().resolvedOptions().timeZone),[]);
  const register = mode === "register";
  const login = mode === "login";
  const forgot = mode === "forgot-password";
  const reset = mode === "reset-password";
  return <form action={submit} className="stack">
    <input type="hidden" name="mode" value={mode}/>
    <input type="hidden" name="timezone" value={zone}/>
    {register && <label>Business name<input name="businessName" autoComplete="organization" maxLength={120} required/></label>}
    {!reset && <label>Email<input name="email" autoComplete="email" type="email" maxLength={254} required/></label>}
    {!forgot && <label>{reset ? "New password":"Password"}<input type="password" name="password" autoComplete={login?"current-password":"new-password"} minLength={login ? 1 : 10} maxLength={256} required/>
      {!login && <small>Use 10 or more characters.</small>}</label>}
    {result.error && <p role="alert" className="error">{result.error}</p>}
    {result.info && <p role="status" className="notice">{result.info}</p>}
    <button disabled={busy} className="btn primary">{busy ? "Please wait…" : login ? "Sign in" : register ? "Create account" : forgot ? "Email reset link" : "Save password"}</button>
    {login && <Link href="/forgot-password">Forgot password?</Link>}
    {login ? <Link href="/register">Create an account</Link> : <Link href="/login">Back to sign in</Link>}
  </form>;
}
