import TicketDecision from "./TicketDecision";
import {displayText,textEdit} from "@/lib/panel-display-text";
import { panelStamp } from "@/lib/panel-date";
import {
  supportDepartments,
  technicalTeam,
  baseDepartment,
} from "../../../supabase/functions/_shared/support-routing";
import {BackControl} from "./BackButton";
import TicketSurvey from "./TicketSurvey";
import React, { useEffect, useRef, useState } from "react";
import { ArrowRight, ArrowLeft, Lock, Send, Receipt } from "lucide-react";
import { usePanelData } from "@/contexts/PanelDataContext";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { usePanelCopy } from "./PanelPrimitives";
import { TicketAttachmentPicker, TicketMessageFiles } from "./TicketAttachments";
import TicketGuidance from "./TicketGuidance";
import { LinkedCommissionTransfer } from "./CommissionTransferDetails";
import { InvoiceDocument } from "./InvoiceDocument";
import type { InvoiceData } from "@/lib/billing";
import type { PanelTicket } from "@/lib/panel-model";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
export default function TicketDetail({
  ticketId,
  onBack,
  onFollowUp,
  onReference,
}: {
  ticketId: string;
  onBack: () => void;
  onFollowUp?: () => void;
  onReference?: (id: string) => void;
}) {
  const { data, reply, closeTicket, action } = usePanelData();
  const { fa, s, n } = usePanelCopy();
  const [closing,setClosing]=useState<string|null>(null);
  const [body, setBody] = useState(""),
    [files,setFiles] = useState<File[]>([]),
    [message, setMessage] = useState(""),
    [busy, setBusy] = useState(false),
    [remoteTicket,setRemoteTicket] = useState<PanelTicket | null>(null),
    [loadingTicket,setLoadingTicket] = useState(false),
    [invoice,setInvoice] = useState<InvoiceData | null>(null),
    [invoiceBusy,setInvoiceBusy] = useState(false);
  const owned = data.tickets.find((t) => t.id === ticketId);
  const actionRef = useRef(action);
  actionRef.current = action;
  useEffect(() => {
    if (owned) return;
    let active = true;
    setLoadingTicket(true);
    setRemoteTicket(null);
    void actionRef.current("ticket-detail",{ticketId}).then(result => {
      if (active) setRemoteTicket(result.ticket);
    }).catch(() => {}).finally(() => {
      if (active) setLoadingTicket(false);
    });
    return () => { active = false; };
  }, [owned, ticketId]);
  const ticket = owned || (remoteTicket?.id === ticketId ? remoteTicket : null);
  if (!ticket)
    return (
      <div>
        <BackControl onClick={onBack}>
          {s("بازگشت به تیکت‌ها", "Back to tickets")}
        </BackControl>
        <p role="status">{loadingTicket ? s("در حال دریافت تیکت…","Opening ticket…")
          : s("تیکت در دسترس نیست.", "Ticket unavailable.")}</p>
      </div>
    );
  async function send(e: React.FormEvent) {
    e.preventDefault();
    if (!body.trim() || busy) return;
    setBusy(true);
    setMessage("");
    try {
      await reply(ticketId, body, files);
      setBody("");
      setFiles([]);
    } catch (e) {
      setMessage((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="space-y-5" dir={fa ? "rtl" : "ltr"}>
      <header className="flex justify-between flex-wrap gap-3">
        <BackControl variant="outline" onClick={onBack} className="rounded-xl">
          {s("بازگشت به تیکت‌ها", "Back to tickets")}
        </BackControl>
        {!ticket.staffReadOnly && ticket.status !== "closed" && (
          <> <TicketDecision open={closing===ticketId} onOpenChange={()=>setClosing(null)} onConfirm={async () => {
              try {

                await closeTicket(ticketId);
                setMessage(s("تیکت بسته شد.","Ticket closed."));
              } catch (e) {
                setMessage((e as Error).message);
              }
            }} /><Button
            variant="outline"
            className="ms-auto text-rose-500 rounded-xl"
            onClick={()=>setClosing(ticketId)}
          >
            <Lock size={16} />
            {s("بستن تیکت", "Close ticket")}
          </Button></>
        )}
      </header>
      <div className="rounded-2xl bg-gradient-to-br from-blue-600 to-indigo-600 px-4 py-3 text-white">
        <p className="text-sm font-semibold opacity-90">
          {s("تیکت شماره", "Ticket number")} {n(ticket.number)}
        </p>
        <h1 className="text-lg font-semibold">{ticket.subject}</h1>
        <p className="text-sm mt-1">
          {(baseDepartment(ticket.department) === "technical"
            ? technicalTeam(ticket.context?.resourceKind || ticket.context?.serviceCategory)
            : supportDepartments.find((v) => v.id === ticket.department)
                ?.title)?.[fa ? 0 : 1] || ticket.department}
          {ticket.context?.resourceName
            ? " · " + n(ticket.context.resourceName)
            : ""}
        </p>
        <p className="text-sm mt-1 rounded-full bg-white/15 w-fit px-3">
          {ticket.status === "closed"
            ? s("بسته شده", "Closed")
            : ticket.status==="answered"?s("پاسخ داده شده","Answered"):s("باز","Open")}
        </p>
      </div>
      {ticket.reference && (
        <div className="rounded-xl border bg-card px-4 py-2 text-sm">
          {s("تیکت مرجع: ", "Reference ticket: ")}
          {onReference ? <Button variant="link" onClick={() => onReference(ticket.reference!.id)}>
            {n(ticket.reference.number)} · {ticket.reference.subject}
          </Button> : <span>{n(ticket.reference.number)} · {ticket.reference.subject}</span>}
        </div>
      )}
      {ticket.invoiceId && (
        <div className="rounded-xl border bg-card px-4 py-2 text-sm flex flex-wrap items-center justify-between gap-2">
          <span>{s("صورتحساب مرتبط: ", "Linked invoice: ")}<bdi dir="ltr">{n(ticket.invoiceId)}</bdi></span>
          <Button type="button" variant="outline" size="sm" disabled={invoiceBusy} onClick={async () => {
            setInvoiceBusy(true); setMessage("");
            try {
              const result = await action("ticket-related-invoice",{ticketId});
              setInvoice(result.invoice);
            } catch { setMessage(s("صورتحساب مرتبط در دسترس نیست.","The linked invoice is unavailable.")); }
            finally { setInvoiceBusy(false); }
          }}><Receipt size={16} />{s("نمایش صورتحساب","View linked invoice")}</Button>
        </div>
      )}
      {ticket.context?.debtId && <p className="rounded-xl border bg-card p-4 text-sm break-all">
        {s("شناسه بدهی","Charge ID")} · <bdi>{ticket.context.debtId}</bdi> · <bdi>{ticket.context.debtServiceId}</bdi>
      </p>}
      {ticket.commissionTransferId && <LinkedCommissionTransfer ticketId={ticket.id} />}
      <TicketGuidance department={ticket.department} category={ticket.context?.serviceCategory} />
      <div className="space-y-4">
        {ticket.messages.map((m, i) => (
          <article
            key={i}
            className={
              "rounded-2xl border p-5 " +
              (m.sender === "support"
                ? "border-emerald-500/20 bg-emerald-500/5"
                : "bg-card")
            }
          >
            <div className="flex justify-between text-xs text-muted-foreground mb-3">
              <strong>
                {m.sender === "support"
                  ? s("تیم پشتیبانی", "Support team")
                  : s("شما", "You")}
              </strong>
              <span className="text-sm" dir={s("rtl","ltr")}>{n(panelStamp(new Date(m.at),s("fa-IR", "en-US")))}</span>
            </div>
            <p className="text-sm leading-7 whitespace-pre-wrap break-words">
              {displayText(m.body,fa)}
            </p>
            {!!m.attachments?.length && <TicketMessageFiles ticketId={ticketId} files={m.attachments} />}
          </article>
        ))}
      </div>
      {!ticket.staffReadOnly && (ticket.status !== "closed" ? (
        <form
          onSubmit={send}
          className="rounded-2xl border bg-card p-5 space-y-3"
        >
          <h2 className="font-bold">{s("ارسال پاسخ", "Send a reply")}</h2>
          <Textarea
            value={displayText(body,fa)}
            onChange={(e) => setBody(textEdit(body,fa,e.currentTarget))}
            required
            maxLength={10000}
            rows={5}
          />
          <TicketAttachmentPicker files={files} onChange={setFiles} busy={busy} />
          <Button disabled={busy || !body.trim()}>
            <Send size={16} />
            {s("ارسال پاسخ", "Send reply")}
          </Button>
        </form>
      ) : (
        <div className="rounded-xl bg-muted p-4 text-sm space-y-3">
          <p>
          {s(
            "این درخواست بسته شده است. اگر مشکل دوباره رخ داده یا هنوز به راهنمایی نیاز دارید، یک تیکت جدید باز کنید. شمارهٔ همین تیکت به‌عنوان مرجع ثبت می‌شود و گفتگوی قبلی بسته می‌ماند.",
            "This request is closed. If the issue returns or you still need help, open a new ticket. It will reference this conversation, which will remain closed.",
          )}
          </p>
          {onFollowUp && <Button type="button" onClick={onFollowUp}>
            {s("ثبت تیکت جدید برای ادامه پیگیری", "Open a follow-up ticket")}
          </Button>}
        </div>
      ))}
      {!ticket.staffReadOnly && <TicketSurvey key={ticketId} ticketId={ticketId} />}
      <p role="alert">{message}</p>
      <Dialog open={!!invoice} onOpenChange={(open) => { if (!open) setInvoice(null); }}>
        <DialogContent className="max-w-4xl max-h-[92dvh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{s("صورتحساب مرتبط با تیکت","Invoice linked to this ticket")}</DialogTitle>
            <DialogDescription>{s("مشخصات ثبت‌شدهٔ سند مالی.","Recorded billing document details.")}</DialogDescription>
          </DialogHeader>
          {invoice && <InvoiceDocument invoice={invoice} />}
        </DialogContent>
      </Dialog>
    </div>
  );
}
