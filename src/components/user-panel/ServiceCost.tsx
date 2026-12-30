import { panelDate, panelDateInput } from "@/lib/panel-date";
import { normalizeDigits } from "@/lib/localized-number";
import { useDisplayCurrency } from "@/contexts/DisplayCurrencyContext";
import type { UnifiedService } from "@/data/userServices";
import { inToman, localize } from "@/lib/billing";
import { rateMessage, displayUsdNumber, formatDisplayAmount, persianUsd } from "@/lib/display-currency";
import { usePanelCopy } from "./PanelPrimitives";

// Legacy services use Solar Hijri dates, hosting uses Gregorian ISO dates.
export function serviceDateLabel(value:string|undefined,fa:boolean){
  const raw=normalizeDigits(value??"").trim();
  const match=/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})$/.exec(raw);
  if(!match)return /^\d{4}-\d{2}-\d{2}T.*(?:Z|[+-]\d{2}:\d{2})$/.test(raw)?panelDate(raw,fa):"—";
  const [,year,month,day]=match;
  const iso=panelDateInput([year,month.padStart(2,"0"),day.padStart(2,"0")].join("-"),Number(year)<1700);
  return iso?panelDate(iso,fa):"—";
}
export function serviceDueDate(service:UnifiedService,fa:boolean){
  return service.billingCycle==="Hourly"?"—":serviceDateLabel(service.expiry,fa);
}

// Only the service list and dashboard use this display preference.
export function ServiceCost({ service }: { service: UnifiedService }) {
  const { currency, rate, loading } = useDisplayCurrency();
  const { fa, s } = usePanelCopy();
  const unit: string = service.currency;
  const amount = service.amount;
  const usd = unit === "USD";
  const converted = usd !== (currency === "USD");
  let text: string;
  if (!Number.isFinite(amount) || !["IRR", "TOMAN", "USD"].includes(unit)) {
    text = s("مبلغ ثبت‌شده در دسترس نیست", "Recorded amount unavailable");
  } else if (converted && (!rate || !Number.isFinite(rate) || rate <= 0)) {
    text = loading || currency === "USD"
      ? rateMessage(fa,loading)
      : s("معادل تومانی فعلاً در دسترس نیست", "Toman equivalent currently unavailable");
  } else if (usd && !converted) {
    text = fa ? persianUsd(amount) : "$" + localize(displayUsdNumber(amount), fa);
  } else {
    const toman = usd ? amount * rate! : inToman(amount, service.currency);
    text = (converted && !(fa && currency==="USD") ? "≈ " : "") + formatDisplayAmount(toman, currency, rate, fa);
  }
  const dot = !fa && currency==="USD" && text.includes("$") ? text.indexOf(".") : -1;
  return <bdi data-service-cost={service.id} data-fit-cost={(currency === "TOMAN" && /[0-9۰-۹]/.test(text)) || (fa && currency==="USD" && text.includes("دلار")) || undefined}>{dot>0 ? <><span className="usd-whole">{text.slice(0,dot)}</span>{text.slice(dot)}</> : text}</bdi>;
}

export function servicePeriod(cycle: UnifiedService["billingCycle"], label:string, persianDollar:boolean) {
  if(persianDollar && cycle==="Monthly") return " / ماه";
  if(persianDollar && cycle==="Hourly") return " / ساعت";
  return " / "+label;
}
