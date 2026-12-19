import { useEffect, useRef, useState } from "react";
import { usePanelData } from "@/contexts/PanelDataContext";
import { usePanelCopy } from "./PanelPrimitives";
import { CopyServiceValue } from "./ServiceDeliveryInfo";

export default function VerifiedServerIdentity({serviceId}: {serviceId:string}) {
  const {action,preview}=usePanelData();
  const {s}=usePanelCopy();
  const [serverId,setServerId]=useState<string|null|undefined>(preview?null:undefined);
  const actionRef=useRef(action);
  actionRef.current=action;
  useEffect(()=>{
    if (preview) return;
    let active=true;
    void actionRef.current("server-management-identity-v1",{serviceId}).then(result=>{
      if (active) setServerId(result.serverId ?? null);
    }).catch(()=>{
      if (active) setServerId(null);
    });
    return ()=>{active=false;};
  },[preview,serviceId]);

  return <div className="flex flex-wrap items-center gap-2 rounded-xl border bg-card p-3 text-sm">
    <span className="font-medium">{s("شناسهٔ دستگاه نزد ارائه‌دهنده","Provider server ID")}</span>
    {serverId ? <>
      <bdi dir="ltr" className="break-all">{serverId}</bdi>
      <CopyServiceValue key={serverId} value={serverId} label={s("کپی شناسهٔ دستگاه","Copy server ID")} />
    </> : <span role="status" className="text-muted-foreground">
      {serverId===undefined?s("در حال بررسی","Checking availability"):s("شناسهٔ تأییدشده در دسترس نیست","Verified server ID unavailable")}
    </span>}
  </div>;
}
