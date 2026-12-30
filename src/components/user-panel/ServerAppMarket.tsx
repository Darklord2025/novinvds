import { applicationTarget } from "../../../supabase/functions/_shared/vps-app-catalog";
import DeviceChangeForm from "./DeviceChangeForm";

import {useServiceCatalog} from "@/contexts/PanelDataContext";
import {usePanelCopy} from "./PanelPrimitives";
import {useDeviceDetails} from "./DeviceManagement";
import VpsAppCatalog from "./VpsAppCatalog";

export default function ServerAppMarket({initial}:{initial:string}){
 const {userServices}=useServiceCatalog(),{s,n}=usePanelCopy();

 const services=userServices.filter(item=>["vps","cloud","hourly","multilocation"].includes(item.kind) && ["active","expiring"].includes(item.status));
 const selected=services.find(item=>item.id===initial);
 const {device,operationsEnabled}=useDeviceDetails(selected?.id??"");
 const profile=device ? applicationTarget(device) : undefined;
 return <section className="space-y-3">
   <p className="text-sm" data-market-target={selected?.id}>
     {s("سرور مقصد نصب","Installation server")}: {selected
       ? <><bdi>{n(selected.name)}</bdi> · <bdi dir="ltr">{selected.id}</bdi></>
       : s("نصب روی این سرور در دسترس نیست.","Installation is unavailable for this server.")}
   </p>
   {selected && <VpsAppCatalog key={selected.id} serviceId={selected.id} targetName={n(selected.name)}
     verifiedTarget={!!device && operationsEnabled} os={profile?.os} resources={profile?.resources??{}}/>}
   {selected && operationsEnabled && <DeviceChangeForm device={device} serviceId={selected.id} kinds={["app-upgrade","app-remove"]}/>}
 </section>;
}
