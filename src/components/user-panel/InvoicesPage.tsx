import {exportWorkbook,reportDay} from "@/lib/panel-workbook";
import {Popover,PopoverContent,PopoverTrigger} from "@/components/ui/popover";
import {MoreHorizontal,Printer} from "lucide-react";
import "./financial-panel.css";
import {useDisplayCurrency} from "@/contexts/DisplayCurrencyContext";
import {SectionSearch,searchTerm} from "./SectionSearch";
import { panelDate } from "@/lib/panel-date";
import { searchText } from "@/lib/localized-number";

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
  const { fa, s, n, money } = usePanelCopy();
  const {currency}=useDisplayCurrency();
  const [selectedId, setSelectedId] = useState<string | null>(
      initialInvoiceId ?? null,
    ),
    [mode, setMode] = useState(initialMode),
    [query, setQuery] = useState(""),
    [filter, setFilter] = useState("all"),
    [formal, setFormal] = useState<string | null>(null),
    [method, setMethod] = useState<InvoicePaymentMethod>("card"),
    [message, setMessage] = useState("");
  const [printId,setPrintId]=useState("");
  const printable=data.invoices.find(i=>i.id===printId);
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
      searchText([i.id,invoiceServiceNames(i),i.issueDate,panelDate(i.issueDate,fa),i.dueDate,i.dueDate?panelDate(i.dueDate,fa):""].join(" ")).includes(searchTerm(query)),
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

          </div>
        }
      />
      <div className="nv-bill-stats grid grid-cols-2 xl:grid-cols-4 gap-3">
        <ColorStat
          title={s("همه فاکتورها", "All invoices")}
          value={n(invoices.length)}
          icon={Receipt}
        />
        <ColorStat
          title={s("پرداخت شده", "Paid")}
          value={money(amount("Paid"))}
          icon={CheckCircle}
          color="green"
        />
        <ColorStat
          title={s("در انتظار پرداخت", "Unpaid")}
          value={money(amount("Unpaid"))}
          icon={Clock}
          color="purple"
        />
        <ColorStat
          title={s("سررسید گذشته", "Overdue")}
          value={money(amount("Overdue"))}
          icon={AlertTriangle}
          color="amber"
        />
      </div>
      <div className="rounded-2xl border bg-card overflow-hidden">
        <div className="p-4 flex flex-wrap gap-3 border-b">
          <SectionSearch choices={rows.slice(0,5).map(i=>({value:i.id,label:i.id+" · "+invoiceServiceNames(i)}))}
            className="flex-1 min-w-40"
            aria-label={s("جستجوی فاکتور", "Search invoices")}
            placeholder={s(
              "جستجوی شماره یا شرح فاکتور…",
              "Search invoice number or service…",
            )}
            value={query}
            change={setQuery}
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
            <div className="flex flex-wrap gap-2 items-center"><Button type="button" variant="outline" disabled={false} onClick={()=>exportWorkbook({fa,kind:"invoices",title:s("فاکتورها","Invoices"),headers:fa?["شناسه","سرویس","صدور","سررسید","وضعیت","تومان"]:["ID","Service","Issued","Due","Status","Toman"],filters:[filter,query],amount:5,status:4,rows:rows.map(i=>[i.id,invoiceServiceNames(i),reportDay(i.issueDate),reportDay(i.dueDate||""),statusLabels[i.status][fa?0:1],invoiceTotals(i).total/(i.currency==="IRR"?10:1)])})}>XLSX</Button><Button
              variant="outline"
              onClick={() =>
                downloadCsv(
                  "invoices.csv",
                  [s("شناسه", "ID"), s("سرویس", "Service"), s("تاریخ صدور", "Issued"),
                   s("سررسید", "Due"), s("وضعیت", "Status"), s("تومان", "Toman")],
                  rows.map((i) => [
                    i.id,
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
             CSV</Button></div>
        </div>
        <Dialog open={!!printable} onOpenChange={open=>{if(!open)setPrintId("")}}><DialogContent className="max-w-4xl max-h-[90vh] overflow-auto" dir={fa?"rtl":"ltr"}><DialogTitle>{s("پیش‌نمایش چاپ","Print preview")}</DialogTitle>{printable&&<InvoiceDocument invoice={printable} language={fa?"fa":"en"}/>}</DialogContent></Dialog>
        <div className="nv-bill-scroll" tabIndex={0} role="region" aria-label={s("فاکتورها","Invoices")}>
          <table className="nv-bills">
            <thead><tr>{[s("ردیف","No."),s("شناسه فاکتور","Invoice ID"),s("سرویس یا سرور","Service or server"),s("تاریخ صدور","Issue date"),s("تاریخ سررسید","Due date"),s("هزینه","Cost"),s("وضعیت","Status"),s("عملیات","Actions")].map(label=><th scope="col" key={label}>{label}</th>)}</tr></thead>
            <tbody>{rows.map((i,index)=><tr key={i.id} data-status={i.status}>
              <td>{n(index+1)}</td><td><bdi dir="ltr">{n(i.id)}</bdi></td>
              <td><strong>{n(invoiceServiceNames(i))}</strong></td>
              <td><bdi dir="ltr">{panelDate(i.issueDate,fa)}</bdi>{/[T ]\d{2}:\d{2}/.test(i.issueDate)&&Number.isFinite(Date.parse(i.issueDate))&&<bdi dir="ltr" className="block text-xs text-muted-foreground">{new Date(i.issueDate).toLocaleTimeString(fa?"fa-IR":"en-GB",{timeZone:"Asia/Tehran",hour:"2-digit",minute:"2-digit",hour12:false})}</bdi>}</td>
              <td><bdi dir="ltr">{i.dueDate?panelDate(i.dueDate,fa):"—"}</bdi></td>
              <td>
                <div className="nv-bill-value">
                  <strong><bdi>{money(inToman(invoiceTotals(i).total,i.currency))}</bdi></strong>
                  </div></td><td><div className="nv-bill-value"><span className="rounded-md bg-muted px-2 py-1">{statusLabels[i.status][fa?0:1]}</span>
                </div>
                </td><td><div className="nv-bill-buttons">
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
                  <Eye size={20} />
                  {s("نمایش", "View")}
                </Button>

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
                <Popover>
                  <PopoverTrigger asChild><Button variant="outline" size="icon" data-bill-menu aria-label={s("عملیات فاکتور ","Invoice actions ")+i.id}><MoreHorizontal size={19}/></Button></PopoverTrigger>
                  <PopoverContent align="end" dir={fa?"rtl":"ltr"} className="w-60 p-2 grid gap-1" data-bill-tools>
                    <InvoiceActions invoice={i}/>
                    <Button variant="ghost" size="sm" data-print-preview onClick={()=>{setPrintId(i.id)}}><Printer size={16}/>{s("پیش‌نمایش چاپ","Print preview")}</Button>
                    <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => setFormal(i.id)}
                >
                  <FileBadge size={15} />
                  {i.officialStatus === "issued" ? s("فاکتور رسمی", "Official invoice")
                    : i.officialStatus === "draft" ? s("پیش‌نویس رسمی", "Official draft") : s("فاکتور رسمی", "Official invoice")}
                </Button>
                  </PopoverContent>
                </Popover>
              </div></td></tr>)}</tbody>
          </table>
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

              <InvoiceDocument invoice={selected} displayMoney={money} displayCurrency={currency} />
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
