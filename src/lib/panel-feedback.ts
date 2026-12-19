import { serverProperties } from "../../supabase/functions/_shared/server-properties";
import type { Severity } from "@/components/ui/panel-notice";

// Only interactive requests. Polls, background reads and previews stay silent.
const interactive = new Set([
  "reactivation-review-v1","debt-pay-v1","recovery-cancel-continuation-v1","hourly-invoice-v1",
  "server-properties-save-v1","device-console-v1","device-quote-v1","recovery-quote-v1",
  "device-confirm-v1","ip-confirm-v1","recovery-confirm-v1","ssh-key-save-v1","ssh-key-delete-v1",
  "calendar-create-v1","calendar-complete-v1","loyalty-claim","commission-transfer-create-v1",
  "profile","preferences","ticket-create","ticket-survey","ticket-close","ticket-reply",
  "account-conversion","representative-change","reward-claim","discount-preview",
  "affiliate-campaign-save-v1","tron-review-ticket-v1","tron-intent-open-v1",
  "wallet-funding-gateway-v1","wallet-funding-resume-v1","wallet-funding-open-v1",
  "wallet-funding-cancel-v1","wallet-funding-receipt-v1","finance-review-bank-v1",
  "finance-reconcile-bank-v1","withdraw","official-invoice","renewal","deposit-quote",
  "deposit","invoice-pay","domain-auto-renew","domain-request","hosting-trial-request","cart-invoice",
]);
export function shouldNotify(name:string, payload:Record<string,unknown>) {
  return interactive.has(name) || (name==="hosting-access-v1" && !!payload.feature);
}
export function eventFeedback(name:string, response:unknown, fa:boolean):[Severity,string] {
  const s=(a:string,b:string)=>fa?a:b;
  const r=response && typeof response==="object" ? response as Record<string,unknown> : {};
  const receipt=r.receipt && typeof r.receipt==="object" ? r.receipt as Record<string,unknown> : {};
  const status=String(r.status??r.state??receipt.status??"").toLowerCase().replace(/_/g,"-");
  if (r.ok===false || r.error || ["failed","rejected","expired","error","declined"].includes(status))
    return ["error",s("درخواست انجام نشد","Request was not completed")];
  if(["cancelled","canceled","disabled"].includes(status))return ["cancelled",s("درخواست لغو شد","Request cancelled")];
  if(["awaiting-funds","insufficient-funds"].includes(status))
    return ["warning",s("موجودی کافی نیست. وضعیت درخواست را بررسی کنید.","Insufficient funds. Check the request status.")];
  if(["review-required","requote","profile-required","awaiting-payment"].includes(status))
    return ["warning",s("درخواست نیاز به پیگیری دارد","Request needs attention")];
  if(["processing","provider-pending","pending","queued"].includes(status))
    return ["processing",s("در انتظار نتیجهٔ درخواست","Awaiting request outcome")];
  if(status==="receipt-submitted")
    return ["info",s("رسید برای بررسی ثبت شد. پرداخت هنوز تأیید نشده است.","Receipt submitted for review. Payment is unconfirmed.")];
  if(name==="device-console-v1" || name==="hosting-access-v1" || (name.startsWith("ssh-key-") && r.ok===true))
    return ["security",s("پاسخ درخواست امنیتی دریافت شد","Security request response received")];
  if(name==="server-properties-save-v1") {
    try {
      serverProperties(r.properties);
      return ["success",s("مشخصات پنل ذخیره شد","Panel properties saved")];
    } catch { return ["error",s("ذخیرهٔ مشخصات تأیید نشد","Save could not be confirmed")]; }
  }
  if(name==="cart-invoice" && r.invoiceId)
    return ["info",s("پیش‌فاکتور ثبت شد","Proforma created")];
  if(r.checkoutUrl)
    return ["info",s("درگاه آماده است. پرداخت هنوز تأیید نشده است.","Checkout ready. Payment is unconfirmed.")];
  if(name==="debt-pay-v1" && status==="payment-recorded")
    return ["info",s("پرداخت ثبت شد. ماندهٔ بدهی را بررسی کنید.","Payment recorded. Check the remaining debt.")];
  if(status==="completed"||status==="settled"||
      (r.ok===true && ["profile","preferences","ticket-close","ticket-reply","ticket-survey"].includes(name)) ||
      (name==="calendar-complete-v1" && r.complete===true))
    return ["success",s("انجام عملیات تأیید شد","Completion confirmed")];
  return ["info",s("پاسخ دریافت شد. وضعیت را در صفحه بررسی کنید.","Response received. Check the status on this page.")];
}
