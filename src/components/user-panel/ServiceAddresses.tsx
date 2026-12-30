import { datacenters } from "@/data/datacenters";
import CountryFlag from "@/components/public/CountryFlag";
import { useState } from "react";
import { Copy, CopyCheck } from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Sheet, SheetContent, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { notice } from "@/components/ui/panel-notice";
import { useIsMobile } from "@/hooks/use-mobile";
import type { UnifiedService } from "@/data/userServices";
import { serviceIPs } from "@/lib/serviceIdentity";
import { usePanelCopy } from "./PanelPrimitives";

export default function ServiceAddresses({ service, card=false, tableCell = false }: {service: UnifiedService; card?:boolean; tableCell?: boolean}) {
  const {s,n,fa}=usePanelCopy();
  const mobile=useIsMobile();
  const [open,setOpen]=useState(false);
  const [copied,setCopied]=useState("");
  const ips=serviceIPs(service);
  const primary=ips[0];
  const ipCode=(address:string)=>service.ipCountries?.[address] || (address===primary?.address && service.kind!=="multilocation" ? service.country : undefined);
  const siteName=(value?:string)=>{
    const site=datacenters.find(dc=>dc.id===value);
    return site?s(site.fa,site.en):value;
  };
  if(!primary)return null;
  const dir=fa?"rtl":"ltr";
  const title=s("نشانی‌های IP","IP addresses");
  const count=n(ips.length-1);
  const toggle=(next:boolean)=>{setOpen(next);setCopied("")};
  const copy=async (value:string)=>{
    const id="copy-ips-"+service.id;
    try{
      await navigator.clipboard.writeText(value);
      setCopied(value);
      notice(id,"success",fa,s("نشانی IP کپی شد","IP address copied"));
    }catch{
      setCopied("");
      notice(id,"error",fa,s("کپی ممکن نشد. نشانی را انتخاب و کپی کنید.","Copy failed. Select and copy the address manually."));
    }
  };
  const ipRegions=service.kind==="multilocation"?
    [...new Set(ips.flatMap(({address})=>{
      const code=service.ipCountries?.[address];
      return typeof code==="string" && /^[a-z]{2}$/i.test(code)?[code.toUpperCase()]:[];
    }))]:[];
  const badge=<button type="button" data-ip-badge aria-label={s(count+" نشانی دیگر",count+" more IPs")}
    className="shrink-0 rounded-full bg-blue-500/10 px-2 py-0.5 text-xs font-medium text-blue-700 dark:text-blue-300 hover:bg-blue-500/20 focus-visible:ring-2 focus-visible:ring-ring">
    {ipRegions.length>0&&<span data-ip-flags className="me-1 inline-flex items-center gap-0.5 align-middle">
      {ipRegions.slice(0,3).map(code=><CountryFlag key={code} code={code} size={16}/>)}
      {ipRegions.length>3&&<span dir="ltr" className="rounded-full bg-muted px-1 text-[10px]" title={s("کشورهای بیشتر","More countries")}>+{n(ipRegions.length-3)}</span>}
    </span>}
    <bdi dir="ltr">+{count}</bdi>
  </button>;
  const all=ips.map(ip=>ip.address).join("\n");
  const list=open && <>
    <div className="min-h-0 overflow-y-auto overscroll-contain divide-y text-sm" data-ip-list>
      {ips.map(({address,family,location},i)=>{
        // A service spanning locations must never lend its primary site to an unrelated IP.
        const code=ipCode(address);
        const country=code && /^[a-z]{2}$/i.test(code)
          ? new Intl.DisplayNames(fa?"fa":"en",{type:"region",fallback:"none"}).of(code.toUpperCase()):undefined;
        const site=siteName(location || (i===0 && service.kind!=="multilocation" ? service.datacenterId : undefined));
        return <div key={address} className="flex items-center gap-2 py-2">
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap gap-2 items-center text-xs text-muted-foreground">
              <bdi dir="ltr">{family}</bdi>
              {!i && <span className="text-blue-700 dark:text-blue-300">{s("اصلی","Primary")}</span>}
              {country&&code&&<><CountryFlag code={code} size={16}/><bdi>{code.toUpperCase()}</bdi></>}
              {(country||site) && <bdi className="break-words">{[country,site].filter(Boolean).join(" · ")}</bdi>}
            </div>
            {tableCell ? <button type="button" dir="ltr" className="block max-w-full font-mono break-all text-start hover:underline focus-visible:underline"
              aria-label={s("کپی ","Copy ")+address} onClick={()=>void copy(address)}>{address}</button>
              : <bdi dir="ltr" className="block font-mono break-all select-all text-start">{address}</bdi>}
          </div>
          {!tableCell && <Button type="button" size="icon" variant="ghost" className="shrink-0" aria-label={s("کپی ","Copy ")+address} onClick={()=>void copy(address)}>
            {copied===address?<CopyCheck size={16}/>:<Copy size={16}/>}
          </Button>}
        </div>
      })}
    </div>
    <Button size="sm" type="button" variant="outline" className="shrink-0 gap-2" onClick={()=>void copy(all)}>
      {copied===all?<CopyCheck size={15}/>:<Copy size={15}/>}{s("کپی همه نشانی‌ها","Copy all IPs")}
    </Button>
  </>;
  return <div dir={card?"ltr":undefined} className={"text-xs flex items-center gap-2 min-w-0"+(card?" nv-card-ip":"")} data-service-ips={service.id}>
    <bdi dir="ltr" className="min-w-0 break-all font-mono">{primary.address}</bdi>
    {(ips.length===1 || tableCell || card) && <button type="button" className="p-1" aria-label={s("کپی ","Copy ")+primary.address} onClick={()=>void copy(primary.address)}>{copied?<CopyCheck size={14}/>:<Copy size={14}/>}</button>}
    {ips.length>1 && (mobile?
      <Sheet open={open} onOpenChange={toggle}>
        <SheetTrigger asChild>{badge}</SheetTrigger>
        <SheetContent side="bottom" dir={dir} aria-describedby={undefined}
          className="flex flex-col gap-2 max-h-[min(280px,85dvh)] rounded-t-2xl p-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
          <SheetTitle className="px-8 text-sm">{title}</SheetTitle>{list}
        </SheetContent>
      </Sheet>:
      <Popover open={open} onOpenChange={toggle}>
        <PopoverTrigger asChild>{badge}</PopoverTrigger>
        <PopoverContent dir={dir} collisionPadding={12} sideOffset={6} aria-label={title}
          className="flex flex-col gap-2 w-[min(23rem,calc(100vw-24px))] max-h-[min(280px,var(--radix-popover-content-available-height))] rounded-xl p-3">
          <h3 className="font-semibold text-sm">{title}</h3>{list}
        </PopoverContent>
      </Popover>)}
  </div>;
}