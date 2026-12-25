"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import Link from "next/link";
import { ArrowRight, CalendarClock, ChartNoAxesCombined, FileText, LayoutDashboard, LogOut, Menu, Plus, Search, Settings2, UsersRound, X } from "lucide-react";
import { applyAction, DomainError } from "@/lib/domain";
import { sections, type Section, date, pending } from "@/lib/view";
import type { Workspace } from "@/lib/types";
import { Brand } from "./brand";
import { Avatar, DeskContext, type Desk, type Panel, useDesk } from "./desk";
import { Dashboard } from "./dashboard";
import { Quotes, Customers, FollowUps } from "./lists";
import { Settings } from "./settings";
import { PanelDialog } from "./panels";

const icons = {dashboard:LayoutDashboard, quotes:FileText, customers:UsersRound, "follow-ups":CalendarClock, analytics:ChartNoAxesCombined, settings:Settings2};

export function Navigation({section}:{section:Section}) {
  const {state, demo, sandbox, now, open, go} = useDesk();
  const due = pending(state).filter(e=>Date.parse(e.dueAt) <= now.getTime()).length;
  return <div className="rail-body">
    <Link className="brand-link" href="/" aria-label="QuoteLoop home"><Brand/></Link>
    <nav aria-label="Workspace">
      {(Object.keys(sections) as Section[]).map(key=>{
        const Icon = icons[key];
        return <a key={key} aria-current={section===key ? "page" : undefined} href={sandbox ? "/try#"+key : "/"+key}
          onClick={event=>{
            if(event.metaKey || event.ctrlKey || event.shiftKey) return;
            event.preventDefault();
            go(key);
          }}>
          <Icon size={18}/>{sections[key]}
          {key==="follow-ups" && due>0 && <span className="nav-count">{due}</span>}
        </a>;
      })}
    </nav>
    <div className="rail-footer">
      {demo && <div className="demo-label"><i/>{sandbox ? "Interactive demo" : "Demo workspace"}</div>}
      <button className="rail-account" onClick={()=>go("settings")}><Avatar name={state.settings.businessName}/><span>{state.settings.businessName}<small>Business settings</small></span></button>
      {sandbox ? <>
        <Link className="btn primary w-full" href="/register">Create free account</Link>
        <Link className="text-button signout" href="/"><LogOut size={16}/>Exit demo</Link>
      </> : <button className="text-button signout" onClick={()=>open({type:"signout"})}><LogOut size={16}/>Sign out</button>}
    </div>
  </div>;
}

function Toolbar({section}:{section:Section}) {
  const {open,state,now} = useDesk();
  return <>
    <div className="mobile-strip">
      <button className="icon-btn" onClick={()=>open({type:"menu"})} aria-label="Open menu"><Menu size={20}/></button>
      <Link href="/"><Brand/></Link>
      <button className="icon-btn" aria-label="Search" onClick={()=>open({type:"search"})}><Search size={20}/></button>
    </div>
    <header className="page-top">
      <div><h1>{sections[section]}</h1>
        {section==="dashboard" && <p>{date(now,state.settings.timezone,{weekday:"long",month:"long",day:"numeric",year:"numeric"})}</p>}
      </div>
      <div className="toolbar">
        <button className="btn btn-search" onClick={()=>open({type:"search"})}><Search size={17}/>Search<kbd>⌘ K</kbd></button>
        <button className="btn primary" onClick={()=>open({type:"quoteForm"})}><Plus size={18}/>New quote</button>
      </div>
    </header>
  </>;
}

type Props = { initial:Workspace; instant:string; demo:boolean; email:string; preview?:boolean; sandbox?:boolean };
export function WorkspaceApp({initial,instant,demo,email,preview=false,sandbox=false}:Props) {
  const path = usePathname();
  const [sandboxSection,setSandboxSection] = useState<Section>("dashboard");
  const section:Section = preview ? "dashboard" : sandbox ? sandboxSection : path.slice(1) as Section;
  const [state,setState] = useState(initial);
  const [now,setNow] = useState(()=>new Date(instant));
  const [panel,setPanel] = useState<Panel|null>(null);
  const [error,setError] = useState("");
  const [toast,setToast] = useState("");
  const [busy,setBusy] = useState(false);
  const pendingRequest = useRef(false);

  function open(next:Panel|null) {
    if(pendingRequest.current) return;
    setError("");
    setPanel(next);
  }

  function go(next:Section) {
    if(pendingRequest.current) return;
    open(null);
    if(sandbox) {
      setSandboxSection(next);
    } else if(section!==next) {
      window.history.pushState(null,"","/"+next);
    }
    window.scrollTo(0,0);
  }

  const save:Desk["save"] = useCallback(async (action,message,next)=>{
    if(pendingRequest.current) return;
    if(sandbox) {
      setError("");
      try {
        const currentNow = new Date();
        const data = applyAction(state, action, currentNow);
        setState(data);
        setNow(currentNow);
        setPanel(next ? next(data) : null);
        if(message) setToast(message);
      } catch (err) {
        setError(err instanceof DomainError ? err.message : "Unable to update demo workspace.");
      }
      return;
    }
    pendingRequest.current=true;
    setBusy(true);
    setError("");
    try {
      const response = await fetch("/api/workspace",{
        method:"POST", headers:{"Content-Type":"application/json"},
        body:JSON.stringify({workspaceId:state.id, version:state.version, action}),
      });
      if(response.status===401) { window.location.assign("/login"); return }
      const data = await response.json();
      if(!response.ok) { setError(data.error); return }
      setState(data);
      setNow(new Date());
      setPanel(next ? next(data) : null);
      if(message) setToast(message);
    } catch {
      setError("Couldn’t reach QuoteLoop. Check your connection and retry.");
    } finally {
      pendingRequest.current=false;
      setBusy(false);
    }
  },[sandbox,state]);

  useEffect(()=>{
    if(preview) return;
    document.title=sections[section]+" · QuoteLoop";
    const keydown = (e:KeyboardEvent) => {
      if((e.metaKey || e.ctrlKey) && e.key.toLowerCase()==="k") {
        e.preventDefault();
        if(!panel) open({type:"search"});
      }
    };
    const back = ()=>open(null);
    const timer = window.setInterval(()=>setNow(new Date()),30000);
    window.addEventListener("keydown",keydown);
    window.addEventListener("popstate",back);
    return ()=>{
      window.clearInterval(timer);
      window.removeEventListener("keydown",keydown);
      window.removeEventListener("popstate",back);
    };
  },[preview,section,panel]);
  useEffect(()=>{
    if(toast) {
      const timer=window.setTimeout(()=>setToast(""),3200);
      return ()=>window.clearTimeout(timer);
    }
  },[toast]);
  useEffect(()=>{
    if(preview || panel || busy || error || !state.settings.autoSimulate) return;
    if(pending(state).some(e=>Date.parse(e.dueAt)<=now.getTime())) void save({type:"run"},"Simulated due follow-ups");
  },[state,now,preview,panel,busy,error,save]);

  const Body = preview ? "div" : "main";
  return <DeskContext.Provider value={{state,demo,sandbox,email,now,busy,error,setError,open,go,save}}>
    <div className={preview?"desk preview-desk":"desk"}>
      <aside className="rail"><Navigation section={section}/></aside>
      <Body className="main-area">
        {sandbox && !preview && (
          <div className="sandbox-banner" role="region" aria-label="Interactive demo notice">
            <span>
              <strong>Interactive demo</strong> — fictional quotes &amp; follow-ups. Changes stay in this browser tab only.
            </span>
            <Link className="btn primary btn-sm" href="/register">
              Create free account <ArrowRight size={14}/>
            </Link>
          </div>
        )}
        <Toolbar section={section}/>
        {!panel && error && <div role="alert" className="error mb-4">{error} <button className="text-button" onClick={()=>window.location.reload()}>Reload <ArrowRight size={14}/></button></div>}
        {section==="dashboard" && <Dashboard/>}
        {section==="quotes" && <Quotes/>}
        {section==="customers" && <Customers/>}
        {section==="follow-ups" && <FollowUps/>}
        {section==="analytics" && <Dashboard analytics/>}
        {section==="settings" && <Settings/>}
      </Body>
      {panel && <PanelDialog key={JSON.stringify(panel)} panel={panel} section={section}/>}
      {toast && <div role="status" className="toast">{toast}<button onClick={()=>setToast("")} aria-label="Dismiss"><X size={15}/></button></div>}
    </div>
  </DeskContext.Provider>;
}
