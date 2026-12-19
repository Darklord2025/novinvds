import { useDisplayCurrency } from "@/contexts/DisplayCurrencyContext";
import type { UnifiedService } from "@/data/userServices";
import { inToman, localize } from "@/lib/billing";
import { displayUsdNumber, formatDisplayAmount } from "@/lib/display-currency";
import { usePanelCopy } from "./PanelPrimitives";

export function serviceDueDate(service: UnifiedService) {
  const due = service.expiry?.trim();
  return !due || (service.billingCycle === "Hourly" && /^(فعال|active)$/i.test(due)) ? "—" : due;
}

// Only the service list and dashboard use this display preference.
export function ServiceCost({ service }: { service: UnifiedService }) {
  const { currency, rate } = useDisplayCurrency();
  const { fa, s } = usePanelCopy();
  const unit: string = service.currency;
  const amount = service.amount;
  const usd = unit === "USD";
  const converted = usd !== (currency === "USD");
  let text: string;
  if (!Number.isFinite(amount) || !["IRR", "TOMAN", "USD"].includes(unit)) {
    text = s("مبلغ ثبت‌شده در دسترس نیست", "Recorded amount unavailable");
  } else if (converted && (!rate || !Number.isFinite(rate) || rate <= 0)) {
    text = currency === "USD"
      ? s("معادل دلاری فعلاً در دسترس نیست", "USD equivalent currently unavailable")
      : s("معادل تومانی فعلاً در دسترس نیست", "Toman equivalent currently unavailable");
  } else if (usd && !converted) {
    text = "$" + localize(displayUsdNumber(amount), fa);
  } else {
    const toman = usd ? amount * rate! : inToman(amount, service.currency);
    text = (converted ? "≈ " : "") + formatDisplayAmount(toman, currency, rate, fa);
  }
  return <bdi data-service-cost={service.id}>{text}</bdi>;
}
