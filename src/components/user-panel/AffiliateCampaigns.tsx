import {displayText,textEdit} from "@/lib/panel-display-text";
import {Trash2} from "lucide-react";
import CampaignExpiry from "./CampaignExpiry";
import {copyReferral} from "./copyReferral";
function expiryText(value:string,fa:boolean){
  const date=new Date(value);
  if(!Number.isFinite(date.getTime()))return "—";
  const locale=fa?"fa-IR":"en-GB";
  const parts=new Intl.DateTimeFormat(locale,{calendar:fa?"persian":"gregory",year:"numeric",month:"2-digit",day:"2-digit"}).formatToParts(date);
  return ["year","month","day"].map(k=>parts.find(p=>p.type===k)?.value).join("-")+" "+date.toLocaleTimeString(locale,{hour12:false});
}
import { useEffect, useRef, useState } from "react";
import { usePanelData } from "@/contexts/PanelDataContext";
import { referralUrl } from "@/lib/affiliate";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { usePanelCopy } from "./PanelPrimitives";

type Campaign = {createdAt?:string;startsAt?:string;clicks?:number;id:string;code:string;label:string;enabled:boolean;expiresAt?:string;signups:number;conversions:number;commissionToman:number};

export default function AffiliateCampaigns({children}:{children?:React.ReactNode}) {
  const {action,preview}=usePanelData();
  const {s,n,money,fa}=usePanelCopy();
  const [rows,setRows]=useState<Campaign[]>([]);
  const [approved,setApproved]=useState(false);
  const [draft,setDraft]=useState({id:"",label:"",expires:"",enabled:true});
  const [busy,setBusy]=useState(false);
  const [message,setMessage]=useState("");
  const [error,setError]=useState(false);
  const api=useRef(action);
  api.current=action;
  async function load() {
    const result=await api.current("affiliate-campaigns-v1",{});
    setRows(result.campaigns);
    setApproved(result.approved);
  }
  useEffect(()=>{
    void load().catch(()=>{
      setError(true);
      setMessage(s("دریافت کدهای کمپین ممکن نشد.","Campaign codes could not be loaded."));
    });
  },[preview]);
  const [filter,setFilter]=useState("");
  const statusOf=(row:Campaign)=>row.expiresAt&&Date.parse(row.expiresAt)<=Date.now()?"expired":row.enabled?"active":"inactive";
  const states={active:s("فعال","Active"),inactive:s("غیرفعال","Inactive"),expired:s("منقضی","Expired")};
  const visible=rows.filter(row=>!filter||statusOf(row)===filter);
  if (!approved && !rows.length && !message) return <>{children}</>;
  return <section className="rounded-2xl border bg-card p-4 space-y-4">
    <h2 className="font-semibold">{s("کدهای کمپین معرفی","Referral campaign codes")}</h2>
    {approved && <form className="grid gap-2 sm:grid-cols-2 xl:grid-cols-[minmax(12rem,1fr)_17rem_auto_auto] items-end" onSubmit={event=>{
      event.preventDefault();
      setBusy(true);setError(false);setMessage("");
      void api.current("affiliate-campaign-save-v1",{id:draft.id||null,label:draft.label,enabled:draft.enabled,
        expiresAt:draft.expires?new Date(draft.expires).toISOString():null}).then(async()=>{
        setDraft({id:"",label:"",expires:"",enabled:true});
        await load();setMessage(s("کد کمپین ذخیره شد.","Campaign code saved."));
      }).catch(failure=>{setError(true);setMessage(failure.message);}).finally(()=>setBusy(false));
    }}>
      <label className="grid gap-1 text-sm">{s("نام کمپین","Campaign name")}
        <Input required value={displayText(draft.label,fa)} maxLength={80} onChange={event=>setDraft({...draft,label:textEdit(draft.label,fa,event.currentTarget)})}/>
      </label>
      <CampaignExpiry value={draft.expires} change={expires=>setDraft({...draft,expires})}/>
      <label className="flex gap-2 items-center text-sm">
        <input type="checkbox" checked={draft.enabled} onChange={event=>setDraft({...draft,enabled:event.target.checked})}/>
        {s("کد فعال","Code enabled")}
      </label>
      <div dir="ltr" className="flex flex-wrap gap-2">
        <Button disabled={busy}>{draft.id?s("ذخیره تنظیمات","Save settings"):s("ایجاد کد","Create code")}</Button>
        {draft.id && <Button type="button" variant="ghost" onClick={()=>setDraft({id:"",label:"",expires:"",enabled:true})}>{s("انصراف","Cancel")}</Button>}
      </div>
    </form>}
    {message && <p role={error?"alert":"status"} className={error?"text-sm text-destructive":"text-sm"}>{message}</p>}
    {children}
    <section className="rounded-xl border bg-card min-w-0" data-campaign-list>
    <div className="flex flex-wrap justify-between items-center gap-2 p-3">
      <div><h3 className="font-bold">{s("کمپین‌های من","My campaigns")}</h3>
      <p className="text-sm text-muted-foreground">{s("مدیریت لینک‌های معرفی و مشاهده عملکرد هر کمپین","Manage referral links and review each campaign’s performance")}</p></div>
      <select value={filter} onChange={e=>setFilter(e.target.value)} aria-label={s("وضعیت کمپین","Campaign status")} className="border rounded-lg bg-background p-2 text-sm">
        <option value="">{s("همه وضعیت‌ها","All statuses")}</option>
        {Object.entries(states).map(([id,label])=><option key={id} value={id}>{label}</option>)}
      </select>
    </div>
    <div className="overflow-x-auto"><table className="w-full text-start text-sm">
      <thead><tr>{[s("نام و کد","Name and code"),s("بازه زمانی","Time range"),s("وضعیت","Status"),s("کلیک","Clicks"),s("ثبت‌نام","Signups"),s("خرید","Conversions"),s("پورسانت","Commission"),s("عملیات","Actions")].map(label=><th key={label} className="p-2 text-start">{label}</th>)}</tr></thead><tbody>
      {!visible.length&&<tr><td colSpan={8} className="p-4 text-center">{s("کمپینی برای نمایش وجود ندارد.","No campaigns to display.")}</td></tr>}
      {visible.map(row=>{
        const localExpiry=row.expiresAt ? new Date(new Date(row.expiresAt).getTime()-new Date(row.expiresAt).getTimezoneOffset()*60_000).toISOString().slice(0,16):"";
        return <tr key={row.id} className="border-t [&>td]:p-2">
          <td className="max-w-48 break-words">{n(row.label)}<bdi dir="ltr" className="block text-xs">{row.code}</bdi></td>
          <td className="whitespace-nowrap text-xs">{[row.createdAt,row.startsAt,row.expiresAt].map((stamp,i)=><div className="flex justify-between gap-3 py-0.5" key={i}><span className="text-muted-foreground">{[s("ایجاد","Created"),s("شروع","Start"),s("انقضا","Expiry")][i]}</span><bdi dir="ltr">{stamp?n(expiryText(stamp,fa)):"—"}</bdi></div>)}</td>
          <td>{row.expiresAt && Date.parse(row.expiresAt)<=Date.now()?s("منقضی","Expired"):row.enabled?s("فعال","Enabled"):s("غیرفعال","Disabled")}</td>
          <td>{row.clicks==null?"—":n(row.clicks)}</td><td>{n(row.signups)}</td><td>{n(row.conversions)}</td><td>{money(row.commissionToman)}</td>
          <td>          <div className="flex flex-wrap gap-2">
            <Button size="sm" variant="outline" onClick={()=>void copyReferral(referralUrl(location.origin,row.code,"/vps",row.label),s("لینک کمپین کپی شد","Campaign link copied"),fa)}>
              {s("کپی لینک","Copy link")}
            </Button>
            {approved && row.enabled && <Button type="button" disabled={busy} size="icon" variant="outline"
              aria-label={s("بایگانی کد ","Archive code ")+row.label} onClick={async()=>{
                if(!window.confirm(s("کد غیرفعال شود؟ سوابق و پورسانت حفظ می‌شوند.","Deactivate this code? History and commission will be retained.")))return;
                setBusy(true);setError(false);setMessage("");
                try {
                  await api.current("affiliate-campaign-save-v1",{id:row.id,label:row.label,enabled:false,expiresAt:row.expiresAt||null});
                  if(draft.id===row.id)setDraft({id:"",label:"",expires:"",enabled:true});
                  await load();
                } catch(e){setError(true);setMessage(e instanceof Error?e.message:s("بایگانی انجام نشد","Archive failed"))}
                finally{setBusy(false)}
              }}><Trash2 size={16}/></Button>}
            {approved && <Button size="sm" variant="outline" onClick={()=>setDraft({id:row.id,label:row.label,enabled:row.enabled,expires:localExpiry})}>
              {s("تنظیمات کد","Code settings")}
            </Button>}
          </div>
        </td></tr>;
      })}
    </tbody></table></div></section>
  </section>;
}
