import { panelStamp } from "@/lib/panel-date";
import Naming from "./CloneNaming";
import {cloneNaming} from "../../../supabase/functions/_shared/device-changes";
import {destructiveChange} from "../../../supabase/functions/_shared/device-changes";
import { useEffect, useRef, useState } from "react";
import { RefreshCw } from "lucide-react";
import { usePanelData } from "@/contexts/PanelDataContext";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { normalizeDigits } from "@/lib/localized-number";
import type { ComputeKey, DeviceDetails, DeviceOperation, DeviceProgress, DeviceQuote, DeviceRequest } from "../../../supabase/functions/_shared/device-operations";
import { usePanelCopy } from "./PanelPrimitives";
import { FundingContinuation } from "./InfrastructureReview";
import { CopyServiceValue } from "./ServiceDeliveryInfo";

const operationNames:Record<DeviceOperation,[string,string]> = {
  "configure-vm":["تغییر پیکربندی","Change configuration"],
  start:["روشن‌کردن","Start"], shutdown:["خاموش‌کردن ایمن","Graceful shutdown"],
  stop:["خاموش‌کردن اجباری","Force stop"], restart:["راه‌اندازی مجدد","Restart"],
  "attach-drive":["اتصال دیسک","Attach drive"], "detach-drive":["جداکردن دیسک","Detach drive"],
  "clone-drive":["کپی دیسک","Clone drive"], "resize-drive":["افزایش ظرفیت دیسک","Grow drive"],
  "delete-drive":["حذف دیسک","Delete drive"], "power-schedule":["زمان‌بندی برق","Power schedule"],
  "install-app":["نصب برنامه","Install app"],
  "start-app":["اجرای برنامه","Start app"], "stop-app":["توقف برنامه","Stop app"],
};

const changeNames:Record<string,[string,string]> = {
  "resource-profile":["پروفایل منابع","Resource profile"],"network-interface":["رابط شبکه","Network interface"],
  clone:["کپی ماشین","Clone server"],rebuild:["بازسازی ماشین","Rebuild server"],"delete-vm":["حذف ماشین","Delete server"],
  "rescue-enter":["ورود به حالت نجات","Enter rescue mode"],"rescue-exit":["خروج از حالت نجات","Exit rescue mode"],
  "ssh-key":["کلید SSH","SSH key"],"boot-order":["ترتیب راه‌اندازی","Boot order"],metadata:["فراداده","Metadata"],
  "cpu-profile":["پروفایل پردازنده","CPU profile"],"cloud-init":["راه‌اندازی اولیه","Cloud-init"],
  "app-upgrade":["ارتقای برنامه","Upgrade app"],"app-remove":["حذف برنامه","Remove app"],
};
export function deviceOperationName(operation:string|undefined,fa:boolean) {
  return (operationNames[operation as DeviceOperation]??changeNames[operation??""]??operationNames["configure-vm"])[fa?0:1];
}

export function useDeviceDetails(serviceId:string) {
  const { action,preview }=usePanelData();
  const actionRef=useRef(action);
  actionRef.current=action;
  const [revision,setRevision]=useState(0);
  const [report,setReport]=useState<{serviceId:string;device:DeviceDetails;operationsEnabled:boolean}>();
  const [state,setState]=useState<"loading"|"unavailable"|"ready">(preview?"unavailable":"loading");
  useEffect(()=>{
    if (!serviceId || (preview && new URLSearchParams(location.search).get("lab")!=="device")) return;
    let active=true;
    setState("loading");
    setReport(undefined);
    void actionRef.current("device-details-v1",{serviceId}).then(result=>{
      if (!result.device) throw Error("Device unavailable");
      if (active) {
        setReport({serviceId,device:result.device,operationsEnabled:result.operationsEnabled===true});
        setState("ready");
      }
    }).catch(()=>{if(active)setState("unavailable");});
    return ()=>{active=false;};
  },[preview,revision,serviceId]);
  return {operationsEnabled:report?.serviceId===serviceId && report.operationsEnabled,device:report?.serviceId===serviceId?report.device:undefined,state,preview,refresh:()=>setRevision(value=>value+1)};
}

export function DeviceRuntime({details}:{details:ReturnType<typeof useDeviceDetails>}) {
  const {s,n,fa}=usePanelCopy();
  const {device,state,preview,refresh}=details;
  const states:Record<DeviceDetails["state"],string>={
    running:s("روشن","Running"), stopped:s("خاموش","Stopped"), starting:s("در حال روشن‌شدن","Starting"),
    stopping:s("در حال خاموش‌شدن","Stopping"), restarting:s("در حال راه‌اندازی مجدد","Restarting"),
    rescue:s("حالت نجات","Rescue mode"), unknown:s("نامشخص","Unknown"),
  };
  return <section aria-label={s("وضعیت واقعی دستگاه","Device runtime")} className="space-y-1 rounded-xl border bg-card p-3 [overflow-wrap:anywhere]">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <h2 className="text-sm font-semibold">{s("وضعیت واقعی دستگاه","Device runtime")}</h2>
      {!preview && <Button variant="outline" size="sm" onClick={refresh} disabled={state==="loading"}>
        <RefreshCw size={14}/>{s("به‌روزرسانی دستگاه","Refresh device")}
      </Button>}
    </div>
    {!device && <p role="status" className="text-sm text-muted-foreground">{state==="loading"
      ? s("در حال دریافت وضعیت دستگاه…","Checking device state…")
      : s("وضعیت تأییدشدهٔ دستگاه در دسترس نیست.","Verified device state unavailable.")}</p>}
    {device && <div className="grid gap-3 text-sm sm:grid-cols-3">
      <div><p className="text-muted-foreground">{s("وضعیت","State")}</p><p>{states[device.state]}</p></div>
      <div><p className="text-muted-foreground">{s("مدت فعالیت","Uptime")}</p>
        <p>{device.uptimeSeconds==null?s("در دسترس نیست","Unavailable"):
          s(n(Math.floor(device.uptimeSeconds/60))+" دقیقه",n(Math.floor(device.uptimeSeconds/60))+" minutes")}</p></div>
      <div><p className="text-muted-foreground">{s("زمان دریافت","Observed at")}</p>
        <time dateTime={device.observedAt}>{panelStamp(new Date(device.observedAt),fa?"fa-IR":"en-US")}</time></div>
      <div><p className="text-muted-foreground">{s("شناسه دیتاسنتر","Datacenter ID")}</p><bdi>{device.datacenterId}</bdi></div>
      {device.region && <div><p className="text-muted-foreground">{s("منطقه","Region")}</p><bdi>{device.region}</bdi></div>}
      {device.displayName && <div className="min-w-0"><p className="text-muted-foreground">{s("نام نمایشی ماشین","Server display name")}</p>
        <bdi className="break-all">{device.displayName}</bdi></div>}
      {device.hostname && <div className="min-w-0"><p className="text-muted-foreground">{s("نام میزبان","Hostname")}</p>
        <bdi className="break-all">{device.hostname}</bdi></div>}
      {device.os && <div><p className="text-muted-foreground">{s("سیستم‌عامل","Operating system")}</p><bdi>{device.os}</bdi></div>}
    </div>}
  </section>;
}

const computeLabels:Record<ComputeKey,[string,string]> = {
  availabilityZone:["ناحیهٔ دسترس‌پذیری","Availability zone"],optimizeFor:["بهینه‌سازی برای","Optimize for"],
  hypervisor:["مجازی‌ساز","Hypervisor"], allocationPool:["مخزن تخصیص","Allocation pool"],
  cpuType:["نوع پردازنده","CPU type"], cpuModel:["مدل پردازنده","CPU model"], cores:["هستهٔ پردازنده","CPU cores"],
  ramMiB:["حافظه (MiB)","RAM (MiB)"], mhzPerCore:["فرکانس هر هسته (GHz)","GHz per core"],
  totalCpuMHz:["مجموع CPU (MHz)","Total CPU (MHz)"], processorDistribution:["توزیع پردازنده","Processor distribution"],
  numa:["NUMA","NUMA"], epcMiB:["EPC / SGX (MiB)","EPC / SGX (MiB)"],
  hvRelaxed:["hv_relaxed","hv_relaxed"], hvTsc:["hv_tsc","hv_tsc"],
};

const computeHelp:Partial<Record<ComputeKey,[string,string]>>={
  processorDistribution:["نحوهٔ تقسیم پردازنده‌های مجازی بین سوکت و هسته.","How virtual CPUs are divided into sockets and cores."],
  cpuModel:["ویژگی‌های پردازنده که در اختیار سیستم‌عامل مهمان قرار می‌گیرند.","CPU features exposed to the guest operating system."],
  numa:["چیدمان مجازی پردازنده و حافظه در گره‌ها.","Virtual CPU and memory placement across nodes."],
  hvRelaxed:["کاهش حساسیت مهمان سازگار به وقفه‌های طولانی اجرا.","Relaxes watchdog timing for compatible guests."],
  hvTsc:["گزینهٔ شمارندهٔ زمان پردازنده برای مهمان سازگار.","Processor timestamp counter option for compatible guests."],
  epcMiB:["حافظهٔ محافظت‌شده برای برنامه‌های سازگار با SGX.","Protected memory for SGX-enabled workloads."],
};
export function DeviceCompute({device,basic=false}:{device?:DeviceDetails;basic?:boolean}) {
  const {s,n,fa}=usePanelCopy();
  const entries=(Object.entries(device?.compute ?? {}) as [ComputeKey,string|number|boolean][])
    .filter(([key])=>!basic||!["cpuModel","processorDistribution","numa","hvRelaxed","hvTsc"].includes(key));
  if (!entries.length) return <p className="text-sm text-muted-foreground">
    {s("مشخصات محاسباتی تأییدشده در دسترس نیست.","Verified compute configuration unavailable.")}
  </p>;
  return <dl className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
    {entries.map(([key,value])=><div key={key} className="min-w-0 rounded-lg border p-3 text-sm">
      <dt className="text-muted-foreground">{computeLabels[key][fa?0:1]}</dt>
      <dd><bdi className="break-words">{typeof value==="boolean" ? value?s("فعال","Enabled"):s("غیرفعال","Disabled")
        : typeof value==="number" ? n(key==="mhzPerCore"?value/1000:value) : value}</bdi></dd>
      {computeHelp[key] && <dd className="mt-1 text-xs text-muted-foreground">{computeHelp[key][fa?0:1]}</dd>}
    </div>)}
  </dl>;
}

export function DeviceNetworks({device}:{device?:DeviceDetails}) {
  const {s}=usePanelCopy();
  return <section className="space-y-2 rounded-xl border bg-card p-4">
    <h2 className="font-semibold">{s("رابط‌های شبکه","Network interfaces")}</h2>
    {!device?.network ? <p className="text-sm text-muted-foreground">{s("فهرست تأییدشدهٔ رابط‌ها در دسترس نیست.","Verified interface inventory unavailable.")}</p>
      : !device.network.length ? <p className="text-sm">{s("ارائه‌دهنده رابطی گزارش نکرده است.","The provider reports no interfaces.")}</p>
      : <ul className="space-y-2">{device.network.map(nic=><li key={nic.id} className="rounded-lg border p-3 text-sm">
        <p className="flex flex-wrap gap-2"><bdi dir="ltr" className="break-all">{nic.id}</bdi><bdi>{nic.model}</bdi><bdi dir="ltr">{nic.mac}</bdi>
          {nic.visibility && <span>{nic.visibility==="public"?s("عمومی","Public"):s("خصوصی","Private")}</span>}
          <span>{nic.connected?s("متصل","Connected"):s("قطع","Disconnected")}</span></p>
        <ul className="space-y-1">{nic.addresses.map(address=><li key={address.value} className="flex flex-wrap gap-2">
          <bdi>{address.family===4?"IPv4":"IPv6"}</bdi><bdi dir="ltr" className="break-all">{address.value}</bdi>
          <span>{address.assignment==="static"?s("ثابت","Static"):s("پویا","Dynamic")}</span>
          <CopyServiceValue value={address.value} label={s("کپی آدرس ","Copy address ")+address.value}/></li>)}</ul>
      </li>)}</ul>}
  </section>;
}

export function DeviceMonitoring({device}:{device?:DeviceDetails}) {
  const {s,n,fa}=usePanelCopy();
  const [hours,setHours]=useState(24);
  const [thresholds,setThresholds]=useState(()=>{
    try{
      const [warn,critical]=JSON.parse(localStorage.getItem("nv.metrics.thresholds")||"[]");
      if(Number.isInteger(warn)&&Number.isInteger(critical)&&warn>0&&warn<critical&&critical<=100)return [warn,critical];
    }catch{ /* use defaults */ }
    return [75,90];
  });
  const [warning,critical]=thresholds;
  const [now,setNow]=useState(Date.now);
  useEffect(()=>{
    const timer=setInterval(()=>setNow(Date.now()),60000);
    return ()=>clearInterval(timer);
  },[]);
  const all=(device?.telemetry??[]).filter(row=>Date.parse(row.at)<=now+60000)
    .sort((a,b)=>Date.parse(b.at)-Date.parse(a.at));
  const samples=all.filter(row=>Date.parse(row.at)>=now-hours*3600000);
  const latest=all[0];
  const format=(at:string)=>panelStamp(new Date(at),fa?"fa-IR":"en-US");
  const percentage=(v:number)=>n(Math.round(v*10)/10)+(fa?"٪":"%");
  const update=(values:number[])=>{
    setThresholds(values);
    try{localStorage.setItem("nv.metrics.thresholds",JSON.stringify(values))}catch{/* session only */}
  };
  if(!latest)return <p className="text-sm text-muted-foreground">
    {s("اندازه‌گیری تأییدشده برای این دستگاه در دسترس نیست.","Verified measurements are unavailable for this device.")}
  </p>;
  return <section className="space-y-3 text-sm" data-telemetry>
    <div className="flex items-center flex-wrap gap-2">
      <select value={hours} onChange={e=>setHours(Number(e.target.value))} aria-label={s("بازه پایش","Monitoring window")} className="rounded-lg border p-2 bg-card">
        <option value="1">{s("یک ساعت","1 hour")}</option>
        <option value="24">{s("۲۴ ساعت","24 hours")}</option>
      </select>
      <span>{s("آخرین نمونه","Last sample")} · {format(latest.at)}</span>
      <span className="text-muted-foreground">{n(Math.max(0,Math.floor((now-Date.parse(latest.at))/60000)))} {s("دقیقه قبل","minutes ago")}</span>
    </div>
    <details>
      <summary className="cursor-pointer">{s("آستانه نمایش مصرف در این مرورگر","Usage thresholds on this browser")}</summary>
      <label className="flex gap-2 items-center">{s("هشدار","Warning")} {percentage(warning)}
        <input type="range" min={1} max={critical-1} value={warning} onChange={e=>update([Number(e.target.value),critical])}/></label>
      <label className="flex gap-2 items-center">{s("بحرانی","Critical")} {percentage(critical)}
        <input type="range" min={warning+1} max={100} value={critical} onChange={e=>update([warning,Number(e.target.value)])}/></label>
    </details>
    {!samples.length?<p className="text-muted-foreground">{s("داده‌ها قدیمی‌تر از بازه انتخابی هستند.","All samples predate this window.")}</p>:<>
      <div className="grid gap-3 lg:grid-cols-2">{(["cpuPercent","memoryPercent"] as const).map(metric=>{
        const values=samples.map(row=>row[metric]),last=values[0];
        const high=last>=critical,mid=last>=warning;
        const series=samples.slice().reverse().map(row=>[(Date.parse(row.at)-now+hours*3600000)/(hours*36000),100-row[metric]]);
        return <div key={metric} className="rounded-lg p-3 border space-y-2">
          <div className="flex flex-wrap gap-2 justify-between">
            <strong>{metric==="cpuPercent"?"CPU":"RAM"} · {percentage(last)}</strong>
            <span className={high?"text-red-700 dark:text-red-300":mid?"text-amber-700 dark:text-amber-300":"text-emerald-700 dark:text-emerald-300"}>
              {high?s("بحرانی","Critical"):mid?s("هشدار","Warning"):s("عادی","Normal")}
            </span>
          </div>
          <div className="rounded-full bg-muted h-1.5"><div className={"rounded-full h-full "+(high?"bg-red-500":mid?"bg-amber-500":"bg-emerald-500")} style={{width:last+"%"}}/></div>
          {series.length>1&&<svg viewBox="0 0 100 100" preserveAspectRatio="none" className="w-full h-14 text-primary" aria-hidden="true">
            <polyline points={series.map(point=>point.join(",")).join(" ")} fill="none" stroke="currentColor" strokeWidth="2" vectorEffect="non-scaling-stroke"/>
          </svg>}
          <p>{s("میانگین نمونه‌ها","Sample average")} {percentage(values.reduce((a,b)=>a+b,0)/values.length)} · {s("بیشینه","Peak")} {percentage(Math.max(...values))}</p>
        </div>;
      })}</div>
    <div className="overflow-x-auto max-h-80">
    <table className="w-full text-start text-sm">
      <caption className="text-start font-medium">{s("آخرین اندازه‌گیری‌های ارائه‌دهنده","Latest provider measurements")}</caption>
      <thead><tr className="border-b text-muted-foreground">
        <th scope="col" className="p-2 text-start">{s("زمان","Time")}</th>
        <th scope="col" className="p-2 text-start">CPU</th>
        <th scope="col" className="p-2 text-start">{s("حافظه","Memory")}</th>
        <th scope="col" className="p-2 text-start">{s("دریافت شبکه (بایت)","Received (bytes)")}</th>
        <th scope="col" className="p-2 text-start">{s("ارسال شبکه (بایت)","Sent (bytes)")}</th>
      </tr></thead>
      <tbody>{samples.map((sample,index)=><tr key={index} className="border-b">
        <td className="p-2"><time dateTime={sample.at}>{panelStamp(new Date(sample.at),fa?"fa-IR":"en-US")}</time></td>
        <td className="p-2"><bdi>{n(sample.cpuPercent)}{fa?"٪":"%"}</bdi></td>
        <td className="p-2"><bdi>{n(sample.memoryPercent)}{fa?"٪":"%"}</bdi></td>
        <td className="p-2"><bdi>{sample.receivedBytes==null?"—":n(sample.receivedBytes)}</bdi></td>
        <td className="p-2"><bdi>{sample.sentBytes==null?"—":n(sample.sentBytes)}</bdi></td>
      </tr>)}</tbody>
    </table>
  </div></>}
  </section>;
}

export function DeviceConsole({serviceId,modes}:{serviceId:string;modes?:DeviceDetails["consoleModes"]}) {
  const {s,fa}=usePanelCopy();
  const {action,preview}=usePanelData();
  const [session,setSession]=useState<{url:string;expiresAt:string;mode:string}>();
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState(false);
  useEffect(()=>{
    if (!session) return;
    const timer=setTimeout(()=>setSession(undefined),Math.max(0,Date.parse(session.expiresAt)-Date.now()));
    return ()=>clearTimeout(timer);
  },[session]);
  if (!modes?.length || preview) return <p className="text-sm text-muted-foreground">
    {s("نشست تأییدشدهٔ کنسول برای این دستگاه در دسترس نیست.","A verified console session is unavailable for this device.")}
  </p>;
  return <div className="space-y-2">
    <div className="flex flex-wrap gap-2">{modes.map(mode=><Button key={mode} size="sm" variant="outline" disabled={busy || !!session} onClick={()=>{
      setBusy(true);setError(false);
      void action("device-console-v1",{serviceId,mode}).then(result=>setSession({...result,mode})).catch(()=>setError(true)).finally(()=>setBusy(false));
    }}>{busy?s("در حال دریافت نشست…","Requesting session…"):s("دریافت نشست یک‌بارمصرف","Request a single-use session")} · {mode==="vnc"?"VNC":s("مرورگر","Browser")}</Button>)}</div>
    {session && <div className="flex flex-wrap items-center gap-2">
      <p className="text-sm">{s("اعتبار پیوند تا","Link valid until")} · {new Date(session.expiresAt).toLocaleTimeString(fa?"fa-IR":"en-US")}</p>
      <Button size="sm" onClick={()=>{
      if (Date.parse(session.expiresAt)>Date.now()) window.open(session.url,"_blank","noopener,noreferrer");
      setSession(undefined);
    }}>{s("بازکردن کنسول در زبانه جدید","Open console in new tab")}{session.mode==="vnc"?" · VNC":""}</Button>
      <Button size="sm" variant="outline" onClick={()=>setSession(undefined)}>{s("کنار گذاشتن پیوند","Discard link")}</Button>
    </div>}
    {error&&<p role="alert" className="text-sm text-destructive">{s("ارائه‌دهنده نشست معتبر صادر نکرد.","The provider did not issue a valid session.")}</p>}
  </div>;
}

export function DeviceAction({serviceId,request,label,deviceIdentity,disabled=false,networkInterruption=false}:{
  serviceId:string;request:DeviceRequest;label?:string;deviceIdentity?:string;disabled?:boolean;networkInterruption?:boolean;
}) {
  const {action,preview}=usePanelData();
  const {s,fa,rawMoney}=usePanelCopy();
  const [quote,setQuote]=useState<DeviceQuote & {request:DeviceRequest}>();
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState("");
  const [receipt,setReceipt]=useState("");
  const [funding,setFunding]=useState<{status:"insufficient_funds"|"awaiting_funds";shortfallToman:number}>();
  const [confirmation,setConfirmation]=useState("");
  const deletingDrive=request.operation==="delete-drive";
  const confirmationId=deletingDrive?request.resourceId:deviceIdentity;
  const destructive=networkInterruption || deletingDrive || (request.operation==="configure-vm" && destructiveChange(request.change));
  const title=label ?? deviceOperationName(request.operation,fa);
  async function loadQuote() {
    setBusy(true);setError("");setReceipt("");setFunding(undefined);
    setConfirmation("");
    try { setQuote({...await action("device-quote-v1",{serviceId,request}),request}); }
    catch { setError(s("استعلام معتبر برای این دستگاه دریافت نشد.","A verified quote for this device could not be retrieved.")); }
    finally { setBusy(false); }
  }
  async function confirm(continueAfterFunding=false) {
    if (!quote || busy) return;
    setBusy(true);setError("");
    try {
      const result=await action("device-confirm-v1",{serviceId,quoteId:quote.quoteId,continueAfterFunding,
        confirmDevice:destructive&&!deletingDrive?confirmation:undefined,confirmDrive:deletingDrive?confirmation:undefined});
      if (result.status==="insufficient_funds" || result.status==="awaiting_funds") setFunding(result);
      else if (["pending","processing","provider-pending","completed"].includes(result.status)) {
        setReceipt(result.id);setQuote(undefined);setFunding(undefined);
      } else {
        setQuote(undefined);
        setError(s("درخواست اجرا نشد. استعلام تازه بگیرید.","The request did not proceed. Fetch a new quote."));
      }
    } catch {setError(s("درخواست ثبت نشد. وضعیت درخواست‌ها یا اعتبار استعلام را بررسی کنید.","The request could not be confirmed. Check request history and quote validity."));}
    finally {setBusy(false);}
  }
  if (preview && (request.operation!=="configure-vm" || new URLSearchParams(location.search).get("lab")!=="device")) return null;
  return <div className="min-w-0 space-y-1">
    <Button size="sm" variant="outline" disabled={busy||disabled} onClick={()=>void loadQuote()}>
      {busy&&!quote?s("در حال استعلام…","Checking quote…"):title}
    </Button>
    {receipt && <div className="space-y-1">
      <p role="status" className="text-xs">{s("شماره پیگیری عملیات","Operation tracking ID")} · <bdi>{receipt}</bdi></p>
      <OperationProgress serviceId={serviceId} requestId={receipt}/>
    </div>}
    {error&&!quote && <p role="alert" className="text-xs text-destructive">{error}</p>}
    <Dialog open={!!quote} onOpenChange={open=>{if(!open&&!busy){setQuote(undefined);setFunding(undefined);}}}>
      {quote && <DialogContent dir={fa?"rtl":"ltr"} className="max-h-[90dvh] overflow-y-auto">
        <DialogHeader><DialogTitle>{title}</DialogTitle><DialogDescription>
          {s("پس از تأیید شما، درخواست در صف اجرا قرار می‌گیرد.","After you confirm, the request will enter the operations queue.")}
        </DialogDescription></DialogHeader>
        {request.operation==="stop" && <p className="text-sm text-destructive">
          {s("خاموش‌کردن اجباری ممکن است داده‌های ذخیره‌نشده را از بین ببرد.","Force stop can cause loss of unsaved data.")}
        </p>}
        <p className="text-sm">{s("هزینهٔ استعلام","Quoted cost")} · {rawMoney(quote.priceToman)}</p>
        {quote.cloneName&&<p>{s("نام مقصد","Destination name")} · <bdi>{quote.cloneName}</bdi></p>}
        {"resourceId" in quote.request && <p className="text-sm">{s("شناسهٔ منبع","Resource ID")} · <bdi>{quote.request.resourceId}</bdi></p>}
        {"sizeGiB" in quote.request && <p className="text-sm">{s("ظرفیت جدید","New capacity")} · <bdi>{quote.request.sizeGiB.toLocaleString(fa?"fa-IR":"en-US")} GiB</bdi></p>}
        <p className="text-sm">{s("اعتبار تا","Valid until")} · {panelStamp(new Date(quote.expiresAt),fa?"fa-IR":"en-US")}</p>
        {quote.impact && <section className="space-y-2 text-sm"><p>{quote.impact.effect[fa?"fa":"en"]}</p>
          <p>{s("منابع حفظ‌شده","Retained resources")} · {quote.impact.retained.join(" · ") || "—"}</p>
          <p>{s("منابع حذف‌شده","Removed resources")} · {quote.impact.removed.join(" · ") || "—"}</p></section>}
        {destructive && <label className="grid gap-1 text-destructive">{deletingDrive?
          s("حذف دیسک برگشت‌پذیر نیست. برای تأیید، شناسه دیسک را وارد کنید.","Drive deletion is permanent. Enter the drive ID to confirm."):
          networkInterruption?s("ممکن است ارتباط با ماشین قطع شود. برای تأیید، شناسه دستگاه را وارد کنید.","You could lose access to this server. Enter the device ID to confirm."):
          s("احتمال حذف داده وجود دارد. شناسه دستگاه را برای تأیید وارد کنید.","Data may be lost. Enter the device ID to confirm.")} <bdi>{confirmationId}</bdi>
          <Input value={confirmation} dir="ltr" onChange={e=>setConfirmation(e.target.value)}/></label>}
        {quote.blueprint&&<p className="text-sm">{s("نسخه و مجوز","Version and license")} · <bdi>{quote.blueprint.version} · {quote.blueprint.license}</bdi></p>}
        {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
        {preview?<p className="rounded-md bg-muted p-2">{s("استعلام نمونه است؛ اجرای عملیات در این پیش‌نمایش غیرفعال است.","Sample quote. Execution is disabled in this preview.")}</p>:funding && destructive ? <p>{s("موجودی کافی نیست. پس از شارژ دوباره استعلام بگیرید.","Insufficient funds. Request a fresh quote after funding.")}</p> : funding ? <FundingContinuation funding={funding} authorize={()=>void confirm(true)} busy={busy}/>
          : <Button disabled={busy || (destructive && (!confirmationId || confirmation!==confirmationId))} onClick={()=>void confirm()}>{s("تأیید و ثبت درخواست","Confirm and queue request")}</Button>}
      </DialogContent>}
    </Dialog>
  </div>;
}

function DeviceDrive({drive,serviceId,stopped}:{drive:NonNullable<DeviceDetails["drives"]>[number];serviceId:string;stopped:boolean}) {
  const {s,n,fa}=usePanelCopy();
  const [size,setSize]=useState("");
  const [naming,setNaming]=useState("");
  const sizeGiB=Number(normalizeDigits(size));
  return <li className="space-y-2 rounded-lg border p-3 text-sm">
    <h3 className="break-all font-medium"><bdi>{drive.name}</bdi> · <bdi dir="ltr">{drive.id}</bdi></h3>
    <p className="flex flex-wrap gap-2 text-muted-foreground">
      <bdi>{drive.type}</bdi><span>{n(drive.bytes/2**30)} GiB</span>
      <span>{drive.attached?s("متصل","Attached"):s("مستقل","Unattached")}</span>
      {drive.state&&<bdi>{drive.state}</bdi>}
      {drive.interface && <bdi>{drive.interface}</bdi>}
      {drive.bootOrder!==null && <span>{s("ترتیب بوت","Boot order")} · {n(drive.bootOrder)}</span>}
    </p>
    {drive.operations.includes("clone-drive")&&<Naming options={drive.cloneNamingOptions} selected={naming} onChange={setNaming}/>}
    {!stopped && drive.operations.some(op=>drive.requiresStopped.includes(op)) && <p className="text-xs text-muted-foreground">
      {s("ابتدا ماشین را خاموش کنید: ","Stop the server first: ")}
      {drive.operations.filter(op=>drive.requiresStopped.includes(op)).map(op=>deviceOperationName(op,fa)).join(" · ")}
    </p>}
    <div className="flex flex-wrap items-start gap-2">
      {drive.operations.map(operation=>operation==="resize-drive" ? <div key={operation} className="flex flex-wrap items-center gap-2">
        <Input aria-label={s("ظرفیت جدید دیسک","New drive capacity")+" "+drive.name}
          type="text" inputMode="numeric" value={size} onChange={event=>setSize(event.target.value)} className="w-28" placeholder="GiB" />
        <DeviceAction serviceId={serviceId} request={{operation,resourceId:drive.id,sizeGiB}}
          disabled={(!stopped && drive.requiresStopped.includes(operation)) || !Number.isSafeInteger(sizeGiB)||sizeGiB*2**30<=drive.bytes||sizeGiB>1048576}/>
      </div> : <DeviceAction key={operation+naming} serviceId={serviceId} request={{operation,resourceId:drive.id,...(operation==="clone-drive"&&naming?{cloneNaming:cloneNaming(naming)}:{})}}
        disabled={!stopped && drive.requiresStopped.includes(operation)}/>)}
    </div>
  </li>;
}

export function DeviceDrives({device,serviceId}:{device?:DeviceDetails;serviceId:string}) {
  const {s}=usePanelCopy();
  const [selected,setSelected]=useState("");
  if (!device?.drives) return <p className="text-sm text-muted-foreground">{s("فهرست تأییدشدهٔ دیسک‌ها در دسترس نیست.","Verified drive inventory unavailable.")}</p>;
  if (!device.drives.length) return <p className="text-sm">{s("ارائه‌دهنده دیسکی در این دیتاسنتر گزارش نکرده است.","The provider reports no drives in this datacenter.")}</p>;
  const independent=device.drives.filter(drive=>!drive.attached);
  return <div className="space-y-3">
    {independent.length>0&&<label className="grid gap-1 text-sm">{s("انتخاب دیسک مستقل در همین دیتاسنتر","Select an independent drive in this datacenter")}
      <select className="min-w-0 max-w-full rounded-md border bg-background p-2" value={selected} onChange={event=>setSelected(event.target.value)}>
        <option value="">{s("انتخاب دیسک موجود","Choose an existing drive")}</option>
        {independent.map(drive=><option key={drive.id} value={drive.id}>{drive.name} · {drive.id}</option>)}
      </select>
    </label>}
    <ul className="grid gap-2 sm:grid-cols-2">{device.drives.filter(drive=>drive.attached||drive.id===selected).map(drive=>
      <DeviceDrive key={drive.id} drive={drive} serviceId={serviceId} stopped={device.state==="stopped"}/>)}</ul>
  </div>;
}

export function DevicePowerSchedules({device,serviceId}:{device?:DeviceDetails;serviceId:string}) {
  const {s,fa}=usePanelCopy();
  const [selected,setSelected]=useState("");
  const plans=device?.powerSchedules;
  if (!plans) return <p className="text-sm text-muted-foreground">{s("زمان‌بندی روشن و خاموش شدن تأیید نشده است.","Verified power schedules are unavailable.")}</p>;
  const describe=(option:typeof plans.options[number])=>[
    option.action==="disable"?s("غیرفعال‌سازی","Disable"):deviceOperationName(option.action,fa),
    option.label[fa?"fa":"en"],
    ...(option.nextAt?[panelStamp(new Date(option.nextAt),fa?"fa-IR":"en-US")]:[])
  ].join(" · ");
  const option=plans.options.find(row=>row.id===selected);
  return <section className="grid gap-2 rounded-xl border p-3 text-sm">
    <h3 className="font-medium">{s("زمان‌بندی خودکار روشن و خاموش شدن","Automatic start and shutdown")}</h3>
    {plans.active.length?<ul>{plans.active.map(row=><li key={row.id}>{describe(row)}</li>)}</ul>:
      <p>{s("زمان‌بندی فعالی وجود ندارد.","There are no active schedules.")}</p>}
    {plans.options.length>0&&<label className="grid gap-1">{s("برنامهٔ ارائه‌دهنده","Provider schedule")}
      <select className="min-w-0 max-w-full rounded-md border bg-background p-2" value={selected} onChange={event=>setSelected(event.target.value)}>
        <option value="">{s("انتخاب کنید","Choose an option")}</option>
        {plans.options.map(row=><option key={row.id} value={row.id}>{describe(row)}</option>)}
      </select>
    </label>}
    {option&&<DeviceAction key={plans.revision+":"+option.id} serviceId={serviceId} label={s("بررسی برنامه و هزینه","Review schedule and cost")}
      disabled={!["stopped","running"].includes(device.state)} request={{operation:"power-schedule",resourceId:option.id,revision:plans.revision}}/>}
  </section>;
}

export function OperationProgress({serviceId,requestId}:{serviceId:string;requestId:string}) {
  const {action,preview,data}=usePanelData();
  const {s,n,fa}=usePanelCopy();
  const [progress,setProgress]=useState<DeviceProgress>();
  const [loading,setLoading]=useState(false);
  const [error,setError]=useState(false);
  if (preview) return null;
  const job=data.requests.find(entry=>entry.kind==="device-operation" && entry.id===requestId && entry.serviceId===serviceId);
  const canReadProgress=job && ["processing","provider-pending","completed","failed","review-required"].includes(job.status);
  const names:Record<string,string>={queued:s("در صف","Queued"),preparing:s("آماده‌سازی","Preparing"),
    quoted:s("استعلام","Quoted"),awaiting_funds:s("در انتظار شارژ","Awaiting funding"),pending:s("در صف اجرا","Queued"),
    processing:s("در حال اجرا","Processing"),"provider-pending":s("در انتظار نتیجهٔ ارائه‌دهنده","Waiting for provider"),
    "review-required":s("نیاز به بررسی","Needs review"),requote:s("استعلام تازه لازم است","New quote required"),cancelled:s("لغو شد","Cancelled"),
    installing:s("نصب","Installing"),applying:s("اجرا","Applying"),verifying:s("بررسی نتیجه","Verifying"),
    completed:s("انجام شد","Completed"),failed:s("ناموفق","Failed")};
  return <div className="w-full space-y-1">
    {!!job?.deviceHistory?.length && <details>
      <summary className="cursor-pointer text-sm">{s("تاریخچهٔ وضعیت درخواست","Request status history")}</summary>
      <ol className="space-y-1 pt-1 text-xs">{job.deviceHistory.map(({status,at},index)=><li key={index}>
        {names[status]??status} · <time dateTime={at}>{panelStamp(new Date(at),fa?"fa-IR":"en-US")}</time>
      </li>)}</ol>
    </details>}
    {canReadProgress && <Button size="sm" variant="outline" disabled={loading} onClick={()=>{
      setLoading(true);setError(false);setProgress(undefined);
      void action("device-progress-v1",{serviceId,requestId}).then(setProgress).catch(()=>setError(true)).finally(()=>setLoading(false));
    }}>{loading?s("در حال دریافت گزارش…","Fetching progress…"):s("دریافت گزارش ارائه‌دهنده","Get provider progress")}</Button>}
    {error && <p role="alert">{s("گزارش تأییدشده در دسترس نیست.","Verified progress unavailable.")}</p>}
    {progress && <>
      {progress.percent!==null && <p>{s("پیشرفت","Progress")} · <bdi>{n(progress.percent)}{fa?"٪":"%"}</bdi></p>}
      <ol className="space-y-1">{progress.events.map((event,index)=><li key={index}>
        {names[event.code]} · <time dateTime={event.at}>{panelStamp(new Date(event.at),fa?"fa-IR":"en-US")}</time>
      </li>)}</ol>
    </>}
  </div>;
}
