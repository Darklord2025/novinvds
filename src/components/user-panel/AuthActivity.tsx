import { panelStamp } from "@/lib/panel-date";
import {useEffect,useState} from "react";
import {usePanelData} from "@/contexts/PanelDataContext";
import {accountApi} from "@/lib/account-api";
import {usePanelCopy} from "./PanelPrimitives";
import {Button} from "@/components/ui/button";

type Audit={sourcePresent:boolean;events:{at:string;action:string;outcome:string|null}[];sessions:{at:string;current:boolean;browser?:string;network?:string;lastActivity?:string}[]};
export default function AuthActivity({sessions=false}:{sessions?:boolean}){
 const {preview}=usePanelData(),{s,fa}=usePanelCopy();
 const [audit,setAudit]=useState<Audit>(),[error,setError]=useState(false),[reload,setReload]=useState(0);
 useEffect(()=>{
   if(preview)return;
   let active=true;setError(false);
   void accountApi("account-audit-v1").then(result=>{if(active)setAudit(result);}).catch(()=>{if(active){setAudit(undefined);setError(true);}});
   return ()=>{active=false;};
 },[preview,reload]);
 const date=(v:string)=>panelStamp(new Date(v),fa?"fa-IR":"en-GB");
 const names:Record<string,string>={login:s("تلاش ورود","Login attempt"),logout:s("خروج","Logout"),token_revoked:s("لغو دسترسی نشست","Session token revoked"),
   mfa_code_login:s("ورود چندمرحله‌ای","MFA login"),verification_attempted:s("بررسی عامل امنیتی","MFA verification attempt"),
   challenge_created:s("درخواست عامل امنیتی","MFA challenge"),factor_unenrolled:s("حذف عامل امنیتی","MFA factor removed"),user_updated_password:s("تغییر رمز عبور","Password changed")};
 return <section className="space-y-2 rounded-xl border bg-card p-4 text-sm">
   <h3 className="font-semibold">{sessions?s("نشست‌های ثبت‌شده","Recorded sessions"):s("رویدادهای احراز هویت","Authentication events")}</h3>
   {preview || error ? <p>{s("سوابق تأییدشده در دسترس نیست.","Verified records unavailable.")}</p>:audit &&
     (sessions?audit.sessions.length?<ul>{audit.sessions.map((v,i)=><li className="border-b py-2" key={i}>{date(v.at)} · {v.current?s("نشست جاری","Current session"):s("نشست دیگر","Other session")}
       {v.browser && " · "+v.browser} {v.network && <bdi dir="ltr">{v.network}</bdi>}{v.lastActivity && " · "+date(v.lastActivity)}</li>)}</ul>:<p>{s("نشستی گزارش نشده است.","No sessions reported.")}</p>:
       audit.events.length?<ul>{audit.events.map((e,i)=><li key={i} className="border-b py-2">{date(e.at)} · {names[e.action]}
        {e.outcome==="success"?" · "+s("موفق","Succeeded"):e.outcome==="failure"?" · "+s("ناموفق","Failed"):""}</li>)}</ul>:
       <p>{s("رویدادی از منبع احراز هویت در دسترس نیست.","No events available from the authentication source.")}</p>)}
   {!preview && <Button size="sm" variant="outline" onClick={()=>setReload(n=>n+1)}>{s("به‌روزرسانی سوابق","Refresh records")}</Button>}
 </section>;
}
