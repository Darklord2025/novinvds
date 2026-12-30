import { panelStamp } from "@/lib/panel-date";
import { useState } from "react";
import { usePanelData } from "@/contexts/PanelDataContext";
import { useDisplayCurrency } from "@/contexts/DisplayCurrencyContext";
import { Popover, PopoverTrigger, PopoverContent } from "@/components/ui/popover";
import { usePanelCopy } from "./PanelPrimitives";

type Build = {branch:string;sha:string;builtAt:string;dirty:boolean;environment:string;version:string};
export default function DevelopmentVersion(){
  const {s,fa}=usePanelCopy();
  const {preview,ready,error,data}=usePanelData();
  const {rate,loading}=useDisplayCurrency();
  const [build,setBuild]=useState<Build|null>();
  const sample="testFixture" in data && data.testFixture;
  const mode=preview?"DEMO":sample?"MOCK":error?"OFFLINE":ready?"LIVE":"…";
  const backend=preview||sample?s("داده آزمایشی","Test data"):error?s("قطع","Unavailable"):ready?s("متصل","Connected"):"…";
  async function load(open:boolean){
    if(!open)return;
    setBuild(undefined);
    try{
      const response=await fetch("/__novin_version",{cache:"no-store"});
      setBuild(response.ok?await response.json():null);
    }catch{setBuild(null)}
  }
  return <Popover onOpenChange={load}>
    <PopoverTrigger className="shrink-0 hover:underline text-foreground" dir="ltr">DEV · {mode}</PopoverTrigger>
    <PopoverContent dir={fa?"rtl":"ltr"} collisionPadding={12} className="max-w-[90vw] text-xs space-y-2 break-all">
      <strong>NovinVDS · {mode}</strong>
      {build ? <>
        <p dir="ltr">{build.environment} · v{build.version} · {location.port}</p>
        <p dir="ltr">{build.branch}</p>
        <p dir="ltr" className="select-all font-mono">{build.sha}</p>
        {build.dirty && <p className="text-amber-700 dark:text-amber-300">{s("تغییرات محلی ثبت‌نشده","Uncommitted local changes")}</p>}
        <p>{s("شروع نسخه توسعه","Dev build started")} · {panelStamp(new Date(build.builtAt),fa?"fa-IR":"en")}</p>
      </> : build===null?s("اطلاعات نسخه در دسترس نیست","Build details unavailable"):"…"}
      <p>{s("ارتباط با سرور","Backend")} · {backend}</p>
      <p>{s("نرخ ارز","FX rate")} · {loading?"…":rate?s("معتبر","Valid"):s("در دسترس نیست","Unavailable")}</p>
    </PopoverContent>
  </Popover>;
}
