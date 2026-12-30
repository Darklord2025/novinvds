import { type ReactNode } from "react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { useIsMobile } from "@/hooks/use-mobile";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { usePanelData } from "@/contexts/PanelDataContext";
import type { UnifiedService } from "@/data/userServices";
import { Button } from "@/components/ui/button";
import { usePanelCopy } from "./PanelPrimitives";
import HostingAccess from "./HostingAccess";
import DeviceChangeForm from "./DeviceChangeForm";
import { DeviceAction, DeviceConsole, deviceOperationName, useDeviceDetails } from "./DeviceManagement";
import { RecoveryReview, type Recovery } from "./InfrastructureReview";
import { recoveryCounts } from "../../../supabase/functions/_shared/infrastructure-review";
import { machineOperations } from "../../../supabase/functions/_shared/device-operations";

const changes = ["clone","rebuild","rescue-enter","rescue-exit","delete-vm"] as const;
type Extra = typeof changes[number] | "snapshot" | "backup" | "console";

function ActionGroup({title,children}:{title:string;children:ReactNode}){
  const {fa}=usePanelCopy();
  const mobile=useIsMobile();
  const [open,setOpen]=useState(false);
  const Arrow=fa?ChevronLeft:ChevronRight;
  const trigger=<Button type="button" variant="ghost" size="sm" aria-expanded={open}
    className="w-full justify-between" onKeyDown={event=>{
      if(event.key===(fa?"ArrowLeft":"ArrowRight")){event.preventDefault();setOpen(true)}
    }}>{title}<Arrow size={15}/></Button>;
  if(mobile)return <details><summary className="cursor-pointer p-2">{title}</summary><div className="grid gap-2">{children}</div></details>;
  return <Popover open={open} onOpenChange={setOpen}>
    <PopoverTrigger asChild>{trigger}</PopoverTrigger>
    <PopoverContent data-operation-submenu dir={fa?"rtl":"ltr"} aria-label={title}
      align="start" side={fa?"left":"right"} collisionPadding={10} sideOffset={6}
      onKeyDown={e=>{if(e.key===(fa?"ArrowRight":"ArrowLeft"))setOpen(false)}}
      className="grid gap-2 p-2 max-w-[calc(100vw-1.5rem)] max-h-[var(--radix-popover-content-available-height)] overflow-y-auto">
      {children}
    </PopoverContent>
  </Popover>;
}

function RecoveryActions({id,selected,select,compact}:{id:string;compact?:boolean;selected?:Extra;select:(key:Extra)=>void}) {
  const { action }=usePanelData();
  const { s }=usePanelCopy();
  const api=useRef(action);
  api.current=action;
  const [inventory,setInventory]=useState<Recovery|null>();
  useEffect(()=>{
    let current=true;
    void api.current("recovery-review-v1",{serviceId:id}).then(data=>{
      if(current)setInventory(data?.operationsEnabled===true?data:null);
    }).catch(()=>{if(current)setInventory(null)});
    return ()=>{current=false};
  },[id]);
  const products=["snapshot","backup"] as const;
  if(inventory===undefined)return <p role="status">{s("بررسی دسترسی به بازیابی…","Checking recovery access…")}</p>;
  const choices=<>
    <div className="flex flex-wrap gap-2">
      {products.map(kind=>{
        const product=inventory?.[kind];
        const allowed=product && recoveryCounts(product).canCreate;
        if(compact&&!allowed)return null;
        return <Button key={kind} type="button" size="sm" variant="outline" aria-expanded={selected===kind}
          disabled={!allowed} onClick={()=>select(kind)}>
          {kind==="snapshot"?s("ساخت اسنپ‌شات","Create snapshot"):s("ساخت بکاپ","Create backup")}
        </Button>;
      })}
    </div>
    {!compact&&products.some(k=>!inventory?.[k])&&<p className="text-muted-foreground">{s("دسترسی یا تعرفهٔ روش غیرفعال تأیید نشده است.","Access or pricing is unverified for the unavailable recovery option.")}</p>}
    {!compact&&products.some(k=>inventory?.[k]&&!recoveryCounts(inventory[k]!).canCreate)&&<p>{s("ظرفیت ثبت نقطهٔ جدید تکمیل است.","The recovery point limit has been reached.")}</p>}
    {inventory && (selected==="snapshot"||selected==="backup") && inventory[selected] &&
      <RecoveryReview key={selected} serviceId={id} productKind={selected} createFrom={inventory}/>}
  </>;
  if(!compact)return choices;
  if(!products.some(k=>inventory?.[k]&&recoveryCounts(inventory[k]!).canCreate))return null;
  return <ActionGroup title={s("پشتیبان‌گیری","Backups")}>{choices}</ActionGroup>;
}

type ServerProps={compact?:boolean;service:UnifiedService;details:ReturnType<typeof useDeviceDetails>};

export function ServerActions({service,details,compact}:ServerProps){
  const {s,fa}=usePanelCopy();
  const {preview,device,state,operationsEnabled}=details;
  const [selected,setSelected]=useState<Extra>();
  const select=(key:Extra)=>setSelected(previous=>previous===key?undefined:key);
  const dedicated=service.kind==="dedicated";
  const active=service.status==="active"||service.status==="expiring";
  const live=active && !preview && operationsEnabled && device;
  const power=machineOperations.filter(op=>live && live.operations.includes(op) &&
    (op==="start"?live.state==="stopped":live.state==="running" || (op==="stop"&&live.state==="rescue")));
  const configurable=changes.filter(key=>{
    if(!live || dedicated && ["clone","delete-vm"].includes(key))return false;
    const entry=live.changes?.find(c=>c.change===key);
    return entry?.options.length && (!entry.requiresStopped||live.state==="stopped") &&
      (key==="rescue-exit"?live.state==="rescue":["running","stopped"].includes(live.state));
  });
  const consoleEnabled=live && live.consoleAvailable && !!live.consoleModes?.length;
  if(state==="loading"&&active)return <p role="status">{s("بررسی مجوزها و وضعیت دستگاه…","Checking permissions and device state…")}</p>;
  if(compact)return <section className="grid gap-1 text-sm" data-service-actions={service.kind}>
    {power.length>0&&<ActionGroup title={s("کنترل سرور","Server controls")}>
      {power.map(operation=><DeviceAction key={operation} serviceId={service.id} request={{operation}}/>)}
    </ActionGroup>}
    {consoleEnabled&&device&&<ActionGroup title={s("دسترسی","Access")}>
      <Button type="button" size="sm" variant="outline" aria-expanded={selected==="console"} onClick={()=>select("console")}>{s("کنسول","Console")}</Button>
      {selected==="console"&&<DeviceConsole serviceId={service.id} modes={device.consoleModes}/>}
    </ActionGroup>}
    {active&&!preview&&<RecoveryActions compact key={service.id} id={service.id} selected={selected} select={select}/>}
    {live&&configurable.length>0&&<ActionGroup title={s("تنظیمات سرور","Server configuration")}>
      {configurable.map(key=><Button key={key} size="sm" variant="outline" aria-expanded={selected===key} onClick={()=>select(key)}>{deviceOperationName(key,fa)}</Button>)}
      {configurable.map(k=>selected===k?<DeviceChangeForm key={k} kinds={[k]} device={live} serviceId={service.id}/>:null)}
    </ActionGroup>}
    {!live&&<p role="status" className="text-muted-foreground">{s("دسترسی به فرمان‌های سرور تأیید نشده است.","Server commands are unavailable.")}</p>}
  </section>;
  return <section className="text-sm space-y-3" data-service-actions={service.kind}>
    <div className="flex flex-wrap gap-2">
      {power.map(operation=><DeviceAction key={operation} serviceId={service.id} request={{operation}}/>)}
      {!live&&machineOperations.map(op=><Button key={op} disabled variant="outline" size="sm">{deviceOperationName(op,fa)}</Button>)}
      <Button type="button" size="sm" variant="outline" disabled={!consoleEnabled} aria-expanded={selected==="console"} onClick={()=>select("console")}>
        {s("کنسول","Console")}
      </Button>
      {(live?configurable:changes.filter(k=>k!=="rescue-exit"&&(!dedicated||!["clone","delete-vm"].includes(k)))).map(key=>
        <Button type="button" size="sm" key={key} variant="outline" disabled={!live}
          className={key==="delete-vm"?"text-destructive":""} aria-expanded={selected===key}
          onClick={()=>select(key)}>{deviceOperationName(key,fa)}</Button>)}
    </div>
    {!live && <p role="status" className="text-muted-foreground">{!active
      ?s("وضعیت اشتراک اجازهٔ اجرای عملیات نمی‌دهد.","Your subscription status prevents device actions.")
      :s("اتصال و مجوز اجرای این فرمان‌ها برای دستگاه تأیید نشده است.","Verified device access and permissions are unavailable.")}</p>}
    {live && !power.length && <p>{s("در وضعیت فعلی فرمان برق مجاز نیست.","No power action is available in the current state.")}</p>}
    {live && !consoleEnabled && <p>{s("دسترسی کنسول تأیید نشده است.","Console access is unverified.")}</p>}
    {selected==="console"&&consoleEnabled&&device&&<DeviceConsole serviceId={service.id} modes={device.consoleModes}/>}
    {live&&configurable.map(k=>selected===k?<DeviceChangeForm key={k} kinds={[k]} device={live} serviceId={service.id}/>:null)}
    {active&&!preview?<RecoveryActions key={service.id} id={service.id} selected={selected} select={select}/>:!dedicated&&
      <div className="flex flex-wrap gap-2">{[s("ساخت اسنپ‌شات","Create snapshot"),s("ساخت بکاپ","Create backup")].map(label=>
        <Button key={label} variant="outline" size="sm" disabled>{label}</Button>)}</div>}
  </section>;
}

function DemoActions(){
  const {s}=usePanelCopy();
  const [message,setMessage]=useState("");
  const groups=[
    [s("کنترل سرور","Server controls"),s("خاموش‌کردن ایمن","Graceful shutdown"),s("راه‌اندازی مجدد","Restart")],
    [s("دسترسی","Access"),s("کنسول","Console")],
    [s("پشتیبان‌گیری","Backups"),s("بکاپ","Backup"),s("اسنپ‌شات","Snapshot")]
  ];
  return <div className="grid gap-1 text-sm" data-demo-actions>
    <p className="text-muted-foreground">{s("نمایش آزمایشی · هیچ فرمانی اجرا نمی‌شود","DEMO · No commands will run")}</p>
    {groups.map(([title,...items])=><ActionGroup key={title} title={title}>
      {items.map(label=><Button type="button" variant="outline" size="sm" key={label}
        onClick={()=>setMessage(label)}>{label}</Button>)}
    </ActionGroup>)}
    {message&&<p role="status">{message} · {s("فقط نمایش","Preview only")}</p>}
  </div>;
}
function Machine({service}:{service:UnifiedService}){
  const details=useDeviceDetails(service.id);
  return <ServerActions compact service={service} details={details}/>;
}
export default function ServiceActions({service}:{service:UnifiedService}){
  const {preview}=usePanelData();
  if(import.meta.env.DEV && preview && location.pathname==="/__review/index.html" && new URLSearchParams(location.search).get("lab")!=="restricted" && service.kind!=="hosting")return <DemoActions/>;
  return service.kind==="hosting"?<HostingAccess id={service.id} section="actions"/>:<Machine service={service}/>;
}
