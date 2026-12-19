import { ServiceCost } from "./ServiceCost";
import { lazy, Suspense, useState, useEffect, type ReactNode } from "react";
import { Eye, Settings2, LayoutGrid, Table2, Copy, Pin } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetTitle } from "@/components/ui/sheet";
import { notice } from "@/components/ui/panel-notice";
import { usePanelData } from "@/contexts/PanelDataContext";
import { useServicePrice } from "@/hooks/useServicePrice";
import { useIsMobile } from "@/hooks/use-mobile";
import { inToman } from "@/lib/billing";
import { categoryLabel } from "@/lib/panel-model";
import { cycleLabel } from "@/lib/service-labels";
import type { UnifiedService as Service } from "@/data/userServices";
import CountryFlag from "@/components/public/CountryFlag";
import { panelServerKinds } from "../../../supabase/functions/_shared/server-properties";
import { usePanelCopy } from "./PanelPrimitives";
import ServiceAddresses from "./ServiceAddresses";
import ServiceOperationsMenu from "./ServiceOperationsMenu";
import ServerProperties from "./ServerProperties";

const LiveMetrics=lazy(()=>import("./DeviceManagement").then(module=>({default:function Metrics({id}:{id:string}){
  const details=module.useDeviceDetails(id);
  const {s}=usePanelCopy();
  return details.state==="loading"?<p role="status">{s("دریافت نمونه‌ها…","Retrieving measurements…")}</p>:<module.DeviceMonitoring device={details.device}/>;
}})));
function BackupState({id}:{id:string}){
  const {action}=usePanelData();
  const {fa,s}=usePanelCopy();
  const [report,setReport]=useState<import("./InfrastructureReview").Recovery|null>();
  const [busy,setBusy]=useState(false);
  async function check(){
    setBusy(true);
    try{setReport(await action("recovery-review-v1",{serviceId:id}))}
    catch{setReport(null)}
    finally{setBusy(false)}
  }
  return <span className="inline-flex flex-wrap gap-1">
    {report!==undefined&&(report?.lastBackupSuccess && report.lastBackupPointId ?
      new Date(report.lastBackupSuccess).toLocaleString(fa?"fa-IR":"en-US"):
      report?.lastBackupStatus==="failed"?s("ناموفق","Failed"):
      report?.lastBackupStatus==="running"?s("در حال اجرا","Running"):s("تأیید نشده","Unverified"))}
    <button className="underline" disabled={busy} onClick={()=>void check()}>{busy?"…":s("استعلام بکاپ","Check backup")}</button>
  </span>;
}
const labels = {
  alias:["نام مستعار","Alias"], id:["شناسه","ID"], country:["کشور","Country"],
  site:["دیتاسنتر","Datacenter"], ip:["نشانی IP","IP"], os:["سیستم‌عامل","Operating system"],
  cpu:["هسته پردازنده","CPU cores"], ram:["حافظه","RAM"], disk:["دیسک","Disk"],
  traffic:["ترافیک","Traffic"], price:["هزینه","Cost"], expiry:["سررسید","Due date"],
  backup:["آخرین بکاپ","Last backup"], operation:["آخرین عملیات","Last operation"],
  tags:["برچسب‌ها","Tags"], project:["پروژه","Project"],
} as const;
type Field=keyof typeof labels;
const fields=Object.keys(labels) as Field[];
const defaults:Field[]=["alias","id","country","ip","price","expiry"];
const extras=fields.filter(k=>!defaults.includes(k));
type Prefs={table:boolean;size:number;columns:Field[];cards:Record<string,Field[]>};
const initial:Prefs={table:false,size:10,columns:[...defaults,"site"],cards:{all:defaults}};
function preferences(key:string):Prefs{
  try {
    const p=JSON.parse(localStorage.getItem(key) || "null");
    const valid=(v:unknown)=>Array.isArray(v)&&v.every(k=>fields.includes(k));
    if(p && typeof p.table==="boolean" && [5,10,25,50].includes(p.size) && valid(p.columns)
      && valid(p.cards?.all) && Object.values(p.cards).every(valid))return p;
  }catch{ /* storage may be disabled */ }
  return initial;
}

type Props={
  list:Service[]; states:Record<string,string>; filterKey:string;
  onManage:(id:string,kind:string)=>void; onRenew:(id:string,kind:string)=>void;
  renderCard:(v:Service,visible:(field:Field)=>boolean,actions:ReactNode,extra:ReactNode)=>ReactNode;
};

export default function ServiceExplorer({list,states,onManage,onRenew,renderCard,filterKey}:Props){
  const {data,preview}=usePanelData();
  const {fa,s,n}=usePanelCopy();
  const price=useServicePrice();
  const mobile=useIsMobile();
  const key="nv.views.v1."+(preview?"demo":data.settingsScope||"device");
  const [prefs,setPrefs]=useState(()=>preferences(key));
  const [draft,setDraft]=useState<Prefs>();
  const [scope,setScope]=useState("all");
  const [selected,select]=useState<string[]>([]);
  const [details,show]=useState<string[]>([]);
  const [comparing,compare]=useState(false);
  const [page,go]=useState(0);
  const [order,sort]=useState("default");
  const [desc,reverse]=useState(false);
  const view=draft??prefs;
  const pages=Math.ceil(list.length/view.size);
  const current=Math.max(0,Math.min(page,pages-1));
  const kinds=[...new Set(data.services.map(v=>v.kind))];
  const rows=details.map(id=>data.services.find(v=>v.id===id)).filter((v):v is Service=>!!v);
  const label=(k:Field)=>labels[k][fa?0:1];
  const unknown=<span className="text-muted-foreground" title={s("داده در دسترس نیست","Unavailable")}>—</span>;
  const amount=(v:Service)=>inToman(v.amount,v.currency);
  const sorted=[...list].sort((a,b)=>{
    const pinned=Number(!!b.panelLabel?.pinned)-Number(!!a.panelLabel?.pinned);
    const delta=order==="price"?amount(a)-amount(b):
      order==="name"||order==="expiry"||order==="status"?
      String(a[order]).localeCompare(String(b[order]),fa?"fa":"en",{numeric:true}):0;
    return pinned || (desc?-delta:delta);
  });
  const items=sorted.slice(current*view.size,(current+1)*view.size);
  useEffect(()=>{go(0)},[filterKey,order,desc,view.size]);
  useEffect(()=>{setPrefs(preferences(key));setDraft(undefined);select([]);show([])},[key]);
  function save(p:Prefs){
    setPrefs(p);setDraft(undefined);
    try{localStorage.setItem(key,JSON.stringify(p))}
    catch{notice("view","error",fa,s("ذخیره تنظیمات مرورگر ممکن نشد.","Browser preferences could not be saved."))}
  }
  const visible=view.table?view.columns:view.cards[scope]??view.cards.all;
  function change(cols:Field[]){
    setDraft(view.table?{...view,columns:cols}:{...view,cards:{...view.cards,[scope]:cols}});
  }
  async function copy(id:string){
    try{await navigator.clipboard.writeText(id);notice("service-id","success",fa,s("شناسه کپی شد","ID copied"))}
    catch{notice("service-id","error",fa,s("کپی ممکن نشد","Copy failed"))}
  }
  function value(v:Service,k:Field):ReactNode{
    const c=v.capacities;
    const capacity=(number?:number,unit="")=>number!=null&&Number.isFinite(number)?<bdi dir="ltr">{n(number)} {unit}</bdi>:unknown;
    switch(k){
      case "alias":return v.panelLabel?.alias||unknown;
      case "id":return <button className="inline-flex items-center gap-1 break-all" title={s("کپی شناسه","Copy ID")} onClick={()=>void copy(v.id)}><bdi dir="ltr">{v.id}</bdi><Copy size={12}/></button>;
      case "ip":return v.ip||v.ips?.length?<ServiceAddresses service={v}/>:unknown;
      case "country":return v.country&&/^[a-z]{2}$/i.test(v.country)?<span className="inline-flex gap-1 items-center"><CountryFlag code={v.country} size={16}/>{new Intl.DisplayNames(fa?"fa":"en",{type:"region"}).of(v.country.toUpperCase())}</span>:unknown;
      case "site":return v.datacenterId||unknown;
      case "price":return <>{price(amount(v),v.country)} / {cycleLabel(v.billingCycle,fa)}</>;
      case "expiry":return v.expiry?n(v.expiry):unknown;
      case "os":return v.os||unknown;
      case "cpu":return capacity(c?.cores);
      case "ram":return capacity(c?.ramGB,"GB");
      case "disk":return capacity(c?.diskGB,"GB");
      case "traffic":return capacity(v.bandwidthLimit,"GB");
      case "project":return v.panelLabel?.project||unknown;
      case "tags":return v.panelLabel?.tags?.join(" · ")||unknown;
      case "operation":{
        const op=data.requests.filter(r=>r.serviceId===v.id && ["device-operation","ip-operation","recovery-operation"].includes(r.kind))
          .sort((a,b)=>Date.parse(b.createdAt)-Date.parse(a.createdAt))[0];
        return op?<bdi>{op.operation||op.kind} · {op.status}</bdi>:unknown;
      }
      case "backup":return panelServerKinds.includes(v.kind)?<BackupState key={v.id} id={v.id}/>:unknown;
    }
  }
  const controls=(v:Service)=><span className="inline-flex items-center gap-1">
    {v.panelLabel?.pinned&&<Pin size={14} className="text-primary"/>}
    {comparing&&<input type="checkbox" className="size-4 accent-primary" aria-label={s("مقایسه ","Compare ")+v.id}
      checked={selected.includes(v.id)} disabled={selected.length>=4&&!selected.includes(v.id)}
      onChange={e=>select(e.target.checked?[...selected,v.id]:selected.filter(id=>id!==v.id))}/>}
    <Button size="sm" variant="ghost" className="size-8 p-1" title={s("مشاهده سریع","Quick view")} aria-label={s("مشاهده سریع ","Quick view ")+v.id}
      onClick={()=>show([v.id])}><Eye size={16}/></Button>
  </span>;
  const actions=(v:Service)=><div className="flex items-center gap-1">
    <Button size="sm" onClick={()=>onManage(v.id,v.kind)}>{s("مدیریت","Manage")}</Button>
    <ServiceOperationsMenu service={v}/>
    <Button size="sm" variant="outline" onClick={()=>onRenew(v.id,v.kind)}>{s("تمدید","Renew")}</Button>
  </div>;
  const selectClass="rounded-lg bg-card border h-10 px-2 text-sm max-w-full";
  const title=s("مقایسه","Compare");
  return <section className="min-w-0 space-y-3">
    <div className="flex flex-wrap gap-2 items-center text-sm">
      <span className="me-auto">{n(list.length)} {s("نتیجه","results")}</span>
      <select aria-label={s("مرتب‌سازی","Sort by")} className={selectClass} value={order} onChange={e=>sort(e.target.value)}>
        <option value="default">{s("پیش‌فرض","Default order")}</option>
        <option value="name">{s("نام","Name")}</option><option value="status">{s("وضعیت","Status")}</option>
        <option value="price">{label("price")}</option><option value="expiry">{label("expiry")}</option>
      </select>
      {order!=="default"&&<Button variant="outline" aria-label={s("معکوس","Reverse order")} onClick={()=>reverse(!desc)}>{desc?"↓":"↑"}</Button>}
      <Button variant="outline" aria-pressed={comparing} onClick={()=>{compare(!comparing);select([])}}>{comparing?s("لغو","Cancel"):title}</Button>
      {comparing&&<Button disabled={selected.length<2} onClick={()=>show(selected)}>{title} ({n(selected.length)}/‌{n(4)})</Button>}
      <Button variant="outline" disabled={!!draft} onClick={()=>save({...view,table:!view.table})}>
        {view.table?<LayoutGrid size={16}/>:<Table2 size={16}/>}{view.table?s("کارت‌ها","Cards"):s("جدول","Table")}
      </Button>
      <Button variant="outline" aria-expanded={!!draft} onClick={()=>{setScope("all");setDraft(draft?undefined:prefs)}}>
        <Settings2 size={16}/>{view.table?s("ستون‌ها","Columns"):s("تنظیم کارت","Customize cards")}
      </Button>
    </div>
    {draft&&<div className="rounded-xl border bg-card p-4 space-y-3 text-sm">
      <div className="flex flex-wrap items-center gap-3">
        <strong>{s("پیش‌نمایش زنده","Live preview")}</strong>
        {!view.table&&<select className={selectClass} value={scope} onChange={e=>setScope(e.target.value)} aria-label={s("نوع کارت","Card type")}>
          <option value="all">{s("تنظیم مشترک","Shared settings")}</option>
          {kinds.map(k=><option key={k} value={k}>{categoryLabel(k,fa)}</option>)}
        </select>}
      </div>
      <div className="grid gap-3 grid-cols-2 sm:grid-cols-4 lg:grid-cols-6">{fields.map(k=><label key={k} className="flex gap-2 items-center">
        <input type="checkbox" checked={visible.includes(k)} onChange={e=>change(e.target.checked?[...visible,k]:visible.filter(x=>x!==k))}/>{label(k)}
      </label>)}</div>
      <div className="flex gap-2 flex-wrap">
        <Button onClick={()=>save(draft)}>{s("ذخیره نمایش","Save view")}</Button>
        <Button variant="outline" onClick={()=>setDraft(undefined)}>{s("لغو","Cancel")}</Button>
        <Button variant="ghost" onClick={()=>{
          if(view.table)change(initial.columns);
          else if(scope==="all")setDraft({...view,cards:initial.cards});
          else {const cards={...view.cards};delete cards[scope];setDraft({...view,cards})}
        }}>{scope==="all"?s("بازنشانی همه","Reset all"):s("استفاده از تنظیم مشترک","Use shared settings")}</Button>
      </div>
    </div>}
    {view.table?<div className="overflow-x-auto rounded-xl border bg-card">
      <table className="w-full text-start text-sm whitespace-nowrap" data-service-table>
        <thead className="bg-muted text-muted-foreground"><tr>{[s("نام","Name"),s("وضعیت","Status"),...visible.map(label),s("عملیات","Actions")].map(x=><th key={x} className="text-start p-3">{x}</th>)}</tr></thead>
        <tbody>{items.map(v=><tr key={v.id} className="border-t hover:bg-muted/30">
          <td className="p-3 flex items-center gap-1">{controls(v)}<bdi>{v.name}</bdi></td>
          <td className="p-3">{states[v.status]}</td>
          {visible.map(k=><td className="p-3" key={k}>{k==="price"?<><ServiceCost service={v}/> / {cycleLabel(v.billingCycle,fa)}</>:value(v,k)}</td>)}
          <td className="p-3">{actions(v)}</td>
        </tr>)}</tbody>
      </table>
    </div>:<div className="grid sm:grid-cols-2 xl:grid-cols-3 gap-4">
      {items.map(v=>{
        const cols=view.cards[v.kind]??view.cards.all;
        return renderCard(v,k=>cols.includes(k),controls(v),extras.filter(k=>cols.includes(k)).map(k=>
          <div className="text-xs flex justify-between gap-2 break-words" key={k}><span className="text-muted-foreground">{label(k)}</span><bdi className="min-w-0">{value(v,k)}</bdi></div>));
      })}
    </div>}
    <div className="flex items-center flex-wrap justify-end gap-2 text-sm pl-16 pb-5">
      <select className={selectClass} disabled={!!draft} aria-label={s("تعداد نتایج","Page size")} value={view.size} onChange={e=>save({...view,size:Number(e.target.value)})}>
        {[5,10,25,50].map(i=><option key={i} value={i}>{n(i)}</option>)}
      </select>
      {pages>1&&<>
        <Button size="sm" variant="outline" disabled={!current} onClick={()=>go(current-1)}>{s("قبلی","Previous")}</Button>
        <bdi>{n(current+1)} / {n(pages)}</bdi>
        <Button size="sm" variant="outline" disabled={current>=pages-1} onClick={()=>go(current+1)}>{s("بعدی","Next")}</Button>
      </>}
    </div>
    <Sheet open={rows.length>0} onOpenChange={open=>{if(!open)show([])}}>
      <SheetContent side={mobile?"bottom":fa?"left":"right"} dir={fa?"rtl":"ltr"} aria-describedby={undefined}
        className={"overflow-y-auto max-h-[92dvh] sm:max-h-screen p-4 "+(rows.length>1?"sm:w-[90vw] sm:max-w-5xl":"sm:max-w-lg sm:w-full")}>
        <SheetTitle className="px-8 mb-4 text-start">{rows.length>1?title:s("مشاهده سریع","Quick view")}</SheetTitle>
        <div className="overflow-x-auto">
          <div className="grid gap-3 text-sm" style={{gridTemplateColumns:"repeat("+Math.max(rows.length,1)+", minmax(230px,1fr))"}}>
            {rows.map(v=><div key={v.id} className="min-w-0 space-y-3">
              <h3 className="font-bold break-words"><bdi>{v.name}</bdi> · {states[v.status]}</h3>
              {actions(v)}
              <dl className="divide-y">{fields.map(k=><div key={k} className="flex justify-between gap-2 py-2 text-xs">
                <dt className="text-muted-foreground shrink-0">{label(k)}</dt><dd className="min-w-0 break-words">{value(v,k)}</dd>
              </div>)}</dl>
              <p>{s("تیکت‌های مرتبط","Linked tickets")} · {data.tickets.filter(t=>t.context?.resourceId===v.id||t.context?.debtServiceId===v.id).map(t=>"#"+n(t.number)).join(" · ")||unknown}</p>
              <small className="block text-muted-foreground">{s("خط تیره یعنی اطلاعات در دسترس نیست.","A dash means data is unavailable.")}</small>
              {rows.length===1&&panelServerKinds.includes(v.kind)&&<><Suspense fallback={null}><LiveMetrics id={v.id}/></Suspense><ServerProperties serviceId={v.id}/></>}
            </div>)}
          </div>
        </div>
      </SheetContent>
    </Sheet>
  </section>;
}
