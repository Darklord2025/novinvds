import { useEffect, useState } from "react";
import { accountApi } from "@/lib/account-api";
import { localizedDigits, normalizeDigits } from "@/lib/localized-number";
import { usePanelData } from "@/contexts/PanelDataContext";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { usePanelCopy } from "./PanelPrimitives";

const previewKey="novinvds:preview:dormant-days";

export default function AccountActivityPolicy() {
  const {preview,refresh}=usePanelData();
  const {s,fa}=usePanelCopy();
  const [loaded,setLoaded]=useState(false);
  const [days,setDays]=useState("30");
  const [busy,setBusy]=useState(false);
  const [message,setMessage]=useState("");
  const [error,setError]=useState(false);
  useEffect(()=>{
    let active=true;
    const read=async()=>preview ? {days:Number(sessionStorage.getItem(previewKey) ?? 30)} :
      await accountApi("dormancy-status-v1");
    void read().then(result=>{
      if (active && Number.isInteger(result.days) && result.days>=30 && result.days<=180) {
        setDays(String(result.days));setLoaded(true);
      }
    }).catch(()=>{if(active)setError(true);});
    return ()=>{active=false;};
  },[preview]);
  const selected=Number(days);
  return <section className="space-y-3 rounded-2xl border bg-card p-5">
    <h3 className="font-bold">{s("سیاست حساب راکد","Dormant account policy")}</h3>
    <p className="text-sm text-muted-foreground">{s(
      "پیش‌فرض ۳۰ روز است. این تنظیم برای بررسی حساب راکد ثبت می‌شود. تعلیق خودکار هنوز فعال نیست.",
      "The default is 30 days. This sets the threshold for dormancy review. Automatic suspension is currently inactive.")}</p>
    <form className="space-y-2" onSubmit={event=>{
      event.preventDefault();
      if (!loaded || busy || !Number.isInteger(selected) || selected<30 || selected>180) return;
      setBusy(true);setError(false);setMessage("");
      const save=async()=>{
        if (preview) sessionStorage.setItem(previewKey,String(selected));
        else {await accountApi("dormancy-save-v1",{days:selected});await refresh();}
      };
      void save().then(()=>setMessage(preview?s("آستانه در پیش‌نمایش ذخیره شد.","Threshold saved for this preview."):
        s("آستانهٔ حساب راکد ذخیره شد.","Dormancy threshold saved."))).catch(()=>setError(true)).finally(()=>setBusy(false));
    }}>
      <label htmlFor="novinvds-dormancy-days" className="block text-sm font-medium">{s("آستانهٔ بررسی (روز)","Review threshold (days)")}</label>
      <div className="flex flex-wrap gap-2">
        <Input id="novinvds-dormancy-days" className="w-28" dir="ltr" inputMode="numeric"
          disabled={!loaded || busy} value={localizedDigits(days,fa)}
          onChange={event=>setDays(normalizeDigits(event.target.value).replace(/[^0-9]/g,"").slice(0,3))}/>
        <Button type="submit" disabled={!loaded||busy||selected<30||selected>180}>
          {s("ذخیرهٔ آستانه","Save threshold")}
        </Button>
      </div>
      {message&&<p role="status" className="text-sm">{message}</p>}
      {error&&<p role="alert" className="text-sm text-destructive">{s("دسترسی به تنظیم حساب ممکن نشد.","Account policy unavailable.")}</p>}
    </form>
  </section>;
}
