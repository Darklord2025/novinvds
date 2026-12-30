import PaymentMark from "./PaymentMark";
import { useId } from "react";
import { paymentMethods, type InvoicePaymentMethod } from "@/data/paymentMethods";
import { Wallet } from "lucide-react";
import { useLanguage } from "@/contexts/LanguageContext";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Label } from "@/components/ui/label";

type Props = {
  value: InvoicePaymentMethod;
  onChange: (value: InvoicePaymentMethod) => void;
  includeWallet?: boolean;
  cryptoEnabled?: boolean;
  checkoutConfigured?: boolean;
  preview?: boolean;
};

export default function PaymentOptions({ value, onChange, includeWallet = false, cryptoEnabled = false, checkoutConfigured = false, preview = false }:Props) {
  const fa = useLanguage().language === "fa";
  const dir = fa ? "rtl" : "ltr";
  const heading = useId();
  const choices = includeWallet
    ? [{ id: "wallet", fa: "کیف پول", en: "Wallet", icon: Wallet }, ...paymentMethods]
    : paymentMethods;
  const hints:Record<string,string> = {
    wallet:fa?"پرداخت از اعتبار حساب":"Use your account balance",
    card:fa?"واریز به شماره حساب مقصد":"Deposit to the destination account",
    card2card:fa?"انتقال از کارت به نام خودتان":"Transfer from a card in your name",
    transfer:fa?"انتقال با مشخصات بانکی مقصد":"Use the beneficiary’s bank details",
    crypto:fa?"تتر روی شبکه ترون (TRC20)":"USDT on TRON (TRC20)",
  };
  return <section className="space-y-3" dir={dir}>
    <h2 className="font-bold" id={heading}>{fa?"روش پرداخت":"Payment method"}</h2>
    {preview && <p className="text-sm text-muted-foreground">{fa?"این روش‌ها برای بررسی نمونه‌اند. پرداخت واقعی انجام نمی‌شود.":"Preview only. No payments will be made."}</p>}
    <RadioGroup dir={dir} aria-labelledby={heading} value={(value==="crypto" ? cryptoEnabled : preview||checkoutConfigured) ? value : ""}
      onValueChange={v => onChange(v as InvoicePaymentMethod)} className="grid grid-cols-1 sm:grid-cols-2 gap-2">
      {choices.map(m => {
        const disabled=m.id==="crypto"?!cryptoEnabled:!preview&&!checkoutConfigured;
        const id=heading+"-"+m.id;
        return <Label key={m.id} htmlFor={id} dir={dir}
          className={"grid grid-cols-[auto_auto_minmax(0,1fr)] items-center gap-3 border rounded-xl p-3 min-w-0 text-start focus-within:ring-2 focus-within:ring-ring "+
            (disabled?"cursor-not-allowed bg-muted/50 text-muted-foreground":value===m.id?"cursor-pointer border-primary bg-primary/10":"cursor-pointer hover:bg-muted/50")}>
          <RadioGroupItem id={id} value={m.id} disabled={disabled} aria-labelledby={id+"-title"} aria-describedby={id+"-hint"}/>
          <PaymentMark method={m.id}/>
          <span className="space-y-1 leading-5">
            <span id={id+"-title"}>{fa?m.fa:m.en}</span>
            <small id={id+"-hint"} className="block text-xs font-normal text-muted-foreground">
              {hints[m.id]}{disabled && (fa?" · غیرفعال":" · Unavailable")}
            </small>
          </span>
        </Label>;
      })}
    </RadioGroup>
    {!preview&&!checkoutConfigured&&<p role="status" className="text-sm text-muted-foreground">{fa?"اتصال پرداخت فاکتور در دسترس نیست.":"Invoice checkout is unavailable."}</p>}
    {!cryptoEnabled && <p className="text-sm text-muted-foreground" role="status">{fa?"دریافت تتر روی شبکه ترون فعلاً در دسترس نیست.":"USDT receiving on TRON is currently unavailable."}</p>}
  </section>;
}
