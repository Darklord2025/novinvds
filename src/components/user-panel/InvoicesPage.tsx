import { panelDate } from "@/lib/panel-date";
import { searchText } from "@/lib/localized-number";
import MoneyAmount from "./MoneyAmount";
import BackButton from "./BackButton";
import React, { useState } from "react";
import {
  Receipt,
  CheckCircle,
  Clock,
  AlertTriangle,
  Search,
  Eye,
  Download,
  FileBadge,
  ArrowRight,
  X,
  MessageSquare,
} from "lucide-react";
import { usePanelData } from "@/contexts/PanelDataContext";
import { ColorStat, PanelHeading, usePanelCopy } from "./PanelPrimitives";
import {
  invoiceTotals, inToman,
  invoiceServiceNames,
  statusLabels,
  canPayInvoice,
  renewalQuoteExpired,
} from "@/lib/billing";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { InvoiceDocument } from "./InvoiceDocument";
import { invoiceContactReady } from "@/lib/invoice-buyer";
import InvoiceActions from "./InvoiceActions";
import OfficialInvoiceRequest from "./OfficialInvoiceRequest";
import PaymentOptions from "./PaymentOptions";
import type { InvoicePaymentMethod } from "@/data/paymentMethods";
import { downloadCsv } from "@/lib/report-export";
export default function InvoicesPage({
  onBack,
  onProfile,
  onBillingTicket,
  initialInvoiceId,
  initialMode = "view",
}: {
  onBack?: () => void;
  onProfile?: () => void;
  onBillingTicket?: (invoiceId: string) => void;
  initialInvoiceId?: string;
  initialMode?: "view" | "pay";
}) {
  const { data, preview, action } = usePanelData();
  const { fa, s, n, money, displayUnit } = usePanelCopy();
  const [selectedId, setSelectedId] = useState<string | null>(
      initialInvoiceId ?? null,
    ),
    [mode, setMode] = useState(initialMode),
    [query, setQuery] = useState(""),
    [filter, setFilter] = useState("all"),
    [formal, setFormal] = useState<string | null>(null),
    [method, setMethod] = useState<InvoicePaymentMethod>("card"),
    [message, setMessage] = useState("");
  const [configured,setConfigured]=useState(false);
  const [cryptoEnabled,setCryptoEnabled]=useState(false);
  const [paying, setPaying] = useState(false);
  const inFlight = React.useRef(false);
  const cryptoRequest = React.useRef<{ invoiceId: string; key: string } | null>(null);
  const api=React.useRef(action);
  api.current=action;
  React.useEffect(()=>{
    setCryptoEnabled(false);
    setConfigured(false);
    setMethod("card");
    if(!selectedId || mode!=="pay")return;
    let active=true;
    void api.current("wallet-funding-options-v1",{}).then(value=>{if(active){setConfigured(value.checkoutConfigured===true);setCryptoEnabled(value.cryptoEnabled===true);if(!preview&&!value.checkoutConfigured&&value.cryptoEnabled===true)setMethod("crypto");}}).catch(()=>{if(active)setCryptoEnabled(false);});
    return ()=>{active=false;};
  },[selectedId,mode]);
  const invoices = data.invoices;
  const selected = invoices.find((i) => i.id === selectedId);
  const rows = invoices.filter(
    (i) =>
      (filter === "all" || i.status === filter) &&
      searchText(i.id + " " + invoiceServiceNames(i)).includes(searchText(query)),
  );
  const amount = (status: string) =>
    invoices
      .filter((i) => i.status === status)
      .reduce(
        (n, i) =>
          n +
          (i.currency === "IRR"
            ? invoiceTotals(i).total / 10
            : invoiceTotals(i).total),
        0,
      );
  async function pay() {
    if (inFlight.current || !selected || !canPayInvoice(selected.status) ||
        renewalQuoteExpired(selected) || (method === "crypto" ? !cryptoEnabled : !preview && !configured)) return;
    inFlight.current = true;
    setPaying(true);
    setMessage("");
    try {
      if(method==="crypto"){
        if (cryptoRequest.current?.invoiceId !== selected.id)
          cryptoRequest.current = { invoiceId: selected.id, key: crypto.randomUUID() };
        const intent=await action("tron-intent-open-v1",{invoiceId:selected.id,requestKey:cryptoRequest.current.key});
        if (!intent.id) throw Error(s("شناسه پرداخت دریافت نشد.", "Missing payment reference."));
        const target=new URL(location.href);
        target.searchParams.delete("service");
        target.searchParams.set("tab","wallet-topup");target.searchParams.set("funding",intent.id);
        location.assign(target.href);return;
      }
      const r = await action("invoice-pay", { invoiceId: selected.id, method });
      setMessage(
        r.preview
          ? s(
              "بررسی نمونه انجام شد؛ پرداخت واقعی انجام نشده است.",
              "Preview reviewed; no actual payment was made.",
            )
          : s(
              "درخواست پرداخت ثبت شد. وضعیت تایید را بررسی کنید.",
              "Payment request created. Check confirmation status.",
            ),
      );
      if (r.checkoutUrl) {
        const u = new URL(r.checkoutUrl);
        if (u.protocol === "https:") location.assign(u.href);
      }
    } catch (e) {
      setMessage((e as Error).message);
    } finally {
      inFlight.current = false;
      setPaying(false);
    }
  }
  function closePreview() {
    setSelectedId(null);
    setMessage("");
    if (initialInvoiceId) onBack?.();
  }
  return (
    <div className="space-y-6">
      <PanelHeading
        title={s("فاکتورها و صورتحساب‌ها", "Invoices and billing")}
        subtitle={s(
          "پیگیری پرداخت، دریافت سند و درخواست فاکتور رسمی",
          "Track payments, download documents and request official invoices",
        )}
        action={
          <div className="flex gap-2">
            {onBack && (
              <BackButton variant="outline" onClick={onBack}>
                {s("بازگشت", "Back")}
              </BackButton>
            )}
            <Button
              variant="outline"
              onClick={() =>
                downloadCsv(
                  "invoices.csv",
                  [s("شناسه", "ID"), s("سرویس", "Service"), s("تاریخ صدور", "Issued"),
                   s("سررسید", "Due"), s("وضعیت", "Status"), s("تومان", "Toman")],
                  rows.map((i) => [
                    n(i.id),
                    n(invoiceServiceNames(i)),
                    panelDate(i.issueDate, fa),
                    panelDate(i.dueDate, fa),
                    statusLabels[i.status][fa ? 0 : 1],
                    n(
                      i.currency === "IRR"
                        ? invoiceTotals(i).total / 10
                        : invoiceTotals(i).total,
                    ),
                  ]),
                )
              }
            >
              <Download size={16} />
              {s("دانلود گزارش", "Download report")}
            </Button>
          </div>
        }
      />
      <div className="grid grid-cols-2 xl:grid-cols-4 gap-4">
        <ColorStat
          title={s("همه فاکتورها", "All invoices")}
          value={n(invoices.length)}
          icon={Receipt}
        />
        <ColorStat
          title={s("پرداخت شده", "Paid")}
          value={<MoneyAmount value={amount("Paid")} stacked />}
          icon={CheckCircle}
          color="green"
        />
        <ColorStat
          title={s("در انتظار پرداخت", "Unpaid")}
          value={<MoneyAmount value={amount("Unpaid")} stacked />}
          icon={Clock}
          color="purple"
        />
        <ColorStat
          title={s("سررسید گذشته", "Overdue")}
          value={<MoneyAmount value={amount("Overdue")} stacked />}
          icon={AlertTriangle}
          color="amber"
        />
      </div>
      <div className="rounded-2xl border bg-card overflow-hidden">
        <div className="p-4 flex flex-wrap gap-3 border-b">
          <Input
            className="flex-1 min-w-40"
            aria-label={s("جستجوی فاکتور", "Search invoices")}
            placeholder={s(
              "جستجوی شماره یا شرح فاکتور…",
              "Search invoice number or service…",
            )}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
          <select
            className="rounded-lg border bg-card p-2"
            aria-label={s("وضعیت فاکتور", "Invoice status")}
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
          >
            <option value="all">{s("همه وضعیت‌ها", "All statuses")}</option>
            {Object.entries(statusLabels).map(([k, v]) => (
              <option key={k} value={k}>
                {v[fa ? 0 : 1]}
              </option>
            ))}
          </select>
        </div>
        <div className="divide-y">
          {rows.map((i) => (
            <article
              key={i.id}
              className="invoice-list-row grid grid-cols-[minmax(0,1fr)_auto] xl:grid-cols-[minmax(0,1fr)_12rem_21rem] items-center gap-4 p-4"
            >
              <div className="flex items-center gap-3 min-w-0">
                <span
                  className={
                    "p-3 rounded-xl " +
                    (i.status === "Paid"
                      ? "bg-emerald-500/10 text-emerald-600"
                      : i.status === "Overdue"
                        ? "bg-rose-500/10 text-rose-500"
                        : "bg-blue-500/10 text-blue-600")
                  }
                >
                  <Receipt size={20} />
                </span>
                <div className="min-w-0 [overflow-wrap:anywhere]">
                  <strong className="text-sm"><bdi>{n(invoiceServiceNames(i))}</bdi></strong>
                  <p className="text-xs text-muted-foreground mt-1">
                    <bdi dir="ltr">{n(i.id)}</bdi>
                  </p>
                  <span className="text-xs text-muted-foreground flex flex-wrap gap-x-3">
                    <span>{s("صدور", "Issued")} <bdi>{panelDate(i.issueDate, fa)}</bdi></span>
                    <span>{s("سررسید", "Due")} <bdi>{panelDate(i.dueDate, fa)}</bdi></span>
                  </span>
                </div>
              </div>
              <div className="invoice-list-amount text-end tabular-nums whitespace-nowrap">
                <strong className="text-sm sm:text-base">
                  {
                    <MoneyAmount
                      value={invoiceTotals(i).total}
                      currency={i.currency}
                    />
                  }
                </strong>
                <p className={"text-xs mt-2 " + (i.status === "Paid" ? "text-emerald-700 dark:text-emerald-300"
                  : i.status === "Cancelled" ? "text-muted-foreground"
                  : i.status === "Overdue" ? "text-rose-700 dark:text-rose-300"
                  : "text-amber-800 dark:text-amber-300")}>
                  {statusLabels[i.status][fa ? 0 : 1]}
                </p>
              </div>
              <div className="col-span-2 xl:col-span-1 flex flex-wrap gap-2 xl:justify-end">
                <Button
                  size="sm"
                  variant="outline"
                  aria-label={s("مشاهده ", "View ") + i.id}
                  onClick={() => {
                    setSelectedId(i.id);
                    setMode("view");
                    setMessage("");
                  }}
                >
                  <Eye size={15} />
                  {s("نمایش", "View")}
                </Button>
                <InvoiceActions invoice={i} compact />
                {canPayInvoice(i.status) && !renewalQuoteExpired(i) && (
                  <Button
                    size="sm"
                    onClick={() => {
                      setSelectedId(i.id);
                      setMode("pay");
                      setMessage("");
                    }}
                  >
                    {s("پرداخت", "Pay")}
                  </Button>
                )}
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => setFormal(i.id)}
                >
                  <FileBadge size={15} />
                  {i.officialStatus === "issued" ? s("فاکتور رسمی", "Official invoice")
                    : i.officialStatus === "draft" ? s("پیش‌نویس رسمی", "Official draft") : s("رسمی", "Official")}
                </Button>
              </div>
            </article>
          ))}
        </div>
        {!rows.length && (
          <div className="p-12 text-center text-muted-foreground">
            {s("فاکتوری یافت نشد.", "No invoices found.")}
          </div>
        )}
      </div>
      <Dialog
        open={!!selectedId}
        onOpenChange={(v) => {
          if (!v) closePreview();
        }}
      >
        <DialogContent className="max-w-4xl max-h-[92dvh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{s("نمایش صورتحساب", "Invoice preview")}</DialogTitle>
            <DialogDescription>
              {s(
                "مشخصات صورتحساب و روش‌های پرداخت",
                "Invoice details and payment methods",
              )}
            </DialogDescription>
          </DialogHeader>
          {selected ? (
            <>
              {!invoiceContactReady(selected.buyer) && (
                <p className="text-sm text-muted-foreground">
                  {s("مشخصات این سند در زمان صدور ثبت شده است. برای تکمیل مشخصات فاکتورهای بعدی به تنظیمات حساب بروید.",
                     "This document keeps its original buyer details. Complete Account Settings for future invoices.")}
                  {onProfile && <Button variant="link" type="button" onClick={onProfile}>{s("تنظیمات حساب", "Account settings")}</Button>}
                </p>
              )}
              {selected.renewal && (
                <p className="text-sm text-muted-foreground">
                  {s("شناسه سرویس مرتبط:", "Related service ID:")}{" "}
                  <bdi dir="ltr">{n(selected.renewal.serviceId)}</bdi>
                </p>
              )}
              {displayUnit==="USD" && <p className="text-sm text-muted-foreground print:hidden">{s("معادل نمایشی","Display equivalent")} · {money(inToman(invoiceTotals(selected).total,selected.currency))}</p>}
              <InvoiceDocument invoice={selected} />
              {canPayInvoice(selected.status) && renewalQuoteExpired(selected) && (
                <p className="text-sm text-muted-foreground">
                  {s("اعتبار مبلغ تمدید تمام شده است. از صفحهٔ سرویس دوباره درخواست تمدید بدهید.",
                    "The renewal quote has expired. Request a new quote from the service page.")}
                </p>
              )}
              <div className="flex flex-wrap justify-between gap-3">
                <InvoiceActions invoice={selected} />
                {onBillingTicket && <Button type="button" variant="outline" onClick={() => onBillingTicket(selected.id)}>
                  <MessageSquare size={16} />{s("ثبت تیکت به امور مالی", "Open a billing ticket")}
                </Button>}
                <Button variant="outline" onClick={closePreview}>
                  <X size={16} />
                  {s("بستن نمایش فاکتور", "Close invoice preview")}
                </Button>
              </div>
              {mode === "pay" && canPayInvoice(selected.status) && !renewalQuoteExpired(selected) && (
                <div className="rounded-xl border p-4 space-y-4">
                  <fieldset disabled={paying} className="min-w-0">
                  <PaymentOptions preview={preview} checkoutConfigured={configured} cryptoEnabled={cryptoEnabled}
                    includeWallet
                    value={method}
                    onChange={setMethod}
                  />
                  </fieldset>
                  <Button disabled={paying || (method === "crypto" ? !cryptoEnabled : !preview && !configured)} onClick={pay}>
                    {s("ادامه پرداخت", "Continue payment")}
                  </Button>
                  <p role="status">{message}</p>
                </div>
              )}
            </>
          ) : (
            <p>{s("فاکتور در دسترس نیست.", "Invoice unavailable.")}</p>
          )}
        </DialogContent>
      </Dialog>
      {formal && (
        <OfficialInvoiceRequest
          key={formal}
          invoiceId={formal}
          open
          onClose={() => setFormal(null)}
          onProfile={onProfile}
        />
      )}
    </div>
  );
}
