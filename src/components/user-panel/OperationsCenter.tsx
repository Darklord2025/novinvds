import {useState} from "react";
import {usePanelData} from "@/contexts/PanelDataContext";
import {usePanelCopy} from "./PanelPrimitives";
import {InfrastructureStatus} from "./InfrastructureReview";
import {OperationProgress,deviceOperationName} from "./DeviceManagement";
import {Button} from "@/components/ui/button";

const types=["device-operation","ip-operation","recovery-operation"] as const;
export default function OperationsCenter(){
  const {data,refresh,error}=usePanelData();
  const {s,fa}=usePanelCopy();
  const [filter,setFilter]=useState("");
  const ipNames:Record<string,string>={buy:s("خرید IP","Buy IP"),add:s("اتصال IP","Attach IP"),replace:s("جایگزینی IP","Replace IP"),reassign:s("انتقال IP","Reassign IP")};
  const groups=[...new Set(data.requests.filter(r=>types.some(t=>t===r.kind)&&r.serviceId).map(r=>r.serviceId!))];
  const name=(id:string)=>data.services.find(v=>v.id===id)?.name||id;
  return <div className="space-y-3 pt-3">
    <div className="flex flex-wrap gap-2">
      <select className="rounded-lg border p-2 bg-card max-w-full" aria-label={s("انتخاب سرویس","Select service")} value={filter} onChange={e=>setFilter(e.target.value)}>
        <option value="">{s("همه سرویس‌ها","All services")}</option>
        {groups.map(id=><option key={id} value={id}>{name(id)} · {id}</option>)}
      </select>
      <Button size="sm" variant="outline" onClick={()=>void refresh()}>{s("به‌روزرسانی همه","Refresh all")}</Button>
    </div>
    {error ? <p role="alert">{s("آخرین وضعیت دریافت نشد.","Could not retrieve the latest status.")}</p>
      : !groups.length && <p>{s("عملیات ثبت‌شده‌ای وجود ندارد.","No operations recorded.")}</p>}
    {groups.filter(id=>!groups.includes(filter)||filter===id).map(id=><section key={id} className="space-y-2">
      <h3 className="font-semibold break-all"><bdi>{name(id)}</bdi> · <bdi dir="ltr">{id}</bdi></h3>
      {types.map(kind=><InfrastructureStatus key={kind} serviceId={id} kind={kind}
        label={kind==="ip-operation"?op=>ipNames[op||""]||"IP":kind==="device-operation"?op=>op?deviceOperationName(op,fa):s("دستگاه","Device"):undefined}
        renderExtra={requestId=><>
          {kind==="device-operation" && <OperationProgress serviceId={id} requestId={requestId}/>}
          <Button size="sm" variant="outline" asChild><a href={location.pathname+"?tab=tickets&newTicket=1&department=technical&operationId="+encodeURIComponent(requestId)+(location.pathname.startsWith("/__review/")?"&mode=panel":"")}>{s("پیگیری با تیکت","Follow up via ticket")}</a></Button>
        </>}/>)}
    </section>)}
  </div>;
}
