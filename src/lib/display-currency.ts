import { localize } from "./billing";
import type { MarketSnapshot } from "../../supabase/functions/_shared/market-data";
export type DisplayCurrency = "TOMAN" | "USD";
export function persianUsd(value:number, approximate=false) {
  const number=localize(displayUsdNumber(value),true).replace(".", "٫").replace(/,/g, "٬");
  return (approximate ? "حدود " : "") + number + " دلار";
}
export function rateMessage(fa:boolean,loading:boolean) {
  return loading ? (fa?"در حال دریافت نرخ…":"Fetching rate…") :
    (fa?"معادل دلاری فعلاً در دسترس نیست":"USD equivalent currently unavailable");
}
export function formatDisplayAmount(toman:number, currency:DisplayCurrency, rate:number|null, fa:boolean) {
  if(!Number.isFinite(toman)) return "—";
  const converted=displayCurrencyValue(toman,currency,rate);
  if(currency==="USD" && (converted===null || !Number.isFinite(converted))) return rateMessage(fa,false);
  if(currency==="USD" && converted!==null && Number.isFinite(converted)) {
    if(fa) return persianUsd(converted,true);
    const amount=localize(displayUsdNumber(Math.abs(converted)),fa);
    return "\u2066"+(converted<0?"-":"")+"$"+amount+"\u2069";
  }
  return localize(toman.toLocaleString("en-US",{maximumFractionDigits:6}),fa)+"\u00a0"+(fa?"تومان":"Toman");
}
export function displayUsdNumber(value: number) {
  return value.toLocaleString(
    "en-US",
    value !== 0 && Math.abs(value) < 0.01
      ? { maximumSignificantDigits: 3 }
      : { minimumFractionDigits: 2, maximumFractionDigits: 2 },
  );
}
export function referenceUsdRate(
  snapshot: MarketSnapshot | null,
  at = Date.now(),
): number | null {
  if (
    !snapshot ||
    !Number.isFinite(snapshot.usdToman) ||
    snapshot.usdToman! <= 0
  )
    return null;
  const received = Date.parse(snapshot.receivedAt),
    source = Date.parse(snapshot.fxAsOf || "");
  if (
    !Number.isFinite(received) ||
    !Number.isFinite(source) ||
    received > at + 60000 ||
    source > at + 60000 ||
    at - received > 180000 ||
    at - source > 48 * 3600000
  )
    return null;
  return snapshot.usdToman!;
}
export function displayCurrencyValue(
  toman: number,
  currency: DisplayCurrency,
  rate: number | null,
) {
  if (!Number.isFinite(toman)) throw Error("Invalid display amount");
  if (currency === "TOMAN") return toman;
  return rate !== null && Number.isFinite(rate) && rate > 0
    ? toman / rate
    : null;
}
