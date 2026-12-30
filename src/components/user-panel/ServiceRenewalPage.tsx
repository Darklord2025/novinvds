import { panelDate, panelDateInput } from "@/lib/panel-date";
import { useServicePrice } from "@/hooks/useServicePrice";
import BackButton from "./BackButton";
import { useServiceCatalog } from "@/contexts/PanelDataContext";
import React, { useState } from "react";
import { RefreshCw, ArrowRight, ShieldCheck, Receipt } from "lucide-react";

import { renewalAmount, withVat, cycleMonths } from "@/lib/panel-model";
import { inToman } from "@/lib/billing";
import { usePanelData } from "@/contexts/PanelDataContext";
import { Button } from "@/components/ui/button";
import { PanelHeading, usePanelCopy } from "./PanelPrimitives";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
export default function ServiceRenewalPage({
  serviceId,
  onBack,
  onInvoice,
  onWallet,
}: {
  serviceId: string;
  onBack: () => void;
  onInvoice: (id: string) => void;
  onWallet?: () => void;
}) {
  const { getServiceById, getDomainById } = useServiceCatalog();
  const { action } = usePanelData();
  const servicePrice=useServicePrice();
  const { fa, s, n, money } = usePanelCopy();
  const service = getServiceById(serviceId),
    domain = getDomainById(serviceId);
  const [months, setMonths] = useState(domain ? 12 : 1),
    [message, setMessage] = useState(""),
    [busy, setBusy] = useState(false);
  if (!service && !domain)
    return (
      <div>
        <BackButton onClick={onBack}>{s("بازگشت", "Back")}</BackButton>
        <p>{s("سرویس در دسترس نیست.", "Service unavailable.")}</p>
      </div>
    );
  const hourly = service?.billingCycle === "Hourly",
    daily = service?.billingCycle === "Daily",
    oneTime = service?.billingCycle === "OneTime";
  const recurring=service && service.kind!=="hosting" && !oneTime && !hourly;
  const rawExpiry = domain?.expiry || (recurring?service.expiry:"") || "";
  const expiry = panelDateInput(rawExpiry, true) || panelDateInput(rawExpiry,false);
  const next = expiry && /^\d{4}-\d{2}-\d{2}$/.test(expiry) ? new Date(expiry+"T00:00:00Z") : null;
  const canEstimate = next && domain?.status !== "expired" && (recurring || next.getTime() >= Date.now()) && next.toISOString().slice(0,10)===expiry;
  if (canEstimate && next) {
    if(daily) next.setUTCDate(next.getUTCDate()+months);
    else {
      const day=next.getUTCDate();
      next.setUTCMonth(next.getUTCMonth()+months,1);
      const last=new Date(Date.UTC(next.getUTCFullYear(),next.getUTCMonth()+1,0)).getUTCDate();
      next.setUTCDate(Math.min(last,day));
    }
  }
  const totals = domain
    ? withVat(domain.recurringAmount * (months / 12))
    : daily
      ? withVat(inToman(service!.amount, service!.currency) * months)
      : hourly || !cycleMonths[service!.billingCycle]
        ? withVat(0)
        : renewalAmount(
            inToman(service!.amount, service!.currency),
            service!.billingCycle,
            months,
          );
  async function request() {
    if (busy || (domain && !canEstimate)) return;
    setBusy(true);
    try {
      const r = await action("renewal", {
        serviceId,
        months: oneTime ? undefined : months,
        unit: oneTime ? "provider" : daily ? "days" : "months",
      });
      if (r.invoiceId) onInvoice(r.invoiceId);
      else
        setMessage(
          r.preview
            ? s(
                "پیش‌نویس تمدید آماده شد. تاریخ سرویس تا تایید پرداخت تغییر نمی‌کند.",
                "Renewal draft prepared. Service expiry changes only after payment confirmation.",
              )
            : s("درخواست تمدید ثبت شد.", "Renewal request created."),
        );
    } catch (e) {
      setMessage((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="space-y-6">
      <PanelHeading
        title={domain?s("تمدید دامنه","Renew domain"):s("تمدید سرویس", "Renew service")}
        subtitle={s(
          "انتخاب دوره، بررسی مبلغ و صدور پیش‌فاکتور",
          "Choose a term, review the cost and create a proforma",
        )}
        action={
          <BackButton variant="outline" onClick={onBack}>

            {s("بازگشت به سرویس", "Back to service")}
          </BackButton>
        }
      />
      <div className={"grid lg:grid-cols-[1.4fr_1fr] gap-4 "+(service?.kind==="hosting"?"items-start":"items-stretch")}>
        <Card className="rounded-2xl">
          <CardHeader className="p-4 pb-2">
            <CardTitle className="text-base flex gap-2 items-center">
              <RefreshCw className="text-blue-500" />
              <bdi>{service?.name || domain?.domain}</bdi>
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3 px-4 pb-4">
            <div className="grid gap-3 border-t pt-3 [&_dd]:font-semibold [&_dt]:text-muted-foreground">
            <p className="flex justify-between gap-2 text-sm">
              <span className="text-muted-foreground">{domain?s("وضعیت","Status"):s("شناسه","ID")}</span><bdi className="font-semibold">
              {domain ? s({active:"فعال",expired:"منقضی",expiring:"نزدیک انقضا"}[domain.status],domain.status) : serviceId}</bdi>
            </p>
            <p className="flex justify-between gap-2 text-sm">
              {s("سررسید فعلی", "Current due date")}
              <bdi dir="ltr">{domain && expiry ? panelDate(expiry,fa) : n(service?.expiry || domain?.expiry || "—")}</bdi>
            </p>
            {domain?.status==="expired" && <span className="rounded-full bg-destructive/10 text-destructive w-fit px-3 py-1 text-sm">{s("منقضی شده · نیازمند استعلام","Expired · quote required")}</span>}
            {recurring && canEstimate && next && <div className="flex justify-between gap-2 text-sm"><span>{s("برآورد از سررسید قبلی، مشروط به تأیید ارائه‌دهنده","Estimate from previous due date, subject to provider approval")}</span><bdi dir="ltr">{panelDate(next.toISOString().slice(0,10),fa)}</bdi></div>}
            {domain && <dl className="grid w-full grid-cols-2 gap-3 text-sm border-t pt-3">
              <dt>{s("ثبت‌کننده","Registrar")}</dt><dd className="text-end">{domain.registrar || "—"}</dd>
              <dt>{s("تمدید خودکار","Auto-renewal")}</dt><dd className="text-end">{domain.autoRenew == null ? "—" : domain.autoRenew ? s("فعال","Enabled") : s("غیرفعال","Disabled")}</dd>
              <dt>{s("انقضای تخمینی پس از تأیید ثبت‌کننده","Estimated expiry subject to registrar approval")}</dt>
              <dd className="text-end"><bdi dir="ltr">{canEstimate && next ? panelDate(next.toISOString().slice(0,10),fa) : s("نیازمند استعلام","Confirmation required")}</bdi></dd>
            </dl>}
            </div>
            {oneTime ? (
              <p className="rounded-xl bg-amber-500/10 p-4">
                {s(
                  "این سرویس خرید یک‌باره دارد. تمدید یا پوشش نگهداری فقط در صورت پشتیبانی ارائه‌دهنده و پس از استعلام قابل صدور است.",
                  "This is a one-time purchase. Renewal or maintenance coverage requires provider eligibility and a verified quote.",
                )}
              </p>
            ) : hourly ? (
              <p className="rounded-xl bg-blue-500/10 p-4">
                {s(
                  "سرویس ساعتی از موجودی کیف پول استفاده می‌کند و دوره تمدید ماهانه ندارد.",
                  "Hourly services use wallet credit and do not have monthly renewal terms.",
                )}
              </p>
            ) : (
              <>
                <h3 className="font-bold">{s("دوره تمدید", "Renewal term")}</h3>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  {(domain
                    ? domain.domain.toLowerCase().endsWith(".ir")
                      ? [12, 60]
                      : [12]
                    : daily
                      ? [1, 7, 30, 90]
                      : [1, 3, 6, 12]
                  ).map((m) => (
                    <Button
                      key={m}
                      variant={months === m ? "default" : "outline"}
                      className="h-12 rounded-xl"
                      onClick={() => setMonths(m)}
                    >
                      {n(domain ? m / 12 : m)}{" "}
                      {domain
                        ? s("سال", "year(s)")
                        : daily
                          ? s("روز", "day(s)")
                          : s("ماه", "month(s)")}
                    </Button>
                  ))}
                </div>
              </>
            )}
            {domain && <p className="text-xs text-muted-foreground leading-6">
              {s(
                "برای دامنه منقضی، امکان تمدید و هزینه بازیابی باید توسط ثبت‌کننده تایید شود. قیمت نمونه جایگزین استعلام نهایی نیست.",
                "Expired domains require registrar confirmation of renewal and redemption fees. Sample pricing does not replace a final quote.",
              )}
            </p>}
          </CardContent>
        </Card>
        <Card className="rounded-2xl overflow-hidden">
          <div className="border-b p-4 flex items-center gap-2">
            <Receipt />
            <h2 className="font-bold">
              {s(
                "خلاصه مالی تمدید",
                "Renewal summary",
              )}
            </h2>
          </div>
          <CardContent className="space-y-3 p-4">
            <p className="rounded-lg border border-amber-500/30 bg-amber-500/10 p-2 text-sm text-center">{s("برآورد پیش از استعلام نهایی","Estimate before final quote")}</p>
            <div className="flex justify-between gap-3 text-sm [&>span:last-child]:text-end [&>span:last-child]:font-bold">
              <span>{s("مبلغ پایه", "Subtotal")}</span>
              <span>
                {oneTime
                  ? s("پس از استعلام", "After quote")
                  : servicePrice(totals.subtotal,service?.country)}
              </span>
            </div>
            <div className="flex justify-between gap-3 text-sm [&>span:last-child]:text-end [&>span:last-child]:font-bold">
              <span>{s("مالیات ارزش افزوده ۱۰٪", "VAT 10%")}</span>
              <span>
                {oneTime
                  ? s("پس از استعلام", "After quote")
                  : servicePrice(totals.tax,service?.country)}
              </span>
            </div>
            <div className="flex justify-between border-t pt-4 font-bold">
              <span>{s("جمع برآورد", "Estimated total")}</span>
              <span>
                {oneTime
                  ? s("پس از استعلام", "After quote")
                  : servicePrice(totals.total,service?.country)}
              </span>
            </div>
            <Button
              className="w-full rounded-xl"
              disabled={busy || Boolean(domain && !canEstimate)}
              onClick={hourly ? onWallet : request}
            >
              <ShieldCheck size={17} />
              {domain&&!canEstimate?s("استعلام هزینه تمدید","Check renewal cost"):hourly
                ? s("شارژ برای ادامه سرویس", "Top up to continue service")
                : oneTime
                  ? s("بررسی امکان تمدید / پوشش", "Check renewal / coverage")
                  : s("صدور پیش‌فاکتور تمدید", "Create renewal proforma")}
            </Button>
            {domain&&!canEstimate&&<p className="text-sm text-muted-foreground">{s("استعلام آنلاین در دسترس نیست. صدور پیش‌فاکتور نیازمند تأیید هزینه است.","Online quotes are unavailable. A confirmed price is required before invoicing.")}</p>}
            {!domain&&!hourly&&<p className="text-sm text-muted-foreground">{s("سررسید جدید سرویس پس از تأیید تمدید مشخص می‌شود.","The new service expiry will be available after renewal confirmation.")}</p>}
            <p role="status" className="text-sm">
              {message}
            </p>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
