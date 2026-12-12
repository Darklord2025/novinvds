import { useEffect, useRef, useState } from "react";
import { usePanelData } from "@/contexts/PanelDataContext";
import { referralUrl } from "@/lib/affiliate";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { usePanelCopy } from "./PanelPrimitives";

type Campaign = {id:string;code:string;label:string;enabled:boolean;expiresAt?:string;signups:number;conversions:number;commissionToman:number};

export default function AffiliateCampaigns() {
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
  if (!approved && !rows.length && !message) return null;
  return <section className="rounded-2xl border bg-card p-4 space-y-4">
    <h2 className="font-semibold">{s("کدهای کمپین معرفی","Referral campaign codes")}</h2>
    {approved && <form className="grid gap-2 sm:grid-cols-2 items-end" onSubmit={event=>{
      event.preventDefault();
      setBusy(true);setError(false);setMessage("");
      void api.current("affiliate-campaign-save-v1",{id:draft.id||null,label:draft.label,enabled:draft.enabled,
        expiresAt:draft.expires?new Date(draft.expires).toISOString():null}).then(async()=>{
        setDraft({id:"",label:"",expires:"",enabled:true});
        await load();setMessage(s("کد کمپین ذخیره شد.","Campaign code saved."));
      }).catch(failure=>{setError(true);setMessage(failure.message);}).finally(()=>setBusy(false));
    }}>
      <label className="grid gap-1 text-sm">{s("نام کمپین","Campaign name")}
        <Input required value={draft.label} maxLength={80} onChange={event=>setDraft({...draft,label:event.target.value})}/>
      </label>
      <label className="grid gap-1 text-sm">{s("انقضا (اختیاری)","Expiry (optional)")}
        <Input type="datetime-local" value={draft.expires} dir="ltr" onChange={event=>setDraft({...draft,expires:event.target.value})}/>
      </label>
      <label className="flex gap-2 items-center text-sm">
        <input type="checkbox" checked={draft.enabled} onChange={event=>setDraft({...draft,enabled:event.target.checked})}/>
        {s("کد فعال","Code enabled")}
      </label>
      <div className="flex flex-wrap gap-2">
        <Button disabled={busy}>{draft.id?s("ذخیره تنظیمات","Save settings"):s("ایجاد کد","Create code")}</Button>
        {draft.id && <Button type="button" variant="ghost" onClick={()=>setDraft({id:"",label:"",expires:"",enabled:true})}>{s("انصراف","Cancel")}</Button>}
      </div>
    </form>}
    {message && <p role={error?"alert":"status"} className={error?"text-sm text-destructive":"text-sm"}>{message}</p>}
    <ul className="divide-y">
      {rows.map(row=>{
        const localExpiry=row.expiresAt ? new Date(new Date(row.expiresAt).getTime()-new Date(row.expiresAt).getTimezoneOffset()*60_000).toISOString().slice(0,16):"";
        return <li key={row.id} className="py-3 flex flex-wrap justify-between gap-3">
          <div>
            <p className="font-medium">{row.label} · <bdi>{row.code}</bdi></p>
            <p className="text-sm text-muted-foreground">
              {row.expiresAt && new Date(row.expiresAt).getTime()<=Date.now() ? s("منقضی","Expired")
                : row.enabled ? s("فعال","Enabled") : s("غیرفعال","Disabled")}
              {row.expiresAt && <> · {new Date(row.expiresAt).toLocaleString(fa?"fa-IR":"en")}</>}
            </p>
            <p className="text-sm">{s("ثبت‌نام","Signups")} {n(row.signups)} · {s("خرید","Conversions")} {n(row.conversions)}
              {" · "}{s("پورسانت","Commission")} {money(row.commissionToman)}</p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button size="sm" variant="outline" onClick={()=>void navigator.clipboard.writeText(referralUrl(location.origin,row.code,"/vps",row.label))
              .then(()=>{setError(false);setMessage(s("لینک کپی شد.","Link copied."));})
              .catch(()=>{setError(true);setMessage(s("کپی لینک ممکن نشد.","Could not copy the link."));})}>
              {s("کپی لینک","Copy link")}
            </Button>
            {approved && <Button size="sm" variant="outline" onClick={()=>setDraft({id:row.id,label:row.label,enabled:row.enabled,expires:localExpiry})}>
              {s("تنظیمات کد","Code settings")}
            </Button>}
          </div>
        </li>;
      })}
    </ul>
  </section>;
}
