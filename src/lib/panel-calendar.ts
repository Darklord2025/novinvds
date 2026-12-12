import {panelDateInput} from "./panel-date";
import {invoiceServiceNames} from "./billing";
import type {PanelSnapshot} from "./panel-model";

export interface PersonalCalendarEvent {
  id:string;
  title:string;
  at:string;
  remindAt:string|null;
  completedAt:string|null;
}
export type CalendarSystem = "persian" | "gregory";
export function sourceDate(value: unknown) {
  if (typeof value!=="string") return null;
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) return panelDateInput(value,false);
  if (/^\d{4}-\d{2}-\d{2}T/.test(value) && Number.isFinite(Date.parse(value))) return value;
  return /^\d{4}\/\d{1,2}\/\d{1,2}$/.test(value) ? panelDateInput(value,true) : null;
}
export function calendarLocale(fa:boolean,system:CalendarSystem) {
  return (fa?"fa-IR":"en-GB")+"-u-ca-"+system;
}
export function calendarDay(value:string,timeZone:string) {
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) return value;
  const parts=new Intl.DateTimeFormat("en-US",{timeZone,year:"numeric",month:"2-digit",day:"2-digit"})
    .formatToParts(new Date(value));
  const read=(type:string)=>parts.find(part=>part.type===type)?.value;
  return [read("year"),read("month"),read("day")].join("-");
}
export function calendarMonth(isoDay:string,system:CalendarSystem,delta=0) {
  const formatter=new Intl.DateTimeFormat("en-US-u-ca-"+system,{
    year:"numeric",month:"numeric",day:"numeric",timeZone:"UTC",
  });
  const dayLength=86400000;
  const parts=(time:number)=>formatter.formatToParts(time);
  const field=(time:number,type:string)=>Number(parts(time).find(part=>part.type===type)?.value);
  let first=Date.parse(isoDay+"T12:00:00Z");
  first-=(field(first,"day")-1)*dayLength;
  if (delta!==0) {
    const moved=first+(delta<0?-1:32)*dayLength;
    first=moved-(field(moved,"day")-1)*dayLength;
  }
  const month=field(first,"month");
  const days:string[]=[];
  for(let time=first;field(time,"month")===month;time+=dayLength)
    days.push(new Date(time).toISOString().slice(0,10));
  return days;
}
export function calendarSources(data:PanelSnapshot) {
  const invoices=data.invoices.filter(i=>i.status==="Unpaid" || i.status==="Overdue")
    .map(i=>({id:"invoice:"+i.id,type:"invoice" as const,at:sourceDate(i.dueDate),
      title:[invoiceServiceNames(i),i.id].filter(Boolean).join(" · "),path:"/invoices/"+encodeURIComponent(i.id)}));
  const subscriptions=[...data.services.map(s=>({...s,type:"service" as const,title:s.name})),
    ...data.domains.map(d=>({...d,type:"domain" as const,title:d.domain,kind:"domain"}))];
  const renewals=subscriptions.filter(item=>item.status!=="pending")
    .map(item=>({id:item.type+":"+item.id,type:item.type,at:sourceDate(item.expiry),title:item.title,
      path:"/manage/"+item.kind+"/"+encodeURIComponent(item.id)}));
  const notices=(data.updates??[]).filter(item=>item.important || item.kind==="maintenance" || item.kind==="urgent")
    .map(item=>({id:"notice:"+item.id,type:"notice" as const,at:sourceDate(item.publishedAt),title:item.title}));
  return [...invoices,...renewals,...notices].flatMap(item=>item.at ? [{...item,at:item.at}] : []);
}
