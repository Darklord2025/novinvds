import {Lock as PortLock} from "lucide-react";
import {searchEdit} from "@/lib/panel-display-text";
import { useState } from "react";
import { Package } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useOptionalPanelData } from "@/contexts/PanelDataContext";
import { vpsApps, vpsAppCompatibility, type VpsApp, type InstalledVpsApp } from "../../../supabase/functions/_shared/vps-app-catalog";
import { usePanelCopy } from "./PanelPrimitives";
import { DeviceAction } from "./DeviceManagement";

export default function VpsAppCatalog({os,resources,selected,onSelect,serviceId,verifiedTarget,targetName}:{os?:{product:string;version:string};
  resources:{cpu?:number;ram?:number;disk?:number};selected?:string;onSelect?:(id:string)=>void;serviceId?:string;
  verifiedTarget?:boolean;targetName?:string}) {
  const {s,n}=usePanelCopy();
  const panel=useOptionalPanelData();
  const preview=panel?.preview;
  const [query,setQuery]=useState("");
  const [category,setCategory]=useState("");
  const [platform,setPlatform]=useState("");
  const [target,setTarget]=useState("");
  const [view,setView]=useState<"catalog"|"installed">("catalog");
  const [inventory,setInventory]=useState<InstalledVpsApp[]>();
  const [loading,setLoading]=useState(false);
  const [inventoryError,setInventoryError]=useState(false);
  const [details,setDetails]=useState<VpsApp>();
  const names:Record<string,string>={
    web:s("وب و پراکسی","Web and reverse proxy"),hosting:s("مدیریت هاست","Hosting management"),
    database:s("دیتابیس","Database"),container:s("کانتینر","Containers"),monitor:s("مانیتورینگ","Monitoring"),
    development:s("توسعه","Development"),files:s("مدیریت فایل","File management"),backup:s("پشتیبان‌گیری","Backups"),
    cms:s("مدیریت محتوا","Content management"),business:s("برنامه‌های تجاری","Business applications"),
  };
  const platformProfile = platform==="ubuntu" ? {product:"ubuntu",version:"24.04 LTS"}
    : platform==="debian" ? {product:"debian",version:"12"} : undefined;
  const matches=vpsApps.filter(app=>(!category || category===app.category) &&
    target!=="managed" &&
    (!platformProfile || vpsAppCompatibility(app,platformProfile,resources)!=="os") &&
    [app.name,app.publisher,names[app.category]].some(value=>value.toLowerCase().includes(query.trim().toLowerCase())));
  async function showInstalled(refresh=false) {
    setView("installed");
    if (!panel || !serviceId || preview || (inventory && !refresh) || loading) return;
    setLoading(true);setInventoryError(false);
    try {
      const result=await panel.action("server-installed-apps-v1",{serviceId});
      setInventory(result.apps);
    } catch {setInventoryError(true);}
    finally {setLoading(false);}
  }
  const requirements=(app:VpsApp)=><bdi>{n(app.minimum.cpu)} vCPU · {n(app.minimum.ram)} GB RAM · {n(app.minimum.disk)} GB Disk</bdi>;
  const route=(app:VpsApp)=>app.method==="container"?s("تصویر کانتینر روی ماشین مجازی","Container image on the VM"):
    s("بستهٔ سیستم‌عامل روی ماشین مجازی","System package on the VM");

  return <Card className="rounded-2xl">
    <CardHeader><CardTitle className="flex items-center gap-2 text-base"><Package size={18} className="text-blue-500"/>
      {s("بازارچه نرم‌افزار VPS","VPS software marketplace")}</CardTitle></CardHeader>
    <CardContent className="space-y-4">
      <div className="flex flex-wrap gap-2" role="group" aria-label={s("نمای بازارچه","Marketplace view")}>
        <Button variant={view==="catalog"?"secondary":"outline"} aria-pressed={view==="catalog"} onClick={()=>setView("catalog")}>
          {s("کاتالوگ برنامه‌ها","App catalog")}
        </Button>
        <Button variant={view==="installed"?"secondary":"outline"} aria-pressed={view==="installed"} onClick={()=>void showInstalled()}>
          {s("برنامه‌های نصب‌شدهٔ من","My installed applications")}
        </Button>
      </div>
      {view==="installed" ? <section className="space-y-3 rounded-xl border bg-muted/20 p-4">
        {!serviceId && <p>{s("برنامه‌های نصب‌شده را از بازارچهٔ سرور موردنظر مشاهده کنید.","Open the marketplace on a server to view its installed applications.")}</p>}
        {serviceId && preview && <p>{s("در پیش‌نمایش، فهرست برنامه‌های نصب‌شدهٔ این سرور در دسترس نیست.","The preview has no verified installed-app inventory for this server.")}</p>}
        {loading && <p role="status">{s("در حال دریافت فهرست…","Loading installed applications…")}</p>}
        {inventoryError && <><p role="alert">{s("فهرست معتبر از ارائه‌دهنده دریافت نشد.","A verified inventory could not be retrieved from the provider.")}</p>
          <Button variant="outline" onClick={()=>void showInstalled(true)}>{s("تلاش دوباره","Try again")}</Button></>}
        {inventory&&!inventoryError&&<Button size="sm" variant="outline" onClick={()=>void showInstalled(true)} disabled={loading}>
          {s("به‌روزرسانی برنامه‌ها","Refresh applications")}</Button>}
        {inventory && !inventoryError && (inventory.length ? <ul className="space-y-2">{inventory.map(app=><li key={app.id} className="space-y-2 rounded-lg border p-3">
          <div className="flex flex-wrap gap-2"><bdi>{app.name}</bdi><bdi>{app.version}</bdi>
            {app.state&&<span>{app.state==="running"?s("در حال اجرا","Running"):app.state==="stopped"?s("متوقف","Stopped"):s("نامشخص","Unknown")}</span>}
          </div>
          {panel&&serviceId&&verifiedTarget&&<div className="flex flex-wrap gap-2">
            {app.operations?.map(operation=><DeviceAction key={operation} serviceId={serviceId} request={{operation,resourceId:app.id}}/>)}
          </div>}</li>)}</ul>:
          <p>{s("ارائه‌دهنده هیچ برنامهٔ نصب‌شده‌ای گزارش نکرده است.","The provider reports no installed applications.")}</p>)}
      </section> : <>
      {targetName && <p className="text-sm">{s("سرور مقصد","Target server")} · <bdi>{targetName}</bdi></p>}
      <p className="text-sm text-muted-foreground">{onSelect
        ? s("انتخاب اختیاری است. نسخه، هزینه و امکان نصب در استعلام تأیید می‌شوند.","Selection is optional. The quote confirms version, cost and availability.")
        : verifiedTarget ? s("نسخه، مجوز، هزینه و سازگاری برای هر برنامه در استعلام بررسی می‌شوند.","Each quote checks version, license, cost and compatibility.")
          : s("نصب و گزارش عملیات پس از اتصال و تأیید ارائه‌دهنده در دسترس خواهند بود.","Installation and operation history require a verified provider connection.")}</p>
      <div className="flex flex-wrap gap-2">
        <Input className="max-w-sm" aria-label={s("جست‌وجوی نرم‌افزار","Search software")} value={n(query)} onChange={event=>setQuery(searchEdit(event.currentTarget,n))}/>
        <select className="rounded-lg border bg-background p-2 text-sm" value={platform} onChange={event=>setPlatform(event.target.value)}
          aria-label={s("سیستم‌عامل مرجع","Reference operating system")}>
          <option value="">{s("همهٔ سیستم‌عامل‌ها","All operating systems")}</option>
          <option value="ubuntu">Ubuntu 24.04 LTS</option>
          <option value="debian">Debian 12</option>
        </select>
        <select className="rounded-lg border bg-background p-2 text-sm" value={target} onChange={event=>setTarget(event.target.value)}
          aria-label={s("محیط استقرار","Deployment target")}>
          <option value="">{s("همهٔ محیط‌های استقرار","All deployment targets")}</option>
          <option value="vm">{s("ماشین مجازی لینوکس","Linux virtual machine")}</option>
          <option value="managed">{s("محیط مدیریت‌شدهٔ برنامه","Managed application environment")}</option>
        </select>
        {onSelect && selected && <Button variant="outline" onClick={()=>onSelect("")}>{s("بدون نرم‌افزار","No software")}</Button>}
      </div>
      <div className="flex flex-wrap gap-2" role="group" aria-label={s("دسته‌بندی نرم‌افزار","Software category")}>
        {[["",s("همه دسته‌ها","All categories")],...Object.entries(names)].map(([id,name]) =>
          <Button key={id} type="button" size="sm" variant={category===id?"secondary":"outline"}
            aria-pressed={category===id} onClick={()=>setCategory(id)}>{name}</Button>
        )}
      </div>
      {!matches.length && <p role="status" className="text-sm text-muted-foreground">{target==="managed"
        ?s("کاتالوگ فعلی برنامه‌ای برای محیط مدیریت‌شده ندارد.","The current catalog has no apps for managed application environments.")
        :s("نرم‌افزاری پیدا نشد.","No matching software.")}</p>}
      <ul className="grid gap-3 sm:grid-cols-2">
        {matches.map(app=>{
          const status=os?vpsAppCompatibility(app,os,resources):"unknown";
          return <li key={app.id} className="min-w-0 rounded-xl border bg-muted/20 p-3 text-sm space-y-2">
            <div><h3 className="font-semibold">{app.name}</h3><p className="text-muted-foreground">{app.publisher} · {names[app.category]}</p></div>
            <p className="text-xs">{requirements(app)}</p>
            <p className="text-xs">{s("پروفایل مرجع","Reference profile")} · {["Ubuntu 24.04 LTS","Debian 12"].map(label=><bdi key={label} dir="ltr" className="inline-block rounded-md border bg-background px-2 py-1 m-0.5 font-medium">{label}</bdi>)}</p>
            <p className="text-xs">{app.method==="container"?s("نصب از تصویر کانتینر","Container image"):s("بستهٔ سیستم‌عامل","System package")} · <bdi>{app.ports==="Application dependent"?s("پورت وابسته به برنامه","Application ports vary"):
              app.ports==="Outbound to backup destination"?s("اتصال خروجی به مقصد پشتیبان","Outbound to backup destination"):app.ports.split(", ").map(port=><span key={port} className="inline-flex items-center gap-1 rounded-md bg-primary/10 px-2 py-1 m-0.5"><bdi dir="ltr">{port.replace(" (private)","")}</bdi>{port.endsWith("(private)")&&<><PortLock size={12}/>{s("خصوصی","Private")}</>}</span>)}</bdi></p>
            <p className="text-xs text-muted-foreground">{status==="compatible"?s("سازگار با شرایط مرجع","Meets reference requirements"):
              status==="resources"?s("منابع کافی نیست","Insufficient reference resources"):status==="os"?s("سیستم‌عامل خارج از پروفایل مرجع","OS outside reference profile"):
              s("سازگاری دستگاه تأیید نشده","Device compatibility unverified")}</p>
            <div className="flex flex-wrap items-center gap-2">
              <Button size="sm" variant="secondary" aria-label={s("جزئیات","Details for")+" "+app.name}
                onClick={()=>setDetails(app)}>{s("جزئیات","Details")}</Button>
              {onSelect && <Button size="sm" variant={selected===app.id?"default":"outline"} aria-pressed={selected===app.id}
                disabled={status!=="compatible"} onClick={()=>onSelect(app.id)}>
                {selected===app.id?s("انتخاب شده","Selected"):s("انتخاب برای استعلام","Select for quote")}</Button>}
              {panel && serviceId && verifiedTarget && <DeviceAction disabled={status!=="compatible"} serviceId={serviceId} request={{operation:"install-app",resourceId:app.id}}
                label={s("استعلام نصب","Check installation")+" "+app.name}/>}
              <a href={app.docs} target="_blank" rel="noopener noreferrer" className="text-primary underline">{s("راهنمای رسمی","Official guide")}</a>
            </div>
          </li>;
        })}
      </ul>
      </>}
      <Dialog open={!!details} onOpenChange={open=>{if(!open)setDetails(undefined);}}>
        {details && <DialogContent className="max-h-[90dvh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle><bdi>{details.name}</bdi></DialogTitle>
            <DialogDescription><bdi>{details.publisher}</bdi> · {names[details.category]}</DialogDescription>
          </DialogHeader>
          <dl className="grid gap-3 text-sm">
            <div><dt className="font-medium">{s("نسخهٔ قابل نصب","Installable version")}</dt>
              <dd>{s("نسخهٔ نصب‌شدنی را ارائه‌دهنده در استعلام معتبر مشخص می‌کند.","An eligible provider quote confirms the installable version.")}</dd></div>
            <div><dt className="font-medium">{s("حداقل منابع مرجع","Reference minimum requirements")}</dt><dd>{requirements(details)}</dd></div>
            <div><dt className="font-medium">{s("سیستم‌عامل‌های مرجع","Reference operating systems")}</dt><dd>{["Ubuntu 24.04 LTS","Debian 12"].map(label=><bdi key={label} dir="ltr" className="inline-block rounded-md border bg-background px-2 py-1 m-0.5 font-medium">{label}</bdi>)}</dd></div>
            <div><dt className="font-medium">{s("مسیر نصب","Installation route")}</dt><dd>{route(details)}</dd></div>
          </dl>
          <a href={details.docs} target="_blank" rel="noopener noreferrer" className="text-sm text-primary underline">{s("راهنمای رسمی","Official guide")}</a>
        </DialogContent>}
      </Dialog>
    </CardContent>
  </Card>;
}
