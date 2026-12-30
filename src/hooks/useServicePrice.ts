import type { CartItem } from "@/contexts/CartContext";
import { useDisplayCurrency } from "@/contexts/DisplayCurrencyContext";
import { useLanguage } from "@/contexts/LanguageContext";
import { locationCountries } from "@/data/publicGeography";
import { locations, vpsLocationCountry } from "@/data/vpsCatalog";
import { formatMoney } from "@/lib/billing";
import { formatDisplayAmount } from "@/lib/display-currency";

function knownCountry(value: unknown) {
  const code=typeof value==="string"?value.trim().toLowerCase():"";
  return locationCountries.some(c=>c.id===code)?code:undefined;
}

export function lineCountry({type,meta}:CartItem) {
  if(!meta || !["vps","hosting","dedicated"].includes(type))return;
  const site=meta.location || meta.datacenterId;
  const code=knownCountry(meta.country);
  const fromSite=type==="vps" && locations.some(l=>l.id===site) ? knownCountry(vpsLocationCountry(site)) : undefined;
  if(meta.country && (!code || (fromSite && code!==fromSite)))return;
  return fromSite || code;
}

// Never convert a mixed domestic/foreign order or a line with unknown geography.
export function foreignCart(items:CartItem[]) {
  return items.length>0 && items.every(i=>{const c=lineCountry(i);return c && c!=="ir"});
}

// Presentation only. Accounting and settlement continue to use original amounts.
export function useServicePrice() {
  const {currency,rate,loading}=useDisplayCurrency();
  const fa=useLanguage().language==="fa";
  return (toman:number,country:string|undefined,hasRateDetail=false)=>{
    const price=formatMoney(toman,"TOMAN",fa);
    const code=knownCountry(country);
    if((code==="ir" && currency==="TOMAN") || !Number.isFinite(toman))return price;
    if(!code && currency==="TOMAN")return price;
    if(!rate && currency==="USD")return loading?(fa?"در حال دریافت نرخ…":"Fetching rate…"):(fa?"معادل دلاری فعلاً در دسترس نیست":"USD equivalent currently unavailable");
    if(!rate)return price;
    const usd=formatDisplayAmount(toman,"USD",rate,fa);
    if(currency==="USD")return usd+" · "+price;
    return hasRateDetail?price:price+" · "+usd;
  };
}
