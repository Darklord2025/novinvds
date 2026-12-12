import { useState } from "react";
import { usePanelData } from "@/contexts/PanelDataContext";
import { usePanelCopy } from "./PanelPrimitives";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { InvoiceDocument } from "./InvoiceDocument";
import InvoiceActions from "./InvoiceActions";
import type { InvoiceData } from "@/lib/billing";

export default function OfficialInvoiceRequest({invoiceId,open,onClose,onProfile}: {
  invoiceId:string; open:boolean; onClose:()=>void; onProfile?:()=>void;
}) {
  const { data, action } = usePanelData();
  const { s } = usePanelCopy();
  const invoice=data.invoices.find(item=>item.id===invoiceId);
  const [status,setStatus]=useState("");
  const [error,setError]=useState("");
  const [busy,setBusy]=useState(false);
  const [document,setDocument]=useState<InvoiceData|null>(null);
  const profileRequired=status==="profile-required" ||
    (invoice?.officialStatus!=="issued" && (data.profile.kind!=="company" || invoice?.buyer?.kind!=="company"));
  async function prepare() {
    if (busy) return;
    setBusy(true); setError("");
    try {
      const result=await action("official-invoice",{invoiceId});
      setStatus(result.state);
      setDocument(result.document || null);
    } catch {
      setError(s("دریافت سند انجام نشد. دوباره تلاش کنید.","The document could not be retrieved. Please retry."));
    } finally {setBusy(false);}
  }
  return <Dialog open={open} onOpenChange={value=>{if(!value)onClose();}}>
    <DialogContent className={(document?"max-w-4xl":"max-w-xl")+" max-h-[92dvh] overflow-y-auto"}>
      <DialogHeader>
        <DialogTitle>{s("فاکتور رسمی حقوقی","Company official invoice")}</DialogTitle>
        <DialogDescription>{s(
          "سند با مشخصات حقوقی تأییدشده و مبالغ ثبت‌شده آماده می‌شود. در این مسیر تیکتی ساخته نمی‌شود.",
          "This workflow uses approved company details and recorded amounts. It does not create a ticket.")}</DialogDescription>
      </DialogHeader>
      {profileRequired ? <div className="space-y-3">
        <p className="text-sm text-muted-foreground">{s(
          "برای این سند به حساب حقوقی و مشخصات حقوقی تأییدشده در زمان صدور صورتحساب نیاز است. اطلاعات حساب را در تنظیمات بررسی کنید.",
          "This document requires a company account and approved company details at invoice issuance. Review Account Settings.")}</p>
        {onProfile && <Button variant="outline" type="button" onClick={onProfile}>{s("تنظیمات حساب","Account settings")}</Button>}
      </div> : document ? <div className="space-y-4">
        {status==="draft" && <p role="status" className="text-sm text-muted-foreground">{s(
          "فقط پیش‌نویس آماده است. صدور رسمی به پرداخت تأییدشده، مشخصات فروشنده و تأیید سامانه مالی نیاز دارد.",
          "The draft is ready. Final issuance requires verified payment, seller details and finance-system confirmation.")}</p>}
        <InvoiceDocument invoice={document} />
        <InvoiceActions invoice={document} />
      </div> : <Button type="button" disabled={busy || !invoice || invoice.status==="Cancelled"} onClick={prepare}>
        {busy ? s("در حال دریافت…","Preparing…") : invoice?.officialStatus==="issued"
          ? s("نمایش سند صادرشده","View issued document") : s("آماده‌سازی سند رسمی","Prepare official document")}
      </Button>}
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
    </DialogContent>
  </Dialog>;
}
