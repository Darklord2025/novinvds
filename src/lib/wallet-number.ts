import { localizedDigits, normalizeDigits } from "./localized-number";

export function walletNumberText(value: string | number, fa: boolean) {
  const localized=localizedDigits(value,fa);
  return fa ? localized.replace(/,/g,"٬").replace(/\./g,"٫") : localized;
}

export function walletAmount(value: string, currency: string) {
  const clean = normalizeDigits(value).trim();
  if (!/^(?:\d+|\d{1,3}(?:,\d{3})+)(?:\.\d+)?$/.test(clean)) return 0;
  const amount=Number(clean.replace(/,/g,""));
  if (!Number.isFinite(amount) || amount<=0) return 0;
  if (currency==="TOMAN" && !Number.isSafeInteger(amount)) return 0;
  if (currency==="IRR" && !Number.isSafeInteger(amount/10)) return 0;
  return amount;
}
