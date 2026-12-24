"use client";
import { useId, useState } from "react";
import { ArrowRight, CalendarClock, Check, CircleCheckBig, Clock3, FileText, Percent, Wallet, type LucideIcon } from "lucide-react";
import { metrics } from "@/lib/metrics";
import { isActive } from "@/lib/domain";
import type { Activity, Currency, Quote } from "@/lib/types";
import { customerFor, date, dateTime, inZone, money, pending, quoteFor, startDate } from "@/lib/view";
import { Empty, Person, useDesk } from "./desk";

function Stat({icon:Icon,title,value,description,tone}:{icon:LucideIcon;title:string;value:string;description:string;tone:string}) {
  return <article className="panel stat">
    <h2><span className={"stat-icon "+tone}><Icon size={17}/></span>{title}</h2>
    <strong>{value}</strong><small>{description}</small>
  </article>;
}

function OutcomeChart({submitted}:{submitted:Quote[]}) {
  const active = submitted.filter(isActive).length;
  const accepted = submitted.filter(q=>q.status==="accepted").length;
  const declined = submitted.filter(q=>q.status==="declined").length;
  const expired = submitted.length-active-accepted-declined;
  const groups = [
    {label:"Accepted",n:accepted,color:"#008874"},
    {label:"Outstanding",n:active,color:"#88d7c2"},
    {label:"Declined",n:declined,color:"#efab75"},
    {label:"Expired",n:expired,color:"#c3cdd7"},
  ];
  let offset = 0;
  return <section className="panel outcomes">
    <h2>Quote outcomes</h2>
    <div className="ring-body">
      <div className="outcome-ring">
        <svg viewBox="0 0 120 120" aria-hidden>
          <circle cx="60" cy="60" r="49" fill="none" stroke="#edf2f4" strokeWidth="16"/>
          {groups.map(({label,n,color})=>{
            if(!n) return null;
            const fraction = n/submitted.length*100;
            const position=offset;
            offset+=fraction;
            const size=fraction===100?100:fraction-Math.min(.65,fraction*.15);
            return <circle key={label} cx="60" cy="60" r="49" fill="none" stroke={color}
              strokeWidth="16" pathLength="100" strokeDasharray={size+" "+(100-size)}
              strokeDashoffset={-position} transform="rotate(-90 60 60)"/>;
          })}
        </svg>
        <div><strong>{submitted.length}</strong><small>Quotes</small></div>
      </div>
      <ul>{groups.map(g=><li key={g.label}><i style={{backgroundColor:g.color}}/>{g.label}<strong>{g.n}</strong></li>)}</ul>
    </div>
  </section>;
}

function buildSeries(quotes:Quote[],start:Date,days:number,zone:string) {
  const width = Math.ceil(days/10);
  const day0 = inZone(start.toISOString(),zone).toPlainDate();
  const series = Array.from({length:Math.ceil(days/width)},(_,i)=>{
    const first = day0.add({days:i*width});
    const last = day0.add({days:Math.min((i+1)*width,days)-1});
    const format = (d:typeof first)=>d.toLocaleString("en-US",{month:"short",day:"numeric"});
    return {label:format(first), end: format(last), sent:0,open:0,total:0,accepted:0,declined:0,active:0};
  });
  for(const quote of quotes) {
    if(!quote.sentAt) continue;
    const day = inZone(quote.sentAt,zone).toPlainDate();
    const index = Math.floor(day0.until(day).days/width);
    const b = series[index];
    if(!b) continue;
    b.sent+=quote.amountCents;
    b.total++;
    if(isActive(quote)) {b.open+=quote.amountCents; b.active++}
    else if(quote.status==="accepted") b.accepted++;
    else b.declined++;
  }
  return series;
}

type Series = ReturnType<typeof buildSeries>;
function Trend({series,currency,range}:{series:Series;currency:Currency;range:React.ReactNode}) {
  const fill = useId();
  const [hover,setHover]=useState<number|null>(null);
  const peak = Math.max(40000,...series.map(d=>d.sent));
  const scale = Math.pow(10,Math.floor(Math.log10(peak/4)));
  const ceiling = Math.ceil(peak/4/scale)*scale*4;
  const x = (i:number)=>1+i*498/Math.max(1,series.length-1);
  const y = (amount:number)=>148-amount/ceiling*145;
  const points = (field:"open"|"sent")=>series.map((d,i)=>(i ? "L" : "M")+x(i)+" "+y(d[field])).join(" ");
  const labels=Array.from({length:5},(_,i)=>ceiling*(4-i)/4);
  const selected = hover===null ? null : series[hover];
  const short = (amount:number)=> new Intl.NumberFormat("en-US",{notation:"compact",style:"currency",currency,maximumFractionDigits:2}).format(amount/100);
  return <section className="panel trend">
    <div className="section-heading"><h2>Quote value</h2>{range}</div>
    <div className="chart-key"><span><i/>Submitted</span><span><i/>Outstanding</span></div>
    <div className="line-chart">
      <div className="axis-y">{labels.map(v=><span key={v}>{short(v)}</span>)}</div>
      <div className="plot">
        <svg viewBox="0 0 500 150" preserveAspectRatio="none" aria-hidden>
          <defs><linearGradient id={fill} x1="0" x2="0" y1="0" y2="1"><stop offset="0" stopColor="#28b299" stopOpacity=".19"/><stop offset="1" stopColor="#28b299" stopOpacity=".01"/></linearGradient></defs>
          {labels.map(v=><line key={v} x1="0" x2="500" y1={y(v)} y2={y(v)} stroke="#dce5e9" strokeDasharray="4 4"/>)}
          <path d={points("sent")+" L499 148 L1 148 Z"} fill={"url(#"+fill+")"}/>
          <path d={points("sent")} stroke="#008674" fill="none" vectorEffect="non-scaling-stroke" strokeWidth="2.5" strokeLinejoin="round"/>
          <path d={points("open")} stroke="#677ec5" strokeDasharray="5 5" fill="none" vectorEffect="non-scaling-stroke" strokeWidth="2" strokeLinejoin="round"/>
        </svg>
        {series.map((p,i)=><button key={p.label} className="point"
          style={{left:x(i)/5+"%",top:y(p.sent)/1.5+"%"}}
          aria-label={p.label+" to "+p.end+", submitted "+money(p.sent,currency)+", outstanding "+money(p.open,currency)}
          onFocus={()=>setHover(i)} onBlur={()=>setHover(null)}
          onMouseEnter={()=>setHover(i)} onMouseLeave={()=>setHover(null)}
          onClick={()=>setHover(i)}/>)}
        <div className="axis-x">{series.map((p,i)=>i===series.length-1||(i%2===0&&i<series.length-2)?<span key={p.label} style={{left:x(i)/5+"%"}}>{p.label}</span>:null)}</div>
        {selected && <div className="chart-tip" style={{left:Math.max(20,Math.min(80,x(hover!)/5))+"%"}}><strong>{selected.label}{selected.label!==selected.end?" – "+selected.end:""}</strong><div>Submitted {money(selected.sent,currency)}</div><div>Outstanding {money(selected.open,currency)}</div></div>}
      </div>
    </div>
  </section>;
}

export function ActivityLog({items}:{items:Activity[]}) {
  const {state} = useDesk();
  return items.length ? <ol className="activity">{items.map(item=>{
    const Icon = item.text.includes("accepted") ? Check : item.text.startsWith("Follow-up") ? Clock3 : FileText;
    return <li key={item.id}>
      <span className={"activity-icon "+(Icon===Check?"success":"")}><Icon size={15}/></span>
      <div><strong>{item.text}</strong>
        <small>{item.customerId && customerFor(state,item.customerId).name+" · "}{dateTime(item.at,state.settings.timezone)}</small>
      </div>
    </li>;
  })}</ol> : <Empty title="Activity will appear here"/>;
}

function Tasks() {
  const {state,now,open,go}=useDesk();
  const tasks=pending(state).slice(0,5);
  return <div className="chart-grid">
    <section className="panel list-panel">
      <div className="section-heading"><h2>Next follow-ups</h2><button className="text-button" onClick={()=>go("follow-ups")}>View all <ArrowRight size={14}/></button></div>
      {tasks.length ? tasks.map(e=>{
        const quote=quoteFor(state,e.quoteId);
        const overdue=Date.parse(e.dueAt)<=now.getTime();
        return <button key={e.id} className="task-row" onClick={()=>open({type:"event",id:e.id})}>
          <Person customer={customerFor(state,quote.customerId)} sub={quote.service}/>
          <strong>{money(quote.amountCents,quote.currency)}</strong>
          <span className={overdue?"badge due":"badge"}>{overdue?"Overdue":date(e.dueAt,state.settings.timezone)}</span>
        </button>;
      }):<Empty title="You’re caught up"><small>New tasks appear when you mark a quote as sent.</small></Empty>}
    </section>
    <section className="panel list-panel"><div className="section-heading"><h2>Recent activity</h2></div><ActivityLog items={state.activities.slice(0,5)}/></section>
  </div>;
}

export function Dashboard({analytics=false}:{analytics?:boolean}) {
  const {state,now} = useDesk();
  const [days,setDays] = useState(30);
  const [currency,setCurrency]=useState(state.settings.currency);
  const zone = state.settings.timezone;
  const start=startDate(days,now,zone);
  const from = analytics ? start : undefined;
  const m=metrics(state,currency,from,now);
  const amounts = Array.from(new Set([state.settings.currency,...state.quotes.map(q=>q.currency)]));
  const quotes=state.quotes.filter(q=>!q.archived && q.sentAt && q.currency===currency && (!from || Date.parse(q.sentAt)>=from.getTime()) && Date.parse(q.sentAt)<=now.getTime());
  const series = buildSeries(quotes,start,days,zone);
  const range = <select className="mini-select" aria-label="Date range" value={days} onChange={e=>setDays(Number(e.target.value))}>
    {[7,30,90,365].map(value=><option key={value} value={value}>Last {value} days</option>)}
  </select>;
  return <div className="dashboard stack">
    {(analytics || amounts.length>1) && <div className="period">
      {analytics && <span>{date(start,zone,{dateStyle:"medium"})} – {date(now,zone,{dateStyle:"medium"})} · {zone}</span>}
      <div className="flex gap-2">{analytics && range}
        <select className="mini-select" aria-label="Report currency" value={currency} onChange={e=>setCurrency(e.target.value as Currency)}>{amounts.map(c=><option key={c}>{c}</option>)}</select>
      </div></div>}
    <div className="stats">
      <Stat icon={Wallet} title="Outstanding" value={money(m.outstandingCents,currency)} description={m.activeCount+" active quote"+(m.activeCount===1?"":"s")} tone="mint"/>
      <Stat icon={CalendarClock} title="Follow-ups due" value={String(m.dueCount)} description={m.dueCount?"Ready for follow-up":"All caught up"} tone="amber"/>
      <Stat icon={CircleCheckBig} title="Accepted value" value={money(m.acceptedCents,currency)} description={(m.submittedCount-m.activeCount-m.declinedCount)+" accepted quotes"} tone="blue"/>
      <Stat icon={Percent} title="Acceptance rate" value={m.submittedCount===m.activeCount?"—":m.acceptanceRate+"%"} description={m.declinedCount+" declined or expired"} tone="purple"/>
      {analytics && <>
        <Stat icon={FileText} title="Total quote value" value={money(m.totalCents,currency)} description={m.submittedCount+" quotes submitted"} tone="blue"/>
        <Stat icon={Wallet} title="Average quote" value={money(m.averageCents,currency)} description="Per submitted quote" tone="mint"/>
        <Stat icon={Clock3} title="Follow-ups done" value={m.completionRate+"%"} description="Completed vs. due and completed" tone="amber"/>
        <Stat icon={FileText} title="Active quotes" value={String(m.activeCount)} description="Awaiting a decision" tone="purple"/>
      </>}
    </div>
    <div className="chart-grid">
      <Trend series={series} currency={currency} range={analytics?<small>By date sent</small>:range}/>
      <OutcomeChart submitted={quotes}/>
    </div>
    {analytics ? <section className="panel list-panel">
      <div className="section-heading"><h2>Outcomes by submission date</h2></div>
      <div className="table-scroll"><table><thead><tr><th>Period</th><th>Submitted</th><th>Accepted</th><th>Outstanding</th><th>Declined or expired</th></tr></thead>
      <tbody>{series.map(p=><tr key={p.label}><td>{p.label}{p.end!==p.label?" – "+p.end:""}</td><td>{p.total}</td><td>{p.accepted}</td><td>{p.active}</td><td>{p.declined}</td></tr>)}</tbody></table></div>
      <p className="help">Based on unarchived quotes sent in this period. Acceptance rate counts decisions only. Accepted value reflects customer agreement, before work or payment is recorded. Follow-up completion includes manual and simulated tasks.</p>
    </section> : <Tasks/>}
  </div>;
}
