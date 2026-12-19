import ServiceExplorer from "./ServiceExplorer";
import {locationCountries,publicRegions} from "@/data/publicGeography";
import CountryFlag from "@/components/public/CountryFlag";
import {searchText} from "@/lib/localized-number";
import ServiceOperationsMenu from "./ServiceOperationsMenu";
import { useServicePrice } from "@/hooks/useServicePrice";
import { inToman } from "@/lib/billing";
import BackButton from "./BackButton";
import { lazy, Suspense, useState, useLayoutEffect } from "react";
import { usePanelData, useServiceCatalog } from "@/contexts/PanelDataContext";
import type { ServiceKind } from "@/data/userServices";
import {
  Server,
  ShieldCheck,
  Calendar,
  AlertTriangle,
  Settings,
  RefreshCw,
  Globe,
  Search,
} from "lucide-react";
import { PanelHeading, ColorStat, usePanelCopy } from "./PanelPrimitives";
import { cycleLabel } from "@/lib/service-labels";
import { categoryLabel } from "@/lib/panel-model";
import {
  matchesServiceFilter,
  serviceFilters, type ServiceFilter,
} from "@/lib/service-filters";
import ServiceFilters from "./ServiceFilters";
import ServiceAddresses from "./ServiceAddresses";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
const colors:Record<string,string>={blue:"bg-blue-500",green:"bg-emerald-500",amber:"bg-amber-500",rose:"bg-rose-500",violet:"bg-violet-500"};
const OperationsCenter=lazy(()=>import("./OperationsCenter"));
interface Props {
  onManageService: (id: string, kind?: string) => void;
  onRenewService: (id: string, kind?: string) => void;
  onSuspendService?: (id: string) => void;
  onUnsuspendService?: (id: string) => void;
  onTerminateService?: (id: string) => void;
  onViewInvoice?: (id: string) => void;
  onBack?: () => void;
  initialKind?: ServiceKind | "all";
}
export default function WHMCSServicesPage({
  onManageService,
  onRenewService,
  onBack,
  initialKind = "all",
}: Props) {
  const [history,setHistory]=useState(false);
  const servicePrice = useServicePrice();
  const { userServices, preview } = useServiceCatalog(),
    { fa, s, n } = usePanelCopy();
  const [kind, setKind] = useState<ServiceFilter>(
      initialKind === "cloud" ? "daily" : initialKind,
    ),
    [status, setStatus] = useState("all"),
    [query, setQuery] = useState("");
  const [country,setCountry]=useState("");
  const [dc,setDc]=useState("");
  const [favorite,setFavorite]=useState(false);
  const [extra,setExtra]=useState<Record<string,string>>({});
  const filters=[
    ["region",s("قاره / منطقه","Region")],["cycle",s("دوره پرداخت","Billing cycle")],
    ["expiry",s("سررسید","Due date")],["project",s("پروژه","Project")],["tags",s("برچسب","Tag")],
    ["pin",s("پین‌شده","Pinned")],
  ];
  function options(v:typeof userServices[number]):Record<string,string[]>{
    return {region:[locationCountries.find(c=>c.id===v.country?.toLowerCase())?.region??""],cycle:[v.billingCycle],expiry:[v.expiry],
      project:[v.panelLabel?.project??""],tags:v.panelLabel?.tags??[],pin:v.panelLabel?.pinned?["yes"]:[]};
  }
  const {data}=usePanelData();
  const account=preview?"demo":data.settingsScope;
  const filterKey=account?"nv.filter.v1."+account+"."+initialKind:"";
  const [storageReady,ready]=useState("");
  useLayoutEffect(()=>{
    if(!filterKey)return;
    let frame=0;
    try{
      const cached=JSON.parse(sessionStorage.getItem(filterKey)||"null");
      if(cached && serviceFilters.some(k=>k===cached.kind) && typeof cached.query==="string" &&
        typeof cached.country==="string" && typeof cached.dc==="string" && typeof cached.status==="string" &&
        typeof cached.favorite==="boolean" && cached.extra && Object.values(cached.extra).every(x=>typeof x==="string")){
        setKind(cached.kind);setQuery(cached.query);setCountry(cached.country);setDc(cached.dc);
        setStatus(cached.status);setFavorite(cached.favorite);setExtra(cached.extra);
        frame=requestAnimationFrame(()=>document.getElementById("panel-main")?.scrollTo(0,Number(cached.top)||0));
      }
    }catch{ /* no browser storage */ }
    ready(filterKey);
    return ()=>cancelAnimationFrame(frame);
  },[filterKey]);
  useLayoutEffect(()=>{
    if(!filterKey||storageReady!==filterKey)return;
    const main=document.getElementById("panel-main");
    const save=()=>{
      try{sessionStorage.setItem(filterKey,JSON.stringify({kind,query,country,dc,status,favorite,extra,top:main?.scrollTop}))}catch{/* optional */}
    };
    save();
    main?.addEventListener("scrollend",save);
    return ()=>{save();main?.removeEventListener("scrollend",save)};
  },[filterKey,storageReady,kind,query,country,dc,status,favorite,extra]);
  const countries=Array.from(new Set(userServices.flatMap(v=>v.country?[v.country]:[])));
  const sites=Array.from(new Set(userServices.flatMap(v=>(!country||v.country===country)&&v.datacenterId?[v.datacenterId]:[])));
  const regions=new Intl.DisplayNames(fa?"fa":"en",{type:"region"});
  const states: Record<string, string> = {
    active: s("فعال", "Active"),
    expiring: s("در حال انقضا", "Expiring"),
    expired: s("منقضی", "Expired"),
    suspended: s("تعلیق‌شده", "Suspended"),
    pending: s("در انتظار", "Pending"),
  };
  const filtered = userServices.filter(
    (v) =>
      matchesServiceFilter(v, kind) &&
      (status === "all" || status === v.status) &&
      (!country || v.country===country) && (!dc || v.datacenterId===dc) &&
      (!favorite || v.panelLabel?.favorite) &&
      Object.entries(extra).every(([k,x])=>!x||options(v)[k]?.includes(x)) &&
      searchText([v.panelLabel?.project,...(v.panelLabel?.tags??[]),v.id,v.name,v.productName,v.panelLabel?.alias,v.ip,...(v.ips||[])].join(" ")).includes(searchText(query)),
  );
  return (
    <div className="space-y-6" dir={fa ? "rtl" : "ltr"}>
      <PanelHeading
        title={s("مدیریت سرویس‌ها", "Service management")}
        subtitle={s(
          "وضعیت، صورتحساب و تمدید همه سرویس‌ها",
          "Status, billing and renewal for every service",
        )}
        action={
          onBack && (
            <BackButton variant="outline" onClick={onBack}>
              {s("بازگشت", "Back")}
            </BackButton>
          )
        }
      />
      <div className="grid grid-cols-2 xl:grid-cols-4 gap-3">
        <ColorStat
          title={s("همه سرویس‌ها", "All services")}
          value={n(userServices.length)}
          icon={Server}
        />
        <ColorStat
          title={s("سرویس فعال", "Active services")}
          value={n(userServices.filter((v) => v.status === "active").length)}
          icon={ShieldCheck}
          color="green"
        />
        <ColorStat
          title={s("در حال انقضا", "Expiring")}
          value={n(userServices.filter((v) => v.status === "expiring").length)}
          icon={Calendar}
          color="amber"
        />
        <ColorStat
          title={s("نیازمند بررسی", "Needs attention")}
          value={n(
            userServices.filter((v) =>
              ["expired", "suspended"].includes(v.status),
            ).length,
          )}
          icon={AlertTriangle}
          color="rose"
        />
      </div>
      <details className="rounded-xl border p-3 text-sm" onToggle={e=>setHistory(e.currentTarget.open)}>
        <summary className="cursor-pointer font-medium">{s("مرکز عملیات","Operations center")}</summary>
        {history && <Suspense fallback={<span role="status">…</span>}><OperationsCenter/></Suspense>}
      </details>
      <ServiceFilters value={kind} onChange={setKind} />
      <div className="nv-filters flex flex-wrap items-center gap-3">
        <Input
          className="flex-1 min-w-40"
          placeholder={s("جستجوی سرویس…", "Search services…")}
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
        {country&&<CountryFlag code={country} size={16}/>}{!!countries.length && <select className="rounded-xl border p-3 bg-card max-w-full" aria-label={s("کشور","Country")} value={country} onChange={e=>{setCountry(e.target.value);setDc("")}}>
          <option value="">{s("همه کشورها","All countries")}</option>
          {countries.map(code=><option key={code} value={code}>{/^[a-z]{2}$/i.test(code)?regions.of(code.toUpperCase()):code}</option>)}
        </select>}
        {!!sites.length && <select className="rounded-xl border p-3 bg-card max-w-full" aria-label={s("دیتاسنتر","Datacenter")} value={dc} onChange={e=>setDc(e.target.value)}>
          <option value="">{s("همه دیتاسنترها","All datacenters")}</option>
          {sites.map(id=><option key={id} value={id}>{id}</option>)}
        </select>}
        <Button variant={favorite?"default":"outline"} aria-pressed={favorite} onClick={()=>setFavorite(v=>!v)}>★ {s("علاقه‌مندی‌ها","Favorites")}</Button>
        <select
          className="rounded-xl border p-3 bg-card"
          value={status}
          onChange={(e) => setStatus(e.target.value)}
          aria-label={s("وضعیت سرویس", "Service status")}
        >
          <option value="all">{s("همه وضعیت‌ها", "All statuses")}</option>
          {Object.entries(states).map(([id, label]) => (
            <option key={id} value={id}>
              {label}
            </option>
          ))}
        </select>
        <Button variant="ghost" onClick={()=>{setKind("all");setExtra({});setQuery("");setDc("");setCountry("");setFavorite(false);setStatus("all")}}>{s("پاک‌کردن فیلترها","Clear filters")}</Button>
      </div>
      <details className="text-sm">
        <summary className="cursor-pointer text-muted-foreground">{s("فیلترهای بیشتر","More filters")} ({n(Object.values(extra).filter(Boolean).length)})</summary>
        <div className="nv-filters flex flex-wrap gap-2 mt-2">{filters.map(([k,label])=>{
          const values=[...new Set(userServices.flatMap(v=>options(v)[k]).filter(Boolean))];
          if(!values.length&&!extra[k])return null;
          return <select key={k} className="max-w-full rounded-xl border bg-card px-2" aria-label={label} value={extra[k]??""}
            onChange={e=>setExtra({...extra,[k]:e.target.value})}>
            <option value="">{label}</option>
            {values.map(x=><option key={x} value={x}>{k==="cycle"?cycleLabel(x as typeof userServices[number]["billingCycle"],fa):
              k==="region"?publicRegions.find(r=>r.id===x)?.title[fa?0:1]??x:k==="pin"?s("فقط پین‌شده","Pinned only"):k==="expiry"?n(x):x}</option>)}
          </select>
        })}</div>
      </details>
      <ServiceExplorer list={filtered} states={states} onManage={onManageService} onRenew={onRenewService}
        filterKey={JSON.stringify([query,kind,country,dc,status,favorite,extra])} renderCard={(v,visible,actions,details) => (
          <article
            key={v.id}
            className={
              "nv-panel-card border-t-4 flex flex-col gap-2.5 " +
              (v.kind === "dedicated"
                ? "border-t-amber-500"
                : v.kind === "hosting"
                  ? "border-t-violet-500"
                  : "border-t-blue-500")
            }
          >
            <div className="flex gap-3 items-start">
              <span className="rounded-xl bg-blue-500/10 text-blue-500 p-3">
                {visible("country")&&v.country?<CountryFlag code={v.country} size={16}/>:<Server size={20} />}
              </span>
              <div className="flex-1 min-w-0">
                <h2 className="font-bold text-sm break-words">{v.panelLabel?.favorite && <span className="text-amber-500">★ </span>}
                  {v.panelLabel?.color && <span className={"inline-block rounded-full size-2 me-1 "+colors[v.panelLabel.color]}/>}
                  {visible("alias")&&v.panelLabel?.alias && <><bdi>{v.panelLabel.alias}</bdi> · </>}<bdi>{v.name}</bdi></h2>
                {visible("id")&&<p className="text-xs text-muted-foreground mt-2" dir="ltr">
                  {v.id}
                </p>}
              </div>
              {actions}
              <span className={"rounded-full p-1.5 text-[10px] "+(v.status==="active"?"bg-emerald-500/10 text-emerald-700 dark:text-emerald-300":"bg-amber-500/10 text-amber-800 dark:text-amber-300")}>
                {states[v.status]}
              </span>
            </div>
            <p className="text-xs text-muted-foreground">
              <bdi>{v.productName}</bdi> · {categoryLabel(v.kind, fa)}
            </p>
            {(visible("ip")||visible("expiry"))&&<div className="text-xs bg-muted/40 p-3 rounded-xl space-y-2">
              {visible("ip")&&<ServiceAddresses service={v}/>}
              {visible("expiry")&&<p>
                {s("سررسید", "Due date")}: {n(v.expiry)}
              </p>}
            </div>}
            {details}
            {visible("price")&&<p className="font-bold text-sm">
              {servicePrice(inToman(v.amount, v.currency), v.country)}{" "}
              <span className="font-normal text-xs text-muted-foreground">
                / {cycleLabel(v.billingCycle, fa)}
              </span>
            </p>}

            <div className="mt-auto flex flex-wrap gap-2" data-service-footer>
              <Button
                className="flex-1 gap-1 px-2"
                onClick={() => onManageService(v.id, v.kind)}
              >
                <Settings size={15} />
                {s("مدیریت", "Manage")}
              </Button>
              <ServiceOperationsMenu service={v}/>
              <Button
                variant="outline"
                className="gap-1 px-2"
                onClick={() => onRenewService(v.id, v.kind)}
              >
                <RefreshCw size={15} />
                {s("تمدید", "Renew")}
              </Button>
            </div>
          </article>
        )}/>
      {!filtered.length && (
        <p className="rounded-2xl border p-8 text-sm text-muted-foreground">
          {s("سرویسی یافت نشد.", "No services found.")}
        </p>
      )}
    </div>
  );
}
