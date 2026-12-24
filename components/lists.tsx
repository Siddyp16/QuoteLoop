"use client";
import { useState } from "react";
import { ArrowUpRight, ChevronRight, Download, Plus, Search } from "lucide-react";
import { quotesCsv } from "@/lib/export";
import { customerFor, byDue, dateTime, date, findQuotes, labels, money, pending, quoteFor } from "@/lib/view";
import type { FollowUp, Quote } from "@/lib/types";
import { Badge, download, Empty, Person, useDesk } from "./desk";

export function SearchField({value,onChange,label}:{value:string;onChange:(value:string)=>void;label:string}) {
  return <label className="search-field"><Search size={17}/><input type="search" value={value} onChange={e=>onChange(e.target.value)} aria-label={label} placeholder={label}/></label>;
}

export function QuoteRow({quote:q}:{quote:Quote}) {
  const {state,open,now}=useDesk();
  const next=pending(state,q)[0];
  const zone = state.settings.timezone;
  return <button className="record-row quote-row" onClick={()=>open({type:"quote",id:q.id})}>
    <Person customer={customerFor(state,q.customerId)} sub={"#"+q.number+" · "+q.service}/>
    <span className="row-date">{date(q.sentAt||q.createdAt,zone,{month:"short",day:"numeric",year:"numeric"})}</span>
    <strong className="row-amount">{money(q.amountCents,q.currency)}</strong>
    <span className="row-badge"><Badge quote={q}/></span>
    <span className={"row-due "+(next && Date.parse(next.dueAt)<=now.getTime()?"overdue":"")}>{next ? dateTime(next.dueAt,zone) : "—"}</span>
    <ChevronRight size={15}/>
  </button>;
}

export function Quotes() {
  const {state, now, open}=useDesk();
  const [query,setQuery]=useState("");
  const [status,setStatus]=useState("");
  const [sort,setSort]=useState("new");
  const [archived,setArchived]=useState(false);
  const results=findQuotes(state,{query,status,sort,archived},now);
  return <div className="stack">
    <div className="filter-bar">
      <SearchField label="Search quotes" value={query} onChange={setQuery}/>
      <select aria-label="Filter by status" value={status} onChange={e=>setStatus(e.target.value)}>
        <option value="">All statuses</option>
        {Object.entries(labels).map(([key,title])=><option key={key} value={key}>{title}</option>)}
      </select>
      <select aria-label="Sort quotes" value={sort} onChange={e=>setSort(e.target.value)}>
        <option value="new">Newest first</option><option value="old">Oldest first</option><option value="value">Highest value</option><option value="due">Next follow-up</option>
      </select>
      <button className="btn" onClick={()=>download("quoteloop-quotes.csv","text/csv;charset=utf-8",quotesCsv(state,now))}><Download size={16}/>Export CSV</button>
    </div>
    <div className="panel records">
      <div className="tabs" aria-label="Archive filter">
        <button aria-pressed={!archived} onClick={()=>setArchived(false)}>Current</button>
        <button aria-pressed={archived} onClick={()=>setArchived(true)}>Archived</button>
        <small>{results.length} {results.length===1?"quote":"quotes"}</small>
      </div>
      <div className="record-head quote-row" aria-hidden><span>Customer & service</span><span>Date</span><span>Value</span><span>Status</span><span>Next follow-up</span></div>
      {results.map(q=><QuoteRow key={q.id} quote={q}/>)}
      {!results.length && <Empty title="No matching quotes"><button className="text-button" onClick={()=>open({type:"quoteForm"})}>Create a quote</button></Empty>}
    </div>
  </div>;
}

export function Customers() {
  const {state,open}=useDesk();
  const [query,setQuery]=useState("");
  const results=state.customers.filter(c=>[c.name,c.phone,c.email].join(" ").toLowerCase().includes(query.trim().toLowerCase())).sort((a,b)=>a.name.localeCompare(b.name,"en"));
  return <div className="stack">
    <div className="filter-bar">
      <SearchField label="Search customers" value={query} onChange={setQuery}/>
      <button className="btn" onClick={()=>open({type:"customerForm"})}><Plus size={16}/>New customer</button>
    </div>
    <div className="panel records">
      <div className="record-head customer-row" aria-hidden><span>Customer</span><span>Phone</span><span>Preference</span><span>Quotes</span></div>
      {results.map(c=>{
        const count=state.quotes.filter(q=>q.customerId===c.id).length;
        return <button className="record-row customer-row" key={c.id} onClick={()=>open({type:"customer",id:c.id})}>
          <Person customer={c} sub={c.email || c.phone || "No contact details"}/>
          <span className="customer-phone">{c.phone || "—"}</span>
          <span className="capitalize">{c.preference==="none"?"Opted out":c.preference}</span><span className="customer-count">{count}</span>
          <ChevronRight size={15}/>
        </button>;
      })}
      {!results.length && <Empty title="No matching customers"><button className="text-button" onClick={()=>open({type:"customerForm"})}>Add a customer</button></Empty>}
    </div>
  </div>;
}

export function FollowUpRow({event:e}:{event:FollowUp}) {
  const {state,open,now}=useDesk();
  const q=quoteFor(state,e.quoteId);
  const overdue=e.status==="pending" && Date.parse(e.dueAt)<=now.getTime();
  const label=e.status==="completed" ? e.method==="manual"?"Completed":"Simulated" : e.status==="canceled" ? "Canceled" : overdue ? "Overdue":"Upcoming";
  return <button className="record-row follow-row" onClick={()=>open({type:"event",id:e.id})}>
    <Person customer={customerFor(state,q.customerId)} sub={"#"+q.number+" · "+q.service}/>
    <span className="follow-step">Follow-up {e.step}</span>
    <span className={"row-date "+(overdue ? "overdue":"")}>{dateTime(e.completedAt||e.dueAt,state.settings.timezone)}</span>
    <span className="row-badge"><span className={"badge "+(overdue?"due":e.status==="completed"?"accepted":"")}>{label}</span></span>
    <ArrowUpRight size={16}/>
  </button>;
}

export function FollowUps() {
  const {state,now,go}=useDesk();
  const [tab,setTab]=useState("Pending");
  const [query,setQuery]=useState("");
  const tasks=pending(state);
  const due=tasks.filter(e=>Date.parse(e.dueAt)<=now.getTime());
  const events=tab==="Pending"?tasks:tab==="Due"?due:state.events.filter(e=>e.status!=="pending").sort((a,b)=>(b.completedAt??b.dueAt).localeCompare(a.completedAt??a.dueAt)||byDue(a,b));
  const shown=events.filter(e=>{
    const q=quoteFor(state,e.quoteId);
    return [customerFor(state,q.customerId).name,q.service,"#"+q.number].join(" ").toLowerCase().includes(query.trim().toLowerCase());
  });
  return <div className="stack">
    <div className="filter-bar">
      <SearchField label="Search follow-ups" value={query} onChange={setQuery}/>
      <button className="btn" onClick={()=>go("settings")}>Schedule & templates</button>
    </div>
    <div className="panel records">
      <div className="tabs">{["Pending","Due","History"].map(t=><button key={t} aria-pressed={tab===t} onClick={()=>setTab(t)}>{t}{t==="Due"?" ("+due.length+")":""}</button>)}</div>
      <div className="record-head follow-row" aria-hidden><span>Customer & service</span><span>Step</span><span>{tab==="History"?"Completed / due":"Due"}</span><span>Status</span></div>
      {shown.map(e=><FollowUpRow key={e.id} event={e}/>)}
      {!shown.length && <Empty title={tab==="Due"?"You’re all caught up":"No matching follow-ups"}/>}
    </div>
    <p className="subtle">Times shown in {state.settings.timezone}. {state.settings.autoSimulate ? "Automatic simulation is on." : "Manual follow-ups and previews only."} No messages are delivered.</p>
  </div>;
}
