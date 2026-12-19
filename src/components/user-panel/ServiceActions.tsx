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

function RecoveryActions({id,selected,select}:{id:string;selected?:Extra;select:(key:Extra)=>void}) {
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
  return <>
    <div className="flex flex-wrap gap-2">
      {products.map(kind=>{
        const product=inventory?.[kind];
        const allowed=product && recoveryCounts(product).canCreate;
        return <Button key={kind} type="button" size="sm" variant="outline" aria-expanded={selected===kind}
          disabled={!allowed} onClick={()=>select(kind)}>
          {kind==="snapshot"?s("ساخت اسنپ‌شات","Create snapshot"):s("ساخت بکاپ","Create backup")}
        </Button>;
      })}
    </div>
    {products.some(k=>!inventory?.[k])&&<p className="text-muted-foreground">{s("دسترسی یا تعرفهٔ روش غیرفعال تأیید نشده است.","Access or pricing is unverified for the unavailable recovery option.")}</p>}
    {products.some(k=>inventory?.[k]&&!recoveryCounts(inventory[k]!).canCreate)&&<p>{s("ظرفیت ثبت نقطهٔ جدید تکمیل است.","The recovery point limit has been reached.")}</p>}
    {inventory && (selected==="snapshot"||selected==="backup") && inventory[selected] &&
      <RecoveryReview key={selected} serviceId={id} productKind={selected} createFrom={inventory}/>}
  </>;
}

type ServerProps={service:UnifiedService;details:ReturnType<typeof useDeviceDetails>};

export function ServerActions({service,details}:ServerProps){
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

function Machine({service}:{service:UnifiedService}){
  const details=useDeviceDetails(service.id);
  return <ServerActions service={service} details={details}/>;
}
export default function ServiceActions({service}:{service:UnifiedService}){
  return service.kind==="hosting"?<HostingAccess id={service.id} section="actions"/>:<Machine service={service}/>;
}
