export const invoiceNotes = {
  due: ["برای پرداخت، از بخش فاکتورهای پنل اقدام کنید. در صورت مغایرت، شمارهٔ صورتحساب را به امور مالی اعلام کنید.",
    "Pay from Invoices in your client area. If anything looks wrong, give Billing the invoice number."],
  paid: ["برای تطبیق پرداخت، شمارهٔ صورتحساب و شناسهٔ پیگیری ثبت‌شده را در مکاتبه با امور مالی درج کنید.",
    "When asking Billing to reconcile a payment, include the invoice number and recorded transaction reference."],
  cancelled: ["این سند لغو شده و قابل پرداخت نیست. برای پیگیری، شمارهٔ صورتحساب را به امور مالی اعلام کنید.",
    "This invoice is cancelled and cannot be paid. Quote its number when contacting Billing."],
  official: ["مشخصات خریدار در زمان صدور ثبت شده است. درخواست بررسی سند از طریق امور مالی پیگیری می‌شود.",
    "Buyer details were recorded at issuance. Contact Billing to request a document review."],
} as const;
export const invoicePaymentNotes: Record<string, readonly [string,string]> = {
  online: ["پرداخت آنلاین تأییدشده توسط درگاه.", "Online payment confirmed by the gateway."],
  card: ["واریز ثبت‌شده و تطبیق‌داده‌شده با صورتحساب.", "Account deposit reconciled to this invoice."],
  card2card: ["انتقال کارت‌به‌کارت تأیید و به فاکتور تخصیص داده شد.", "Verified card-to-card transfer allocated to this invoice."],
  transfer: ["انتقال بانکی با صورتحساب تطبیق داده شد.", "Bank transfer reconciled to this invoice."],
  wallet: ["مبلغ از اعتبار کیف پول حساب کسر شد.", "This amount was deducted from the account wallet."],
  crypto: ["مبلغ تأییدشده به معادل تومان ثبت شده است.", "The verified amount is recorded in Toman."],
  perfectmoney: ["پرداخت ارزی تأییدشده با معادل تومان ثبت شد.", "The verified foreign payment is recorded in Toman."],
};
