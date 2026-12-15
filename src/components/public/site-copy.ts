import { useLanguage } from "@/contexts/LanguageContext";
import { formatMoney, localize } from "@/lib/billing";
export function useSiteCopy() {
  const { language } = useLanguage(),
    fa = language === "fa";
  return {
    fa,
    s: (f: string, en: string) => (fa ? f.replace(/خارج از ایران/g,"خارج") : en),
    text: (v: readonly string[]) => fa ? v[0].replace(/خارج از ایران/g,"خارج") : v[1],
    n: (v: string | number) => localize(v, fa),
    money: (v: number) => formatMoney(v, "TOMAN", fa),
  };
}
