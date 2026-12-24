import Link from "next/link";
import { redirect, notFound } from "next/navigation";
import { Brand } from "@/components/brand";
import { AuthForm } from "@/components/auth-form";
import { WorkspaceApp } from "@/components/workspace";
import { enterDemo } from "@/app/auth/actions";
import { isDemo } from "@/lib/server/config";
import { session, authClient } from "@/lib/server/session";
import { sections } from "@/lib/view";
import { ArrowRight, ShieldCheck } from "lucide-react";

const titles: Record<string,string> = {
  demo:"Explore QuoteLoop", login:"Welcome back", register:"Create your workspace", "forgot-password":"Reset your password", "reset-password":"Choose a new password",
};

type Props = { params: Promise<{section:string}>; searchParams: Promise<{invalid?:string}> };
export default async function Page({params,searchParams}:Props) {
  const {section} = await params;
  if (Object.hasOwn(sections,section)) {
    const current = await session(true);
    if (!current) redirect("/login");
    return <WorkspaceApp initial={current.state} instant={new Date().toISOString()} demo={current.demo} email={current.email}/>;
  }
  if (!Object.hasOwn(titles, section)) notFound();
  const local = isDemo();
  if(!local && section==="demo") redirect("/register");
  if(!local && section==="reset-password" && !(await (await authClient(true)).auth.getUser()).data.user) redirect("/forgot-password");
  const invalid = (await searchParams).invalid;
  const active = local && await session(true);
  return <main className="auth"><section className="panel stack">
    <Link href="/" aria-label="QuoteLoop home"><Brand/></Link>
    <h1>{local ? titles.demo : titles[section]}</h1>
    {local ? <>
      <p>Try the full workflow with fictional customers and quotes. This demo saves changes in this browser’s workspace for up to 14 days.</p>
      <div className="notice flex gap-3"><ShieldCheck size={20}/><span>Follow-ups are simulated. Use sample details only.</span></div>
      <form action={enterDemo}><button className="btn primary w-full">{active ? "Resume demo" : "Sign in to demo"} <ArrowRight size={17}/></button></form>
      <small>Signing out clears your demo records.</small>
    </> : <>
      {invalid && <p role="alert" className="error">The link expired or belongs to another browser. Request a new one.</p>}
      <AuthForm mode={section}/>
    </>}
    <Link href="/">Back to home</Link>
  </section></main>;
}
