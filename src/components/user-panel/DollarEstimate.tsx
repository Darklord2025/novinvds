import { panelStamp } from "@/lib/panel-date";
import {useDisplayCurrency} from "@/contexts/DisplayCurrencyContext";
import {formatDisplayAmount} from "@/lib/display-currency";
import {usePanelCopy} from "./PanelPrimitives";
export default function DollarEstimate({country,toman,primaryConverted=false}:{country?:string;toman:number;primaryConverted?:boolean}){
 const {rate,asOf,currency,loading,refresh}=useDisplayCurrency(),{fa,s,original}=usePanelCopy();
 if(((!country || country==="ir") && currency!=="USD") || !Number.isFinite(toman) || toman<=0)return null;
 return <div className="text-sm space-y-1 text-muted-foreground" aria-live="polite">
 {rate && asOf ? <>
 <p>{s("نرخ هر دلار","Rate per USD")} · {original(rate)}</p>
 {(!primaryConverted || currency!=="USD") && <p>{s("معادل تقریبی","Estimated equivalent")} · <bdi dir="ltr">{formatDisplayAmount(toman,"USD",rate,fa)}</bdi></p>}
 <time dateTime={asOf}>{panelStamp(new Date(asOf),fa?"fa-IR":"en-GB", "short")}</time>
 </> : loading ? s("در حال دریافت نرخ…","Fetching rate…") : <>{s("نرخ معتبر دلار در دسترس نیست.","A current USD rate is unavailable.")} <button type="button" onClick={refresh}>{s("تلاش مجدد","Retry")}</button></>}</div>
}