import HourlyUsage from "./HourlyUsage";
import {useState} from "react";
import {useSearchParams} from "react-router-dom";
import DeviceChangeForm from "./DeviceChangeForm";
import BackButton from "./BackButton";
import { categoryLabel } from "@/lib/panel-model";
import { useServiceCatalog } from "@/contexts/PanelDataContext";
import { Calendar, RefreshCw, Server, ShieldCheck } from "lucide-react";
import { ColorStat, usePanelCopy } from "./PanelPrimitives";
import { cycleLabel } from "@/lib/service-labels";
import type { ServiceKind } from "@/data/userServices";
import { localize } from "@/lib/billing";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import ServiceDeliveryInfo from "./ServiceDeliveryInfo";
import ServiceResourceSummary from "./ServiceResourceSummary";
import DedicatedHardwareReview from "./DedicatedHardwareReview";
import ServerAppMarket from "./ServerAppMarket";
import { InfrastructureStatus, IpReview, RecoveryReview } from "./InfrastructureReview";
import VerifiedServerIdentity from "./VerifiedServerIdentity";
import ServerProperties from "./ServerProperties";
import SshKeysSettings from "./SshKeysSettings";
import { DeviceAction, DeviceCompute, DeviceConsole, DeviceDrives, DeviceMonitoring, DeviceNetworks, DeviceRuntime, OperationProgress,
  DevicePowerSchedules, deviceOperationName, useDeviceDetails } from "./DeviceManagement";

const tabs = [
  ["properties","مشخصات","Properties"], ["ssh","کلیدهای SSH","SSH keys"], ["drives","دیسک‌ها","Drives"],
  ["network","شبکه","Network"], ["advanced","تنظیمات پیشرفته","Advanced"], ["meta","فراداده","Meta"],
  ["console","کنسول","Console"], ["snapshots","اسنپ‌شات","Snapshots"], ["backups","پشتیبان","Backups"],
  ["schedules","زمان‌بندی","Schedules"], ["monitoring","مانیتورینگ","Monitoring"], ["operations","عملیات","Operations"],
] as const;

export default function ServerManagementDetail({serverId,onBack,onRenew}:{
  serverId:string;serverType?:Exclude<ServiceKind,"hosting">;onBack?:()=>void;onRenew?:()=>void;
}) {
  const {getServiceById,preview}=useServiceCatalog();
  const {fa,s}=usePanelCopy();
  const [params,setParams]=useSearchParams();
  const [localSection,setLocalSection]=useState<{serviceId:string;section:string}>();
  const [keyRevision,setKeyRevision]=useState(0);
  const service=getServiceById(serverId);
  const server=service && ["vps","cloud","hourly","dedicated","multilocation"].includes(service.kind) ? service : undefined;
  const details=useDeviceDetails(server?.id ?? "");
  const {device}=details;
  const back=onBack && <BackButton variant="outline" onClick={onBack}>{s("بازگشت به سرویس‌ها","Back to services")}</BackButton>;
  if (!server || !service)
    return <div className="space-y-4">{back}<p role="status">{s("سرویس در دسترس نیست.","Service unavailable.")}</p></div>;

  const statuses={
    active:s("فعال","Active"), expiring:s("در حال انقضا","Expiring"), expired:s("منقضی","Expired"),
    suspended:s("تعلیق‌شده","Suspended"), pending:s("در انتظار","Pending"),
  };
  const software=["vps","cloud","hourly","multilocation"].includes(service.kind);
  const requestedSection=location.pathname!=="/user-panel" && localSection?.serviceId===service.id
    ? localSection.section : params.get("section")??"";
  const activeSection=[...tabs.map(([id])=>String(id)),...(software?["software"]:[]),...(service.kind==="dedicated"?["upgrade"]:[])].includes(requestedSection)
    ? requestedSection:"properties";
  const changeSection=(section:string)=>{
    if(location.pathname==="/user-panel")setParams(current=>{const next=new URLSearchParams(current);next.set("section",section);return next;},{replace:true});
    else setLocalSection({serviceId:service.id,section});
  };
  const panel="space-y-3 rounded-2xl border bg-card p-4 sm:p-5";

  return <div className="min-w-0 space-y-5" dir={fa?"rtl":"ltr"}>
    <header className="flex flex-wrap items-center gap-3">
      {back}
      <div className="min-w-0">
        <h1 className="break-words text-xl font-bold">{localize(service.name,fa)}</h1>
        <p className="text-sm text-muted-foreground">{localize(service.id+" · "+service.productName,fa)}</p>
      </div>
      {onRenew && <Button className="ms-auto bg-gradient-to-r from-blue-700 to-indigo-700" onClick={onRenew}>
        <RefreshCw size={16}/>{s("تمدید سرویس","Renew service")}
      </Button>}
    </header>
    <div className="grid gap-3 sm:grid-cols-3">
      <ColorStat title={s("وضعیت اشتراک","Subscription status")}
        value={preview?s("نمونه","Sample"):statuses[service.status]} icon={ShieldCheck} color="green"/>
      <ColorStat title={s("دوره پرداخت","Billing cycle")} value={cycleLabel(service.billingCycle,fa)} icon={Calendar} color="blue"/>
      <ColorStat title={s("نوع سرویس","Service type")} value={categoryLabel(service.kind,fa)} icon={Server} color="purple"/>
    </div>
    <VerifiedServerIdentity key={"identity:"+service.id} serviceId={service.id}/>
    {preview && device && <p className="rounded-xl border bg-amber-500/10 p-3">{s("مشخصات دستگاه و استعلام‌ها در این صفحه نمونه‌اند.","The device details and quotes on this page are samples.")}</p>}
    <DeviceRuntime details={details}/>
    <Tabs key={service.id} value={activeSection} onValueChange={changeSection} dir={fa?"rtl":"ltr"}>
      <TabsList aria-label={s("مدیریت سرور","Server management")} className="flex h-auto w-full flex-wrap justify-start gap-1">
        {tabs.map(([id,persian,english])=><TabsTrigger key={id} className="text-xs" value={id}>{s(persian,english)}</TabsTrigger>)}
        {software && <TabsTrigger value="software" className="text-xs">{s("بازارچه نرم‌افزار","App marketplace")}</TabsTrigger>}
        {service.kind==="dedicated" && <TabsTrigger value="upgrade" className="text-xs">{s("ارتقای سخت‌افزار","Hardware upgrades")}</TabsTrigger>}
      </TabsList>
      <TabsContent value="properties" className="space-y-4">
        <DeviceCompute device={device} basic/>
        <DeviceChangeForm device={device} serviceId={service.id} kinds={["resource-profile"]}/>
        <ServerProperties serviceId={service.id}/>
        <ServiceDeliveryInfo serviceId={service.id}/>
      </TabsContent>
      <TabsContent value="ssh" className="space-y-4">
        <p className="text-sm text-muted-foreground">{s("کلیدهای عمومی را در کتابخانه حساب مدیریت کنید. اختصاص کلید به این دستگاه به اتصال ارائه‌دهنده نیاز دارد.","Manage public keys in the account library. Assigning a key to this device requires provider access.")}</p>
        <SshKeysSettings device={device} onChange={()=>setKeyRevision(value=>value+1)}/>
        <DeviceChangeForm device={device} serviceId={service.id} kinds={["cloud-init"]}/>
        <DeviceChangeForm key={keyRevision} device={device} serviceId={service.id} kinds={["ssh-key"]}/>
        <p className="rounded-xl border bg-card p-3 text-sm">Cloud-Init · {device?.cloudInit
          ? device.cloudInit.enabled?s("فعال","Enabled"):s("غیرفعال","Disabled")
          : s("وضعیت تأییدشده در دسترس نیست","Verified status unavailable")}</p>
      </TabsContent>
      <TabsContent value="drives" className={panel}>
        <h2 className="font-semibold">{s("دیسک‌ها و ذخیره‌سازی","Drives and storage")}</h2>
        <DeviceDrives device={device} serviceId={service.id}/>
        <DeviceChangeForm device={device} serviceId={service.id} kinds={["boot-order"]}/>
      </TabsContent>
      <TabsContent value="network" className="space-y-4">
        <ServiceDeliveryInfo serviceId={service.id}/>
        <DeviceNetworks device={device}/>
        <DeviceChangeForm device={device} serviceId={service.id} kinds={["network-interface"]}/>
        <IpReview serviceId={service.id}/>
      </TabsContent>
      <TabsContent value="advanced" className={panel}>
        <h2 className="font-semibold">{s("قابلیت‌های پیشرفتهٔ دستگاه","Advanced device capabilities")}</h2>
        <DeviceCompute device={device}/>
        <DeviceChangeForm device={device} serviceId={service.id} kinds={["cpu-profile"]}/>
      </TabsContent>
      <TabsContent value="meta" className={panel}>
        <h2 className="font-semibold">{s("فرادادهٔ دستگاه","Device metadata")}</h2>
        <p className="text-sm text-muted-foreground">{s("ویرایش Cloud-Init و فرادادهٔ دستگاه به API و قابلیت تأییدشدهٔ ارائه‌دهنده نیاز دارد. یادداشت‌ها و برچسب‌ها در سربرگ مشخصات ذخیره می‌شوند.","Editing Cloud-Init or device metadata requires a verified provider API and capability. Manage account notes and tags in Properties.")}</p>
        <DeviceChangeForm device={device} serviceId={service.id} kinds={["metadata"]}/>
        {device?.cloudInit && <p className="text-sm">{s("فرادادهٔ راه‌اندازی","Initialization metadata")} · {
          device.cloudInit.metadataConfigured?s("تنظیم شده","Configured"):s("تنظیم نشده","Unconfigured")}</p>}
      </TabsContent>
      <TabsContent value="console" className={panel}>
        <h2 className="font-semibold">{service.kind==="dedicated" ? "KVM / Rescue" : s("کنسول سرور","Server console")}</h2>
        <DeviceConsole key={service.id} serviceId={service.id} modes={device?.consoleModes}/>
      </TabsContent>
      <TabsContent value="snapshots"><RecoveryReview serviceId={service.id} productKind="snapshot"/></TabsContent>
      <TabsContent value="backups"><RecoveryReview serviceId={service.id} productKind="backup"/></TabsContent>
      <TabsContent value="schedules" className={panel}>
        <h2 className="font-semibold">{s("زمان‌بندی روشن و خاموش شدن","Power schedules")}</h2>
        <DevicePowerSchedules key={device?.powerSchedules?.revision} device={device} serviceId={service.id}/>
        <h2 className="font-semibold">{s("زمان‌بندی حفاظت از داده","Data protection schedules")}</h2>
        <p className="text-sm text-muted-foreground">{s("تنظیمات زمان‌بندی و هزینه را در بخش هر محصول بررسی کنید.","Review scheduling options and costs for each product.")}</p>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" onClick={()=>changeSection("snapshots")}>{s("اسنپ‌شات دیسک","Drive snapshots")}</Button>
          <Button variant="outline" onClick={()=>changeSection("backups")}>{s("پشتیبان سرور","Server backups")}</Button>
        </div>
      </TabsContent>
      <TabsContent value="monitoring" className={panel}>
        <h2 className="font-semibold">{s("مانیتورینگ دستگاه","Device monitoring")}</h2>
        <ServiceResourceSummary service={service}/>
        <DeviceMonitoring device={device}/>
        {service.billingCycle==="Hourly" && <HourlyUsage key={service.id} serviceId={service.id}/>}
      </TabsContent>
      <TabsContent value="operations" className={panel}>
        <h2 className="font-semibold">{s("عملیات دستگاه و گزارش درخواست‌ها","Device operations and request history")}</h2>
        {device?.operations.length ? <div className="flex flex-wrap items-start gap-2">
          {device.operations.map(operation=><DeviceAction key={operation} serviceId={service.id} request={{operation}}/>)}
        </div> : <p className="text-sm text-muted-foreground">{s("عملیات برق تأییدشده برای این دستگاه در دسترس نیست.","Verified power controls are unavailable for this device.")}</p>}
        <DeviceChangeForm device={device} serviceId={service.id} kinds={["clone","rebuild","rescue-enter","rescue-exit","delete-vm"]}/>
        <nav className="flex flex-wrap gap-2" aria-label={s("مدیریت سرویس","Service management")}>
          {tabs.filter(([id])=>["properties","network","drives","monitoring","snapshots","backups","console"].includes(id))
           .map(([id,f,e])=><Button key={id} variant="outline" disabled={id==="console" && !device?.consoleAvailable}
             onClick={()=>changeSection(id)}>{s(f,e)}</Button>)}
          {service.kind==="dedicated"&&<Button variant="outline" onClick={()=>changeSection("upgrade")}>{s("ارتقای سخت‌افزار","Hardware upgrades")}</Button>}
        </nav>
        {(service.kind==="hourly"||service.billingCycle==="Hourly") && <HourlyUsage serviceId={service.id}/>}
        {service.billingCycle==="Daily" && <p>{s("دوره روزانه تا","Daily term through")} <bdi>{localize(service.expiry,fa)}</bdi></p>}
        {service.kind==="multilocation" && <p>{device && <><bdi>{device.region}</bdi> · <bdi>{device.datacenterId}</bdi> · </>}{s("انتقال IP فقط در شبکه سازگار همان ارائه‌دهنده و دیتاسنتر مجاز است.","IP moves require the same provider, datacenter and a compatible network.")}</p>}
        <InfrastructureStatus serviceId={service.id} kind="device-operation" label={operation=>deviceOperationName(operation,fa)}
          renderExtra={id=><OperationProgress serviceId={service.id} requestId={id}/>}/>
        <InfrastructureStatus serviceId={service.id} kind="ip-operation"/>
        <InfrastructureStatus serviceId={service.id} kind="recovery-operation"/>
      </TabsContent>
      {software && <TabsContent value="software"><ServerAppMarket key={service.id} initial={service.id}/></TabsContent>}
      {service.kind==="dedicated" && <TabsContent value="upgrade"><DedicatedHardwareReview serviceId={service.id}/></TabsContent>}
    </Tabs>
  </div>;
}
