import {SiteMark} from "./ServiceMark";
import ServiceAddresses from "./ServiceAddresses";
import {datacenters} from "@/data/datacenters";
import type {UnifiedService} from "@/data/userServices";
import {usePanelCopy} from "./PanelPrimitives";

function explicitSite(v:UnifiedService){
  return v.location?.match(/^(?:دیتاسنتر|data\s*cent(?:er|re))[:\s]+(.+)$/i)?.[1].trim()
    || v.location?.match(/^(.+?)\s+data\s*cent(?:er|re)$/i)?.[1].trim();
}
export function serviceSiteId(v:UnifiedService){
  if(v.datacenterId)return v.datacenterId;
  const name=explicitSite(v);
  if(name==="پارس‌آنلاین"||name==="Pars Online")return "ir-parsonline";
  return name?datacenters.find(d=>d.fa===name||d.en===name)?.id:undefined;
}
export function serviceSite(v:UnifiedService,fa:boolean){
  const site=datacenters.find(d=>d.id===serviceSiteId(v));
  if(site)return fa?site.fa:site.en;
  if(serviceSiteId(v)==="ir-parsonline")return fa?"پارس‌آنلاین":"Pars Online";
  return explicitSite(v)||"—";
}
export function ServiceSite({service,showIP=true}:{service:UnifiedService;showIP?:boolean}){
  const {fa,s}=usePanelCopy();
  const site=serviceSite(service,fa);
  const code=service.country?.toUpperCase();
  const country=code && /^[A-Z]{2}$/.test(code)
    ? new Intl.DisplayNames(fa?"fa":"en",{type:"region",fallback:"none"}).of(code) : undefined;
  return <div data-card-location dir={fa?"rtl":"ltr"} className="flex flex-wrap justify-between items-center gap-2 text-xs">
    <span className="min-w-0 break-words">
      {country && <><bdi>{country}</bdi>{" / "}</>}
      {s("دیتاسنتر","Datacenter")} <SiteMark id={serviceSiteId(service)}/><bdi>{site}</bdi>
    </span>
    {showIP && <ServiceAddresses service={service} card/>}
  </div>;
}
