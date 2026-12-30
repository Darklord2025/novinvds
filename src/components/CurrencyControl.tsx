import {useDisplayCurrency} from "@/contexts/DisplayCurrencyContext";
import {useLanguage} from "@/contexts/LanguageContext";
import {Popover,PopoverContent,PopoverTrigger} from "@/components/ui/popover";
import {RefreshCw,Info,Loader2,AlertCircle} from "lucide-react";
export default function CurrencyControl({detailed=false}:{detailed?:boolean}){
  const {currency,setCurrency,rate,asOf,error,refresh,loading,sync}=useDisplayCurrency();
  const fa=useLanguage().language==="fa",s=(a:string,b:string)=>fa?a:b;
  const title=s("واحد نمایش قیمت‌ها","Price display currency");
  const status=rate?s("نرخ معتبر","Current rate"):loading?s("دریافت نرخ","Fetching rate"):error?s("ارتباط با منبع نرخ برقرار نشد","Rate source unavailable"):s("نرخ منقضی یا نامعتبر","Expired or invalid rate");
  const settlement=s("نرخ نمایشی است. مبلغ تسویه، سند صادرشده و قیمت خدمات ایران ثابت می‌ماند.","Estimates only. Settlement, issued documents and Iranian service prices stay unchanged.");
  if(detailed)return <section data-settings-rate dir={fa?"rtl":"ltr"} className="rounded-xl border border-blue-500/20 bg-blue-500/5 p-4 space-y-2 text-sm">
    <strong role="status">{status}</strong>
    {fa && <>
      {rate && <p className="text-base">۱ دلار ≈ {rate.toLocaleString("fa-IR")} تومان</p>}
      {asOf && Number.isFinite(Date.parse(asOf)) && <time className="block" dateTime={asOf}>زمان نرخ · {new Date(asOf).toLocaleString("fa-IR")}</time>}
      <button type="button" className="inline-flex items-center gap-2 text-primary text-base" disabled={loading} onClick={refresh}><RefreshCw size={16}/>تازه‌سازی نرخ</button>
    </>}
    <p className="font-semibold text-base">{fa?"نرخ فقط برای نمایش است؛ مبلغ تسویهٔ فاکتور صادرشده تغییر نمی‌کند.":settlement}</p>
  </section>;
  const info=<div className="space-y-2 text-xs leading-6">
    <strong role="status">{status}</strong>
    {rate?<p>{fa?"۱ دلار":"1 USD"} ≈ {rate.toLocaleString(fa?"fa-IR":"en-US")} {s("تومان","Toman")}</p>:<p>{status}</p>}
    {asOf && Number.isFinite(Date.parse(asOf)) && <time className="block" dateTime={asOf}>{s("زمان نرخ","Rate time")} · {new Date(asOf).toLocaleString(fa?"fa-IR":"en-GB")}</time>}
    <p>{settlement}</p>
    {sync==="unavailable" && <p>{s("همگام‌سازی در دسترس نیست. انتخاب در همین مرورگر ذخیره می‌شود.","Account sync unavailable. Preference applies to this browser.")}</p>}
    {sync==="saved" && <p>{s("با حساب همگام شد","Synced with your account")}</p>}
    <button type="button" className="inline-flex items-center gap-2 text-primary" disabled={loading} onClick={refresh}><RefreshCw size={13}/>{s("تازه‌سازی نرخ","Refresh rate")}</button>
  </div>;
  return <div dir={fa?"rtl":"ltr"} className="flex items-center shrink-0">
    <label className="block">
      <select aria-label={title} value={currency} onChange={e=>setCurrency(e.target.value==="USD"?"USD":"TOMAN")}
        className="h-9 max-w-[110px] rounded-lg border bg-background px-2 text-xs font-semibold">
        <option value="TOMAN">{s("تومان","Toman")}</option><option value="USD">{s("دلار ≈","USD ≈")}</option>
      </select>
    </label>
    {currency!=="USD" ? <span aria-hidden className="p-1 invisible"><Info size={14}/></span> : <Popover>
      <PopoverTrigger asChild><button type="button" className={"p-1 text-xs "+(rate?"text-muted-foreground":"text-amber-600 dark:text-amber-300")} aria-label={status} title={status}>
        {rate?<Info size={14}/>:loading?<Loader2 size={14} className="motion-safe:animate-spin"/>:<AlertCircle size={14}/>}
      </button></PopoverTrigger>
      <PopoverContent dir={fa?"rtl":"ltr"} collisionPadding={10}>{info}</PopoverContent>
    </Popover>}
  </div>;
}