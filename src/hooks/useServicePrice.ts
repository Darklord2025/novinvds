import { useDisplayCurrency } from "@/contexts/DisplayCurrencyContext";
import { useLanguage } from "@/contexts/LanguageContext";
import { locationCountries } from "@/data/publicGeography";
import { formatMoney, localize } from "@/lib/billing";
import { displayUsdNumber } from "@/lib/display-currency";

// Only the service catalogue opts into FX. Settlement, debt and history never do.
export function useServicePrice() {
  const display = useDisplayCurrency();
  const fa = useLanguage().language === "fa";
  return (toman: number, country: string | undefined) => {
    const price = formatMoney(toman, "TOMAN", fa);
    const code = typeof country === "string" ? country.trim().toLowerCase() : "";
    if (
      display.currency !== "USD" || toman <= 0 || code === "ir" ||
      !locationCountries.some((item) => item.id === code)
    ) return price;
    const estimate = display.value(toman);
    if (estimate === null) return price;
    return price + " · \u2066≈ " + localize(displayUsdNumber(estimate), fa) + " USD\u2069";
  };
}
