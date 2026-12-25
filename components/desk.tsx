"use client";

import { createContext, useContext } from "react";
import { FileText } from "lucide-react";
import { statusOf } from "@/lib/domain";
import { labels, type Section } from "@/lib/view";
import type { Workspace, Action, Quote, Customer } from "@/lib/types";

export type Panel =
  | { type:"quote" | "customer" | "event"; id:string }
  | { type:"quoteForm"; id?:string; customerId?:string }
  | { type:"customerForm"; id?:string }
  | { type:"delete" | "search" | "signout" | "menu" };

export type Desk = {
  state:Workspace;
  demo:boolean;
  sandbox:boolean;
  email:string;
  now:Date;
  busy:boolean;
  error:string;
  setError:(message:string)=>void;
  open:(panel:Panel|null)=>void;
  go:(section:Section)=>void;
  save:(action:Action, message:string, next?:(data:Workspace)=>Panel|null)=>Promise<void>;
};
export const DeskContext = createContext<Desk|null>(null);
export function useDesk() {
  const value = useContext(DeskContext);
  if(!value) throw new Error("Missing workspace");
  return value;
}

export function Avatar({name}:{name:string}) {
  const letters = name.trim().split(/\s+/).map(word=>word[0]).slice(0,2).join("").toUpperCase();
  return <span className={"avatar tone-"+(name.charCodeAt(0)%5)} aria-hidden>{letters}</span>;
}

export function Person({customer,sub}:{customer:Customer;sub?:string}) {
  return <span className="person"><Avatar name={customer.name}/><span className="min-w-0"><strong>{customer.name}</strong>{sub && <small>{sub}</small>}</span></span>;
}

export function Badge({quote}:{quote:Quote}) {
  const {state,now} = useDesk();
  const status = statusOf(state, quote, now);
  return <span className={"badge "+status}>{labels[status]}</span>;
}

export function Empty({title, children}:{title:string;children?:React.ReactNode}) {
  return <div className="empty"><FileText size={24}/><strong>{title}</strong>{children}</div>;
}

export function download(name:string, type:string, data:string) {
  const url = URL.createObjectURL(new Blob([data],{type}));
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  link.click();
  setTimeout(()=>URL.revokeObjectURL(url),1000);
}
