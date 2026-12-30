import { formatMoney, localize } from "./billing";
import type { CommissionReceipt } from "../../supabase/functions/_shared/commission-contract";

export function commissionDate(at: string, fa: boolean) {
  return new Intl.DateTimeFormat(fa ? "fa-IR" : "en-GB", {
    dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Tehran",
  }).format(new Date(at));
}
export function commissionReceiptFields(receipt: CommissionReceipt, fa: boolean, displayMoney?:(value:number)=>string): [string,string][] {
  const money = displayMoney ?? ((amount: number) => formatMoney(amount,"TOMAN",fa));
  return [
    [fa ? "شماره پیگیری انتقال" : "Transfer tracking number",localize(receipt.trackingNumber,fa)],
    [fa ? "تاریخ و ساعت انتقال" : "Transfer date and time",commissionDate(receipt.at,fa)],
    [fa ? "مبلغ انتقال" : "Transfer amount",money(receipt.grossToman)],
    [fa ? "کارمزد انتقال" : "Transfer fee",money(receipt.feeToman)],
    [fa ? "مبلغ نهایی اعتبار" : "Net account credit",money(receipt.netToman)],
    [fa ? "کیف پول مبدأ" : "Source wallet",fa ? "کیف پول پورسانت" : "Commission wallet"],
    [fa ? "کیف پول مقصد" : "Destination wallet",fa ? "کیف پول اعتبار" : "Credit wallet"],
    [fa ? "آخرین وضعیت تراکنش" : "Latest transaction status",fa ? "انجام شده" : "Completed"],
  ];
}
export function commissionTicketTemplate(receipt: CommissionReceipt, fa: boolean) {
  return [
    fa ? "با سلام" : "Hello",
    fa ? "درخواست بررسی وضعیت انتقال پورسانت به کیف پول اعتبار حساب خود را دارم."
      : "Please review the status of the commission transfer to my credit wallet.",
    ...commissionReceiptFields(receipt,fa).map(([label,value]) => label + ": " + value),
    fa ? "شرح مشکل:\n" : "Issue details:\n",
    fa ? "با تشکر" : "Thank you",
  ].join("\n\n");
}
