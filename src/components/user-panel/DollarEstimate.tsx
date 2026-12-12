import {useMarketRates} from "@/hooks/useMarketRates";
import {displayUsdNumber,referenceUsdRate} from "@/lib/display-currency";
import {usePanelCopy} from "./PanelPrimitives";
export default function DollarEstimate({country,toman}:{country?:string;toman:number}){
  if (!country || country==="ir" || !Number.isSafeInteger(toman) || toman<=0) return null;
  return <Rate toman={toman}/>;
}
function Rate({toman}:{toman:number}){
 const {rates,stale}=useMarketRates(),{fa,s,rawMoney,n}=usePanelCopy();
 const rate=!stale && referenceUsdRate(rates);
 return <div className="text-sm space-y-1 text-muted-foreground" aria-live="polite">
 {rate && rates?.fxAsOf ? <>
 <p>{s("نرخ هر دلار","Rate per USD")} · {rawMoney(rate)}</p>
 <p>{s("معادل تقریبی","Estimated equivalent")} · <bdi dir="ltr">{n(displayUsdNumber(toman/rate))} USD</bdi></p>
 <time dateTime={rates.fxAsOf}>{new Date(rates.fxAsOf).toLocaleString(fa?"fa-IR":"en-GB",{dateStyle:"medium",timeStyle:"short"})}</time>
 </> : s("نرخ معتبر دلار در دسترس نیست.","A current USD rate is unavailable.")}</div>
}