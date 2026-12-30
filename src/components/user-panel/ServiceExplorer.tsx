import { panelStamp } from "@/lib/panel-date";
import { serviceSite, serviceSiteId } from "./ServiceSite";
import { ServiceMark,SiteMark } from "./ServiceMark";
import { ServiceCost, serviceDueDate, servicePeriod } from "./ServiceCost";
import { useLayoutEffect, useRef, lazy, Suspense, useState, useEffect, type ReactNode } from "react";
import { Eye, Settings2, LayoutGrid, Table2, Copy, Pin } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetTitle } from "@/components/ui/sheet";
import { notice } from "@/components/ui/panel-notice";
import { usePanelData } from "@/contexts/PanelDataContext";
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

const RuntimeLight=lazy(()=>import("./DeviceManagement").then(module=>({default:function RuntimeLight({id}:{id:string}){
  const {s}=usePanelCopy();
  const {device}=module.useDeviceDetails(id);
  const state=device?.state??"unknown";
  const moving=["starting","stopping","restarting"].includes(state);
  const label=state==="running"?s("روشن","Running"):state==="stopped"?s("خاموش","Stopped"):moving?s("در حال پردازش","Processing"):state==="rescue"?s("حالت نجات","Rescue mode"):s("وضعیت دستگاه نامشخص","Device state unknown");
  return <span tabIndex={0} role="img" aria-label={label} title={label} data-runtime={state}
    className={"size-2.5 shrink-0 rounded-full ring-1 ring-border "+(state==="running"?"bg-green-500":state==="stopped"?"bg-red-500":moving?"bg-orange-500":"bg-slate-400")}/>;
}})));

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
      panelStamp(new Date(report.lastBackupSuccess),fa?"fa-IR":"en-US"):
      report?.lastBackupStatus==="failed"?s("ناموفق","Failed"):
      report?.lastBackupStatus==="running"?s("در حال اجرا","Running"):s("تأیید نشده","Unverified"))}
    <button className="underline" disabled={busy} onClick={()=>void check()}>{busy?"…":s("استعلام بکاپ","Check backup")}</button>
  </span>;
}
const labels = {
  alias:["نام مستعار","Alias"], id:["شناسه","ID"], country:["کشور","Country"],
  site:["دیتاسنتر","Datacenter"], ip:["نشانی IP","IP"], os:["سیستم‌عامل","Operating system"],
  resources:["منابع","Resources"], cpu:["هسته پردازنده","CPU cores"], ram:["حافظه","RAM"], disk:["دیسک","Disk"],
  traffic:["ترافیک","Traffic"], price:["هزینه","Cost"], expiry:["سررسید","Due date"],
  backup:["آخرین بکاپ","Last backup"], operation:["آخرین عملیات","Last operation"],
  tags:["برچسب‌ها","Tags"], project:["پروژه","Project"],
} as const;
type Field=keyof typeof labels;
const fields=(Object.keys(labels) as Field[]).filter(k=>k!=="resources") as Field[];
const tableFields:Field[]=[...fields.filter(k=>k!=="cpu"&&k!=="ram"),"resources"];
const standard:Field[]=["country","ip","site","price","expiry"];
function normalizeColumns(cols:Field[]){
  const unique:Field[]=Array.from(new Set(cols.map(k=>k==="cpu"||k==="ram"?"resources" as const:k)));
  return unique.length>5?[...standard.filter(k=>unique.includes(k)),...unique.filter(k=>!standard.includes(k))].slice(0,5):unique;
}
const defaults:Field[]=["alias","id","country","ip","price","expiry"];
const extras=fields.filter(k=>!defaults.includes(k));
type Prefs={table:boolean;size:number;columns:Field[];cards:Record<string,Field[]>};
const initial:Prefs={table:false,size:10,columns:standard,cards:{all:defaults}};
function preferences(key:string):Prefs{
  try {
    const p=JSON.parse(localStorage.getItem(key) || "null");
    const valid=(v:unknown)=>Array.isArray(v)&&v.every(k=>(fields.includes(k)||k==="resources"));
    if(p && typeof p.table==="boolean" && [5,10,25,50].includes(p.size) && valid(p.columns)
      && valid(p.cards?.all) && Object.values(p.cards).every(valid))return {...p,columns:normalizeColumns(p.columns)};
  }catch{ /* storage may be disabled */ }
  return initial;
}

type Props={
  list:Service[]; states:Record<string,string>; filterKey:string;
  onManage:(id:string,kind:string)=>void; onRenew:(id:string,kind:string)=>void;
  renderCard:(v:Service,visible:(field:Field)=>boolean,actions:ReactNode,extra:ReactNode)=>ReactNode;
};

// Fit only long display labels. Never resize the table or its adjacent cells.
function TableCost({service, fa}:{service:Service; fa:boolean}) {
  const {displayUnit}=usePanelCopy();
  const ref = useRef<HTMLSpanElement>(null);
  useLayoutEffect(() => {
    const label = ref.current!;
    const cell = label.parentElement!;
    const fit = () => {
      const ratio = cell.clientWidth / label.offsetWidth;
      label.style.transform = ratio > 0 && ratio < 1 ? `scaleX(${ratio})` : "";
    };
    const observer = new ResizeObserver(fit);
    observer.observe(cell);
    observer.observe(label);
    fit();
    return () => observer.disconnect();
  }, []);
  return <span ref={ref} data-cycle={service.billingCycle} data-unit={displayUnit} className="service-cost-label"><ServiceCost service={service}/>{servicePeriod(service.billingCycle,cycleLabel(service.billingCycle,fa),fa && displayUnit==="USD")}</span>;
}

export default function ServiceExplorer({list,states,onManage,onRenew,renderCard,filterKey}:Props){
  const {data,preview}=usePanelData();
  const {fa,s,n,displayUSD}=usePanelCopy();
  const mobile=useIsMobile();
  const key="nv.views.v1."+(preview?"demo":data.settingsScope||"device");
  const [prefs,setPrefs]=useState(()=>preferences(key));
  const [draft,setDraft]=useState<Prefs>();
  const [scope,setScope]=useState("all");
  const [details,show]=useState<string[]>([]);
  const [page,go]=useState(0);
  const [order,sort]=useState("default");
  const [desc,reverse]=useState(false);
  const view=draft??prefs;
  const pages=Math.ceil(list.length/view.size);
  const current=Math.max(0,Math.min(page,pages-1));
  const kinds=[...new Set(data.services.map(v=>v.kind))];
  const rows=details.map(id=>data.services.find(v=>v.id===id)).filter((v):v is Service=>!!v);
  const label=(k:Field)=>labels[k][fa?0:1];
  const unknown=<span className="service-empty text-muted-foreground" title={s("داده در دسترس نیست","Unavailable")}>—</span>;
  const amount=(v:Service)=>inToman(v.amount,v.currency);
  const sorted=[...list].sort((a,b)=>{
    const pinned=Number(!!b.panelLabel?.pinned)-Number(!!a.panelLabel?.pinned);
    const delta=order==="price"?amount(a)-amount(b):
      order==="name"||order==="expiry"||order==="status"?
      String(a[order]).localeCompare(String(b[order]),fa?"fa":"en",{numeric:true}):0;
    return pinned || (desc?-delta:delta);
  });
  const [slide,setSlide]=useState("");
  function turn(target:number){
    setSlide(view.table?"":(target>current)!==fa?"nv-page-next":"nv-page-prev");
    go(target);
  }
  const items=sorted.slice(current*view.size,(current+1)*view.size);
  useEffect(()=>{setSlide("");go(0)},[filterKey,order,desc,view.size]);
  useEffect(()=>{setPrefs(preferences(key));setDraft(undefined);show([])},[key]);
  function save(p:Prefs){
    setPrefs(p);setDraft(undefined);
    try{localStorage.setItem(key,JSON.stringify(p))}
    catch{notice("view","error",fa,s("ذخیره تنظیمات مرورگر ممکن نشد.","Browser preferences could not be saved."))}
  }
  const visible=view.table?view.columns:view.cards[scope]??view.cards.all;
  function change(cols:Field[]){
    setDraft(view.table?{...view,columns:normalizeColumns(cols)}:{...view,cards:{...view.cards,[scope]:cols}});
  }
  async function copy(id:string){
    try{await navigator.clipboard.writeText(id);notice("service-id","success",fa,s("شناسه کپی شد","ID copied"))}
    catch{notice("service-id","error",fa,s("کپی ممکن نشد","Copy failed"))}
  }
  function value(v:Service,k:Field,tableCell=false):ReactNode{
    const c=v.capacities;
    const capacity=(number?:number,unit="")=>number!=null&&Number.isFinite(number)?<bdi dir="ltr">{n(number)} {unit}</bdi>:unknown;
    switch(k){
      case "alias":return v.panelLabel?.alias?n(v.panelLabel.alias):unknown;
      case "id":return <span className="service-id inline-flex items-center gap-1 break-all"><bdi dir="ltr">{v.id}</bdi><button type="button" aria-label={s("کپی شناسه ","Copy ID ")+v.id} title={s("کپی شناسه","Copy ID")} onClick={()=>void copy(v.id)}><Copy size={12}/></button></span>;
      case "ip":return v.ip||v.ips?.length?<ServiceAddresses service={v} tableCell={tableCell}/>:unknown;
      case "country": {
        if(!fa && v.country && /^[a-z]{2}$/i.test(v.country)){
          const code=v.country.toUpperCase();
          const name=new Intl.DisplayNames("en",{type:"region",fallback:"none"}).of(code);
          if(name)return <span tabIndex={0} title={name} aria-label={name} className="service-country relative inline-flex gap-1 items-center"><CountryFlag code={code} size={16}/>{code}<span role="tooltip" className="absolute bottom-full z-20 rounded bg-popover text-popover-foreground p-1 shadow whitespace-nowrap">{name}</span></span>;
        }
        if(!v.country || !/^[a-z]{2}$/i.test(v.country))return unknown;
        return <span className="inline-flex flex-col items-center max-w-full">
          <span dir="rtl" className="service-country inline-flex gap-1 items-center"><CountryFlag code={v.country} size={16}/>{new Intl.DisplayNames("fa",{type:"region"}).of(v.country.toUpperCase())}</span>
        </span>;
      }
      case "site":return tableCell?serviceSite(v,fa).split(" — ")[0]:<span className="inline-flex items-center gap-1"><SiteMark id={serviceSiteId(v)}/>{serviceSite(v,fa)}</span>;
      case "price":return <><ServiceCost service={v}/>{servicePeriod(v.billingCycle,cycleLabel(v.billingCycle,fa),fa&&displayUSD)}</>;
      case "expiry":return serviceDueDate(v,fa);
      case "os":return v.os||unknown;
      case "resources": {
        const parts=[Number.isFinite(c?.cores)?n(c!.cores!)+" vCPU":null,Number.isFinite(c?.ramGB)?n(c!.ramGB!)+" GB RAM":null].filter(Boolean);
        return <bdi dir="ltr" className="whitespace-nowrap text-xs tabular-nums" title={parts.length?undefined:s("منابع ثبت نشده","Resources unavailable")}>{parts.join(" | ")||"—"}</bdi>;
      }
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
    <Button size="sm" variant="ghost" className="size-8 p-1" title={s("مشاهده سریع","Quick view")} aria-label={s("مشاهده سریع ","Quick view ")+v.id}
      onClick={()=>show([v.id])}><Eye size={16}/></Button>
  </span>;
  const renew=(v:Service)=><Button size="sm" variant="outline" onClick={()=>onRenew(v.id,v.kind)}>{s("تمدید","Renew")}</Button>;
  const actions=(v:Service,separateRenew=false)=><div className="flex flex-wrap items-center gap-1">
    <Button size="sm" onClick={()=>onManage(v.id,v.kind)}>{s("مدیریت","Manage")}</Button>
    <ServiceOperationsMenu service={v}/>
    {!separateRenew && renew(v)}
  </div>;
  const selectClass="rounded-lg bg-card border h-10 px-2 text-sm max-w-full";
  return <section className="min-w-0 space-y-3">
    <div className="flex flex-wrap gap-2 items-center text-sm">
      <span className="me-auto">{n(list.length)} {s("نتیجه","results")}</span>
      <select aria-label={s("مرتب‌سازی","Sort by")} className={selectClass} value={order} onChange={e=>sort(e.target.value)}>
        <option value="default">{s("پیش‌فرض","Default order")}</option>
        <option value="name">{s("نام","Name")}</option><option value="status">{s("وضعیت","Status")}</option>
        <option value="price">{label("price")}</option><option value="expiry">{label("expiry")}</option>
      </select>
      {order!=="default"&&<Button variant="outline" aria-label={s("معکوس","Reverse order")} onClick={()=>reverse(!desc)}>{desc?"↓":"↑"}</Button>}
      <select className="rounded-lg border bg-card h-8 px-1" disabled={!!draft} aria-label={s("تعداد نتایج","Page size")} value={view.size} onChange={e=>save({...view,size:Number(e.target.value)})}>
        {[5,10,25,50].map(i=><option key={i} value={i}>{n(i)}</option>)}
      </select>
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
      {view.table&&<p role="status" data-column-count><bdi dir="ltr">{n(visible.length+2)}/{n(7)}</bdi> {s("ستون، ۲ ثابت و حداکثر ۵ انتخابی","columns, 2 fixed and up to 5 optional")} — {s("نام سرویس و عملیات ثابت‌اند","Service name and actions are fixed")}{visible.length===5&&s(" · ابتدا یک ستون را بردارید"," · Deselect a column first")}</p>}
      <div className="grid gap-x-2 gap-y-1 text-sm grid-cols-2 sm:grid-cols-4 lg:grid-cols-6">{(view.table?tableFields:fields).map(k=><label key={k} className="flex gap-2 items-center">
        <input type="checkbox" data-column={k} disabled={view.table&&visible.length>=5&&!visible.includes(k)} checked={visible.includes(k)} onChange={e=>change(e.target.checked?[...visible,k]:visible.filter(x=>x!==k))}/>{label(k)}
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
    {view.table?<div className="mx-auto w-full max-w-[1136px] service-table-frame mt-9 min-w-0 rounded-xl border bg-card [container-type:inline-size]">
      <table className="w-full text-start text-sm service-list service-seven" data-service-table lang={fa?"fa":"en"}>
        <thead className="bg-muted text-muted-foreground"><tr>{[s("نام سرویس","Service name"),...visible.map(label),s("عملیات","Actions")].map((x,i)=><th key={x} data-field={i>0?visible[i-1]:undefined} className="text-start p-3">{x}</th>)}</tr></thead>
        <tbody>{items.map(v=><tr key={v.id} className="border-t hover:bg-muted/30">
          <td className="p-2"><span className="service-field text-muted-foreground">{s("نام","Name")} </span><div className="service-name flex items-center gap-1"><ServiceMark service={v}/><bdi title={v.name} tabIndex={0} className="min-w-0 truncate" data-name={v.name}>{v.name}</bdi><span className="order-first inline-flex items-center gap-1 me-1">
            {panelServerKinds.includes(v.kind)?<Suspense fallback={<span className="size-2.5 rounded-full bg-slate-400"/>}><RuntimeLight id={v.id}/></Suspense>:
              <span role="img" title={states[v.status]} aria-label={states[v.status]} className="size-2.5 rounded-full bg-slate-400"/>}
            {controls(v)}</span></div></td>
          {visible.map(k=><td data-field={k} className="p-2" key={k}><span className="service-field text-muted-foreground">{label(k)} </span><div className={k==="expiry"?"service-due":k==="country"||k==="resources"?"min-w-0 text-center":"min-w-0"}>{k==="expiry"?<><bdi className={serviceDueDate(v,fa)==="—"?"text-center":undefined}>{serviceDueDate(v,fa)}</bdi></>:k==="price"?<TableCost service={v} fa={fa}/>:k==="site"?<div className="flex items-center justify-center gap-1"><SiteMark id={serviceSiteId(v)}/><bdi dir="auto">{value(v,k,true)}</bdi></div>:value(v,k,true)}</div></td>)}
          <td className="p-3"><span className="service-field text-muted-foreground">{s("عملیات","Actions")} </span>{actions(v)}</td>
        </tr>)}</tbody>
      </table>
    </div>:<div key={current} className={"grid sm:grid-cols-2 xl:grid-cols-3 gap-4 "+slide} onAnimationEnd={()=>setSlide("")}>
      {items.map(v=>{
        const cols=view.cards[v.kind]??view.cards.all;
        return renderCard(v,k=>cols.includes(k),controls(v),extras.filter(k=>k!=="site"&&cols.includes(k)).map(k=>
          <div className="text-xs flex justify-between gap-2 break-words" key={k}><span className="text-muted-foreground">{label(k)}</span><bdi className="min-w-0">{value(v,k)}</bdi></div>));
      })}
    </div>}
    {pages>1&&<nav aria-label={s("صفحه‌بندی سرویس‌ها","Service pages")} className="flex items-center flex-wrap justify-end gap-1 text-sm pb-5">
      <bdi aria-live="polite">{n(current+1)} / {n(Math.max(pages,1))}</bdi>
      <>
        <Button size="sm" variant="outline" disabled={!current} onClick={()=>turn(0)}>{s("اولین","First")}</Button>
        <Button size="sm" variant="outline" disabled={!current} onClick={()=>turn(current-1)}>{s("قبلی","Previous")}</Button>

        <Button size="sm" variant="outline" disabled={current>=pages-1} onClick={()=>turn(current+1)}>{s("بعدی","Next")}</Button>
        <Button size="sm" variant="outline" disabled={current>=pages-1} onClick={()=>turn(pages-1)}>{s("آخرین","Last")}</Button>
      </>
    </nav>}
    <Sheet open={rows.length>0} onOpenChange={open=>{if(!open)show([])}}>
      <SheetContent side={mobile?"bottom":fa?"left":"right"} dir={fa?"rtl":"ltr"} aria-describedby={undefined}
        className={"overflow-y-auto max-h-[92dvh] sm:max-h-screen p-4 "+(rows.length>1?"sm:w-[90vw] sm:max-w-5xl":"sm:max-w-lg sm:w-full")}>
        <SheetTitle className="px-8 mb-4 text-start">{s("مشاهده سریع","Quick view")}</SheetTitle>
        <div className="overflow-x-auto">
          <div className="grid gap-3 text-sm" style={{gridTemplateColumns:"repeat("+Math.max(rows.length,1)+", minmax(230px,1fr))"}}>
            {rows.map(v=><div key={v.id} className="min-w-0 space-y-3">
              <h3 className="font-bold break-words nv-quick-name"><span dir={fa?"rtl":"ltr"} className="inline-flex items-center gap-1"><ServiceMark service={v}/><bdi>{v.name}</bdi></span> · {states[v.status]}</h3>
              {rows.length>1 && actions(v)}
              <dl className="divide-y">{[
                [s("نسخه کرنل","Kernel version"),v.kernelVersion],
                [s("کنترل‌پنل","Control panel"),v.panel],
                [s("نسخه کنترل‌پنل","Panel version"),v.panel?v.panelVersion:undefined],
                ["CMS",v.cms],
                [s("نسخه CMS","CMS version"),v.cms?v.cmsVersion:undefined]
              ].map(([label,item])=><div key={label} className="flex justify-between gap-2 py-2 text-xs"><dt>{label}</dt><dd><bdi>{typeof item==="string"&&item.trim()||s("در دسترس نیست","Unavailable")}</bdi></dd></div>)}{fields.map(k=><div key={k} className="flex justify-between gap-2 py-2 text-xs">
                <dt className="text-muted-foreground shrink-0">{label(k)}</dt><dd className="min-w-0 break-words">{k==="os"&&!v.os?s("در دسترس نیست","Unavailable"):value(v,k)}</dd>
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
