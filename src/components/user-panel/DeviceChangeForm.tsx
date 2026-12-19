import Naming from "./CloneNaming";
import {useEffect,useRef,useState} from "react";
import {usePanelData} from "@/contexts/PanelDataContext";
import {usePanelCopy} from "./PanelPrimitives";
import {DeviceAction} from "./DeviceManagement";
import {changeRequest,type ChangeKind} from "../../../supabase/functions/_shared/device-changes";
import type {DeviceDetails} from "../../../supabase/functions/_shared/device-operations";

const labels:Record<ChangeKind,[string,string]>={
 "app-upgrade":["ارتقای نسخهٔ برنامه","Upgrade installed app"],"app-remove":["حذف برنامهٔ نصب‌شده","Remove installed app"],
 "metadata":["ویرایش فراداده","Edit metadata"],"cloud-init":["دادهٔ راه‌اندازی","Cloud-init user data"],
 "ssh-key":["اختصاص کلید SSH","Assign SSH key"],"cpu-profile":["پروفایل پردازنده","CPU profile"],
 "resource-profile":["تغییر منابع ماشین","Change server resources"],"network-interface":["تغییر رابط شبکه","Change network interface"],
 "boot-order":["ترتیب راه‌اندازی دیسک‌ها","Drive boot order"],clone:["کپی ماشین","Clone server"],rebuild:["بازسازی ماشین","Rebuild server"],
 "rescue-enter":["ورود به حالت نجات","Enter rescue mode"],"rescue-exit":["خروج از حالت نجات","Exit rescue mode"],"delete-vm":["حذف ماشین","Delete server"]
};

function Change({entry,device,serviceId}:{entry:DeviceDetails["changes"][number];device:DeviceDetails;serviceId:string}){
 const {fa,s,n}=usePanelCopy();
 const {action}=usePanelData();
 const api=useRef(action);api.current=action;
 const [choice,select]=useState(""),[input,setInput]=useState(""),[keys,setKeys]=useState<{id:string;label:string;fingerprint:string}[]>([]);
 const [keysFailed,setKeysFailed]=useState(false);
 const [userData,setUserData]=useState(""),[validating,setValidating]=useState(false),[draftError,setDraftError]=useState(false);
 const kind=entry.change,option=entry.options.find(item=>item.id===choice);
 useEffect(()=>{
   if(kind!=="ssh-key")return;
   let active=true;
   void api.current("ssh-key-list-v1",{}).then(value=>{if(active)setKeys(value.keys);}).catch(()=>{if(active)setKeysFailed(true);});
   return ()=>{active=false;};
 },[kind,serviceId]);
 const label=labels[kind][fa?0:1], locale=fa?"fa":"en";
 const needsStop=entry.requiresStopped && device.state!=="stopped";
 const disabled=needsStop || (kind==="rescue-exit"?device.state!=="rescue":!["running","stopped"].includes(device.state));
 const resources=option?.resources;
 const [naming,setNaming]=useState("");
 let request;
 try{request=changeRequest({change:kind,revision:entry.revision,option:choice,input,cloneNaming:naming||undefined});}catch{/* Incomplete draft */}
 return <section className="min-w-0 space-y-2 rounded-xl border p-3 text-sm [overflow-wrap:anywhere]">
   <label className="grid gap-1">{label}<select className="min-w-0 w-full rounded-md border bg-background p-2" value={choice}
     disabled={disabled || validating} onChange={e=>{select(e.target.value);setNaming("");setInput(entry.options.find(o=>o.id===e.target.value)?.publicValue??"");setUserData("");setDraftError(false);}}>
     <option value="">{s("انتخاب کنید","Choose an option")}</option>
     {entry.options.map(item=><option key={item.id} value={item.id}>{item.label[locale]}</option>)}</select></label>
   {disabled && <p>{needsStop?s("ماشین باید خاموش باشد.","The server must be stopped."):s("وضعیت فعلی ماشین اجازهٔ این تغییر را نمی‌دهد.","This change is unavailable in the current state.")}</p>}
   <p className="text-xs text-muted-foreground">{s("نسخهٔ تنظیمات","Configuration revision")} · <bdi>{entry.revision}</bdi></p>
   {(kind==="metadata" || kind==="cloud-init") && <p className="text-xs text-muted-foreground">{s("اطلاعات محرمانه وارد نکنید. ذخیرهٔ تنظیمات اجرای دوبارهٔ Cloud-Init را تضمین نمی‌کند.","Do not include secrets. Saving settings does not guarantee Cloud-Init will run again.")}</p>}
   {!!entry.reservedKeys.length && <p className="text-xs">{s("کلیدهای رزروشده","Reserved keys")} · <bdi dir="ltr">{entry.reservedKeys.join(", ")}</bdi></p>}
   {kind==="metadata" && option && <p dir="ltr">{option.id}</p>}
   {option && <p>{option.effect[locale]}</p>}
   {option?.nic && <p>{option.nic.action==="disconnect"?s("قطع اتصال","Disconnect"):option.nic.action==="connect"?s("اتصال","Connect"):s("ویرایش","Edit")} · <bdi dir="ltr">{option.nic.interfaceId}</bdi> · <bdi>{option.nic.model}</bdi></p>}
   {resources && <div className="grid gap-1 rounded-lg bg-muted p-3 sm:grid-cols-2">
     <p><bdi>{resources.cpuType}</bdi> · <bdi dir="ltr">{n(resources.cores)} × {n(resources.mhzPerCore/1000)} GHz = {n(resources.totalCpuMHz/1000)} GHz</bdi></p>
     <p>{s("حافظه","RAM")} · <bdi dir="ltr">{n(resources.ramMiB)} MiB</bdi></p>
     {resources.epcMiB!=null && <p dir="ltr">EPC / SGX · {n(resources.epcMiB)} MiB</p>}
     {resources.allocationPool && <p>{s("مخزن تخصیص","Allocation pool")} · <bdi>{resources.allocationPool}</bdi></p>}
     {resources.availabilityZone && <p>{s("ناحیهٔ دسترس‌پذیری","Availability zone")} · <bdi>{resources.availabilityZone}</bdi></p>}
     {resources.optimizeFor && <p>{s("بهینه‌سازی برای","Optimize for")} · <bdi>{resources.optimizeFor}</bdi></p>}
   </div>}
   {option?.cpu && <p dir="auto">{option.cpu.hypervisor} · {option.cpu.model} · {s("سوکت × هسته × رشته","Sockets × cores × threads")} ·
     <bdi dir="ltr">{n(option.cpu.sockets)} × {n(option.cpu.coresPerSocket)} × {n(option.cpu.threadsPerCore)}</bdi> · NUMA {option.cpu.numa?s("فعال","On"):s("غیرفعال","Off")}
     {option.cpu.processorDistribution && <span> · {option.cpu.processorDistribution}</span>}
     {option.cpu.hvRelaxed!=null && <span> · hv_relaxed {option.cpu.hvRelaxed?s("فعال","On"):s("غیرفعال","Off")}</span>}
     {option.cpu.hvTsc!=null && <span> · hv_tsc {option.cpu.hvTsc?s("فعال","On"):s("غیرفعال","Off")}</span>}</p>}
   {option?.bootOrder && <ol className="list-inside list-decimal">{option.bootOrder.map(id=><li key={id}><bdi>{id}</bdi></li>)}</ol>}
   {option?.editableUserData && <div className="grid gap-2"><label>{s("دادهٔ راه‌اندازی Cloud-Init","Cloud-init user data")}
     <textarea className="block w-full rounded-md border bg-background p-2 font-mono" dir="ltr" rows={6} disabled={validating}
       value={userData} placeholder="#cloud-config" onChange={e=>{setInput("");setUserData(e.target.value);setDraftError(false);}}/></label>
     <button type="button" className="justify-self-start rounded-md border px-3 py-2" disabled={validating || !userData.startsWith("#cloud-config")}
       onClick={async()=>{setValidating(true);setDraftError(false);try{
         const result=await api.current("cloud-init-draft-v1",{serviceId,revision:entry.revision,option:choice,userData});
         setInput(result.draftId);
       }catch{setDraftError(true);}finally{setValidating(false);}}}>{s("اعتبارسنجی پیش‌نویس","Validate draft")}</button>
     {draftError && <p role="alert">{s("پیش‌نویس تأیید نشد.","Draft validation failed.")}</p>}</div>}
   {option&&kind==="clone"&&<Naming options={option.cloneNamingOptions} selected={naming} manual onChange={v=>{setInput("");setNaming(v)}}/>}
   {option && (kind==="metadata" || (kind==="clone"&&!naming)) && <label className="grid gap-1">{kind==="clone"?s("نام ماشین مقصد","Destination hostname"):s("مقدار فراداده","Metadata value")}
     <input className="rounded-md border bg-background p-2" value={input} maxLength={kind==="clone"?63:240} onChange={e=>setInput(e.target.value)}/></label>}
   {option && kind==="ssh-key" && <label className="grid gap-1">{s("کلید عمومی حساب","Account public key")}
     <select value={input} onChange={e=>setInput(e.target.value)} className="rounded-md border bg-background p-2">
       <option value="">{s("انتخاب کلید","Select a key")}</option>{keys.map(key=><option value={key.id} key={key.id}>{key.label}</option>)}</select>
     {input && <bdi dir="ltr" className="text-xs">{keys.find(key=>key.id===input)?.fingerprint}</bdi>}
     {keysFailed && <span role="alert">{s("کتابخانه کلید در دسترس نیست","Key library unavailable")}</span>}</label>}
   {request && option && option.publicValue!==input && (!option.editableUserData || input)&&<DeviceAction key={JSON.stringify(request)} serviceId={serviceId} deviceIdentity={device.providerServerId}
     request={request} networkInterruption={!!option.nic && option.nic.action!=="connect"}
     disabled={disabled} label={s("بررسی تغییر و هزینه","Review change and price")}/>}
 </section>;
}
export default function DeviceChangeForm({device,serviceId,kinds}:{device?:DeviceDetails;serviceId:string;kinds:ChangeKind[]}){
 if(!device)return null;
 return <>{device.changes.filter(entry=>kinds.includes(entry.change) && entry.options.length>0).map(entry=>
   <Change key={serviceId+entry.change+entry.revision} entry={entry} serviceId={serviceId} device={device}/>)}</>;
}
