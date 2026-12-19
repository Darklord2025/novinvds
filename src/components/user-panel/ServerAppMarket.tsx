import { applicationTarget } from "../../../supabase/functions/_shared/vps-app-catalog";
import DeviceChangeForm from "./DeviceChangeForm";
import {useState} from "react";
import {useServiceCatalog} from "@/contexts/PanelDataContext";
import {usePanelCopy} from "./PanelPrimitives";
import {useDeviceDetails} from "./DeviceManagement";
import VpsAppCatalog from "./VpsAppCatalog";

export default function ServerAppMarket({initial}:{initial:string}){
 const {userServices}=useServiceCatalog(),{s,n}=usePanelCopy();
 const [target,setTarget]=useState(initial);
 const services=userServices.filter(item=>["vps","cloud","hourly","multilocation"].includes(item.kind) && ["active","expiring"].includes(item.status));
 const selected=services.find(item=>item.id===target);
 const {device,operationsEnabled}=useDeviceDetails(selected?.id??"");
 const profile=device ? applicationTarget(device) : undefined;
 return <section className="space-y-3">
   <label className="grid gap-1 text-sm">{s("سرور مقصد نصب","Installation server")}
     <select className="rounded-md border bg-background p-2" value={selected?.id??""} onChange={event=>setTarget(event.target.value)}>
       {!selected && <option value="">{s("یک سرور فعال انتخاب کنید","Select an active server")}</option>}
       {services.map(item=><option key={item.id} value={item.id}>{n(item.name)} · {n(item.id)}</option>)}
     </select></label>
   {selected && <VpsAppCatalog key={selected.id} serviceId={selected.id} targetName={n(selected.name)}
     verifiedTarget={!!device && operationsEnabled} os={profile?.os} resources={profile?.resources??{}}/>}
   {selected && operationsEnabled && <DeviceChangeForm device={device} serviceId={selected.id} kinds={["app-upgrade","app-remove"]}/>}
 </section>;
}
