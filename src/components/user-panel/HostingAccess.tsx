import {KeyRound,Folder,Network,Mail,Database,Globe,Archive,History,LayoutDashboard} from "lucide-react";
import React,{useEffect,useRef,useState} from "react";
import {usePanelData} from "@/contexts/PanelDataContext";
import {usePanelCopy} from "./PanelPrimitives";
import {Button} from "@/components/ui/button";
const tools={login:["ورود به کنترل‌پنل","Control panel"],domains:["دامنه‌ها","Domains"],dns:["مدیریت DNS","DNS"],files:["فایل‌ها","Files"],ftp:["حساب‌های FTP","FTP accounts"],email:["ایمیل","Mail"],database:["پایگاه داده","Databases"],php:["نسخه PHP","PHP version"],cron:["زمان‌بندی","Cron jobs"],backup:["پشتیبان","Backup"],restore:["بازیابی","Restore"],password:["تغییر رمز","Change password"],history:["سوابق","History"]};
const actionIcons:Record<string,typeof Mail>={login:LayoutDashboard,files:Folder,ftp:Network,email:Mail,database:Database,dns:Globe,password:KeyRound,backup:Archive,restore:History};
const groups:Record<string,string[]>={
 actions:["login","dns","files","ftp","email","database","backup","restore","password"],
 overview:["login"],domains:["domains","dns"],files:["files","ftp"],database:["database"],email:["email"],
 security:["password","history"],tools:["php","cron","backup","restore"],
};
export default function HostingAccess({id,section}:{id:string;section:string}){
 const {action,preview}=usePanelData(),{s,fa}=usePanelCopy(),ref=useRef(action);ref.current=action;
 const [enabled,setEnabled]=useState<string[]>([]),[loading,setLoading]=useState(!preview),[busy,setBusy]=useState(false),[error,setError]=useState(false);
 useEffect(()=>{let active=true;
 if(!preview)void ref.current("hosting-access-v1",{serviceId:id}).then(r=>{if(active)setEnabled(r.enabled)}).catch(()=>{if(active)setError(true)}).finally(()=>{if(active)setLoading(false)});
 return ()=>{active=false};
 },[id,preview]);
 async function open(feature:string){
  setBusy(true);setError(false);
  try{const r=await action("hosting-access-v1",{serviceId:id,feature});if(!r.url)throw Error();location.assign(r.url)}
  catch{setError(true)}finally{setBusy(false)}
 }
 return <section className={section==="actions"?"grid gap-2 text-sm rounded-lg bg-card":"nv-panel-card space-y-3"}><h2 className="font-bold">{s("ابزارهای کنترل‌پنل","Control panel tools")}</h2>
 {loading&&<p role="status">{s("بررسی دسترسی سرویس","Checking service access")}</p>}
 {!loading&&(!groups[section]?.some(k=>enabled.includes(k))||error)&&<p role="status" className="text-sm text-muted-foreground">{s("دسترسی تأییدشده به کنترل‌پنل در دسترس نیست.","Verified panel access is unavailable.")}</p>}
 <div className={section==="actions"?"grid grid-cols-2 gap-1.5 [&_button]:text-xs [&_button]:justify-start [&_button]:px-1 [&_button]:whitespace-normal [&_button]:h-auto [&_button]:py-2":"flex flex-wrap gap-2"}>{Object.entries(tools).filter(([k])=>groups[section]?.includes(k) && (section!=="actions" || !enabled.length || enabled.includes(k))).map(([key,title])=><Button variant="outline" key={key} disabled={busy||!enabled.includes(key)} onClick={()=>void open(key)}>{section==="actions"&&actionIcons[key]&&React.createElement(actionIcons[key],{size:15,className:"shrink-0 text-primary"})}{title[fa?0:1]}</Button>)}</div></section>;
}