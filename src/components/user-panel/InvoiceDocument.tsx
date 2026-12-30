import React from "react";
import { useLanguage } from "@/contexts/LanguageContext";
import {
  InvoiceData,
  invoiceTotals,
  localize,
  inToman,
  statusLabels,
} from "@/lib/billing";
import BrandLogo from "@/components/BrandLogo";
import { panelDate } from "@/lib/panel-date";
import { invoiceNotes, invoicePaymentNotes } from "@/data/invoiceNotes";
import { findVpsApp } from "../../../supabase/functions/_shared/vps-app-catalog";
import { historicalPaymentNames, paymentMethods } from "@/data/paymentMethods";
export type InvoiceDocumentData = InvoiceData;
export const InvoiceDocument: React.FC<{
  invoice: InvoiceData;
  id?: string;
  displayMoney?: (toman:number)=>string;
  displayCurrency?: "USD"|"TOMAN";
  language?: "fa" | "en";
}> = ({ invoice, id, language: override, displayMoney, displayCurrency }) => {
  const { language } = useLanguage();
  const fa = (override ?? language) === "fa",
    s = (f: string, e: string) => (fa ? f : e),
    n = (v: string | number) => localize(v, fa),
    money = (v: number) => displayMoney ? <bdi className="invoice-money">{displayMoney(inToman(v,invoice.currency))}</bdi> : (
      <span className="invoice-money">
        <bdi dir="ltr">
          {n(
            inToman(v, invoice.currency).toLocaleString("en-US", {
              maximumFractionDigits: 1,
            }),
          )}
        </bdi>
        <small>{s("تومان", "Toman")}</small>
      </span>
    );
  const { subtotal, total } = invoiceTotals(invoice),
    buyer = invoice.buyer,
    company = buyer?.kind === "company",
    paid = invoice.status === "Paid";
  const copyIndex = fa ? 0 : 1;
  const note = invoiceNotes[invoice.status === "Cancelled" ? "cancelled" : paid ? "paid" : "due"][copyIndex];
  const discounts = invoice.discountDetails || [];
  const title =
    invoice.status === "Cancelled"
      ? s("صورتحساب لغوشده", "Cancelled invoice")
      : invoice.officialDraft
        ? s("پیش‌نویس فاکتور رسمی", "Official invoice draft")
      : invoice.officialNumber
        ? s("فاکتور رسمی", "Official invoice")
        : invoice.proforma || !paid
          ? s(
              company ? "پیش‌فاکتور رسمی حقوقی" : "پیش‌فاکتور خدمات",
              company ? "Company proforma invoice" : "Service proforma",
            )
          : s(
              company ? "صورتحساب حقوقی" : "صورتحساب خدمات",
              company ? "Company invoice" : "Service invoice",
            );
  return (
    <article
      id={id}
      className="invoice-document invoice-v2"
      dir={fa ? "rtl" : "ltr"}
    >
      <header className="invoice-heading">
        <div>
          <BrandLogo className={invoice.proforma || !paid ? "nv-proforma-logo" : ""}/>
          <p>
            {s(
              "راهکارهای میزبانی و زیرساخت ابری",
              "Cloud infrastructure and hosting",
            )}
          </p>
        </div>
        <div className="invoice-heading-meta">
          <h2>{title}</h2>
          <span className={"invoice-state " + (paid ? "is-paid" : "")}>
            {statusLabels[invoice.status][fa ? 0 : 1]}
          </span>
          <small className="invoice-reference" dir="ltr">
            {n(invoice.id)}
          </small>
        </div>
      </header>
      {invoice.demo && (
        <p className="invoice-demo">
          {s(
            "پیش‌نمایش نمونه؛ این سند، تایید پرداخت یا سند رسمی مالیاتی نیست.",
            "Sample preview; this is not a payment confirmation or an issued tax document.",
          )}
        </p>
      )}
      {invoice.officialDraft && <p className="invoice-demo">{s(
        "پیش‌نویس؛ شماره و تأیید نهایی ندارد و سند رسمی مالیاتی نیست.",
        "Draft only. This document has no final verification or official tax status.")}</p>}
      <section className="invoice-parties">
        <div>
          <span className="invoice-label">{s("فروشنده", "Seller")}</span>
          <strong>{invoice.seller?.company || s("نوین وی‌دی‌اس", "NovinVDS")}</strong>
          {invoice.seller && <div>
            <p>{s("شناسه ملی", "Company ID")}: <bdi>{n(invoice.seller.nationalId)}</bdi></p>
            <p>{s("شماره ثبت", "Registration number")}: <bdi>{n(invoice.seller.registrationNumber)}</bdi></p>
            <p>{s("کد اقتصادی", "Economic code")}: <bdi>{n(invoice.seller.economicCode)}</bdi></p>
            <p>{invoice.seller.address} · <bdi>{n(invoice.seller.postalCode)}</bdi></p>
            <p><bdi dir="ltr">{n(invoice.seller.phone)}</bdi> · <bdi dir="ltr">{invoice.seller.email}</bdi></p>
          </div>}
          <p>
            {s(
              "خدمات میزبانی و زیرساخت",
              "Hosting and infrastructure services",
            )}
          </p>
        </div>
        <div>
          <span className="invoice-label">{s("خریدار", "Buyer")}</span>
          <strong>
            {company
              ? buyer.company
              : buyer?.name ||
                invoice.customer ||
                s("اطلاعات خریدار ارائه نشده", "Buyer details not provided")}
          </strong>
          {company && buyer?.name && (
            <p>
              {s("نماینده خریدار", "Buyer contact")}: {buyer.name}
            </p>
          )}
          {buyer?.nationalId && (
            <p>
              {s(
                company ? "شناسه ملی" : "کد ملی",
                company ? "Company ID" : "National ID",
              )}
              : {n(buyer.nationalId)}
            </p>
          )}
          {buyer?.economicCode && (
            <p>
              {s("کد اقتصادی", "Economic code")}: {n(buyer.economicCode)}
            </p>
          )}
          {company && buyer?.registrationNumber && (
            <p>
              {s("شماره ثبت", "Registration number")}:{" "}
              {n(buyer.registrationNumber)}
            </p>
          )}
          {buyer?.address && (
            <p>
              {s("نشانی", "Address")}: {n(buyer.address)}
            </p>
          )}
          {buyer?.postalCode && <p>{s("کد پستی", "Postal code")}: <bdi>{n(buyer.postalCode)}</bdi></p>}
          {buyer?.phone && <p>{s("شماره تماس", "Phone")}: <bdi dir="ltr">{n(buyer.phone)}</bdi></p>}
          {buyer?.email && <p>{s("ایمیل", "Email")}: <bdi dir="ltr">{buyer.email}</bdi></p>}
        </div>
      </section>
      <dl className="invoice-metadata">
        <div>
          <dt>{s("شماره صورتحساب", "Invoice number")}</dt>
          <dd dir="ltr">{n(invoice.id)}</dd>
        </div>
        <div>
          <dt>{s("تاریخ صدور", "Issue date")}</dt>
          <dd>
            {n(
              /^\d{4}-\d{2}-\d{2}/.test(invoice.issueDate)
                ? panelDate(invoice.issueDate, fa)
                : invoice.issueDate,
            )}
          </dd>
        </div>
        <div>
          <dt>{s("سررسید", "Due date")}</dt>
          <dd>{displayMoney && invoice.dueDate ? <bdi dir="ltr">{panelDate(invoice.dueDate,fa)}</bdi> : n(invoice.dueDate || s("تعیین نشده", "Not assigned"))}</dd>
        </div>
        <div>
          <dt>{s("واحد مبلغ", "Currency")}</dt>
          <dd>{displayCurrency==="USD"?s("دلار","USD"):s("تومان", "Toman")}</dd>
        </div>
      </dl>
      <section className="invoice-lines">
        <div className="invoice-line invoice-column-labels">
          <span>{s("شرح خدمات", "Description")}</span>
          <span>{s("تعداد", "Qty")}</span>
          <span>{s("مبلغ واحد", "Unit price")}</span>
          <span>{s("مبلغ کل", "Line total")}</span>
        </div>
        {invoice.items.map((item, i) => (
          <div key={i} className="invoice-line">
            <div>
              <strong>{n(item.name)}</strong>
              {item.description && <p>{n(item.description)}</p>}
              {item.period && <small>{n(item.period)}</small>}
            </div>
            <span>{n(item.quantity)}</span>
            <span>{money(item.price)}</span>
            <strong>{money(item.price * item.quantity)}</strong>
          </div>
        ))}
      </section>
      {paid && (
        <section className="invoice-payments">
          <strong className="invoice-label">{invoice.demo
            ? s("سوابق پرداخت نمونه", "Sample payment history") : s("سوابق پرداخت", "Payment history")}</strong>
          {!!invoice.payments?.length ? invoice.payments.map((payment, index) => {
            const method = paymentMethods.find((item) => item.id === payment.method);
            const name = method ? s(method.fa, method.en)
              : payment.method === "wallet" ? s("کیف پول", "Wallet")
              : payment.method === "online" ? s("درگاه آنلاین", "Online gateway")
              : historicalPaymentNames[payment.method ?? ""] ?? s("روش پرداخت ثبت نشده", "Payment method not recorded");
            return <div key={index} className="invoice-payment-row">
              <p><strong>{name}</strong> · {n(panelDate(payment.paidAt, fa))} · {money(invoice.currency === "IRR" ? payment.amountToman * 10 : payment.amountToman)}</p>
              {payment.reference && <p>{s("شناسه پیگیری", "Reference")}: <bdi dir="ltr">{n(payment.reference)}</bdi></p>}
              {!invoice.demo && payment.method && invoicePaymentNotes[payment.method] && <p>{invoicePaymentNotes[payment.method][copyIndex]}</p>}
            </div>;
          }) : <p>{s("جزئیات تأییدشدهٔ تراکنش برای این سند ثبت نشده است.", "Verified transaction details are unavailable for this document.")}</p>}
        </section>
      )}
      {!!invoice.softwareSelections?.length && <section className="invoice-payments">
        <strong className="invoice-label">{s("نرم‌افزارِ تأییدشده در استعلام","Software confirmed in quote")}</strong>
        {invoice.softwareSelections.map(selection=><div className="invoice-payment-row" key={selection.cartItemId}>
          <bdi>{findVpsApp(selection.appId)?.name || selection.appId} · {selection.version}</bdi>
          <span>{s("هزینهٔ مجوز","License cost")}</span>
          {displayMoney ? <bdi>{displayMoney(selection.licenseToman)}</bdi> : <span><bdi>{n(selection.licenseToman.toLocaleString("en-US"))}</bdi> {s("تومان","Toman")}</span>}
        </div>)}
      </section>}
      <section className="invoice-bottom">
        <div className="invoice-note">
          <strong>{s("یادداشت صورتحساب", "Invoice notes")}</strong>
          <p>{note}</p>
          {invoice.officialNumber && <p>{invoiceNotes.official[copyIndex]}</p>}
          {!displayMoney && invoice.currency === "IRR" && (
            <p>
              {s(
                "مبالغ مرجع ریال هستند؛ هر تومان برابر ۱۰ ریال است.",
                "Source amounts are in IRR; one Toman equals 10 IRR.",
              )}
            </p>
          )}
          {invoice.officialNumber && (
            <p>
              {s("شماره سند رسمی", "Official document number")}:{" "}
              {n(invoice.officialNumber)}
            </p>
          )}
          {invoice.officialIssuedAt && <p>{s("تاریخ صدور رسمی", "Official issue date")}: {n(panelDate(invoice.officialIssuedAt,fa))}</p>}
        </div>
        <dl className="invoice-totals">
          <div>
            <dt>{s("جمع خدمات", "Subtotal")}</dt>
            <dd>{money(subtotal)}</dd>
          </div>
          {discounts.map((discount, index) => (
            <div key={index}>
              <dt>{discount.title[fa ? "fa" : "en"]}{discount.percent !== undefined ? " (" + n(discount.percent) + s("٪", "%") + ")" : ""}</dt>
              <dd>{money(discount.amount)}</dd>
            </div>
          ))}
          {(invoice.discount ?? 0) > 0 && (
            <>
            <div>
              <dt>{s("جمع تخفیف", "Total discount")}</dt>
              <dd>{money(invoice.discount!)}</dd>
            </div>
            <div>
              <dt>{s("مبلغ پس از تخفیف", "After discounts")}</dt>
              <dd>{money(subtotal - invoice.discount!)}</dd>
            </div>
            </>
          )}
          {invoice.tax !== undefined && (
            <div>
              <dt>{s("مالیات ارزش افزوده", "VAT")}</dt>
              <dd>{money(invoice.tax)}</dd>
            </div>
          )}
          <div className="invoice-grand-total">
            <dt>
              {invoice.status === "Cancelled"
                ? s("جمع سند لغوشده", "Cancelled total")
                : paid
                  ? s("جمع صورتحساب", "Invoice total")
                  : s("مبلغ قابل پرداخت", "Amount due")}
            </dt>
            <dd>{money(total)}</dd>
          </div>
        </dl>
      </section>
      <footer className="invoice-footer">
        <span>
          {s("از اعتماد شما سپاسگزاریم", "Thank you for choosing NovinVDS")}
        </span>
        <span dir="ltr">NovinVDS · {n(invoice.id)}</span>
      </footer>
    </article>
  );
};
