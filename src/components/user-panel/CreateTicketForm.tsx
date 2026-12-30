import {useTicketExit} from "./useTicketExit";
import TicketDecision from "./TicketDecision";
import BackButton from "./BackButton";
import {displayText,textEdit} from "@/lib/panel-display-text";
import React, { useEffect, useRef, useState } from "react";
import {
  BookOpen,
  CheckCircle2,
  ArrowLeft,
  ArrowRight,
  Headphones,
  Wallet,
  ShoppingBag,
  ShieldCheck,
  MessageSquare,
} from "lucide-react";
import { usePanelData } from "@/contexts/PanelDataContext";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { PanelHeading, usePanelCopy } from "./PanelPrimitives";
import TicketReferencePicker from "./TicketReferencePicker";
import { TicketAttachmentPicker } from "./TicketAttachments";
import type { TicketReference } from "@/lib/panel-model";
import { ticketTemplate } from "@/data/ticketGuidance";
import TicketGuidance from "./TicketGuidance";
import CommissionTransferSearch from "./CommissionTransferSearch";
import { CommissionReceiptDetails, CommissionTicketLink } from "./CommissionTransferDetails";
import { commissionTicketTemplate } from "@/lib/commission-receipt";
import type { CommissionTransferDetail } from "../../../supabase/functions/_shared/commission-contract";
import {
  supportDepartments,
  supportResourceCategories,
  supportCategoryForKind,
  routedDepartment,
  technicalTeam,
  issuesFor,
  baseDepartment,
  commissionTransferTopic,
  commissionTransferSubject,
  type SupportDepartment,
} from "../../../supabase/functions/_shared/support-routing";
export default function CreateTicketForm({
  onSubmit,
  onCancel,
  referenceTicketId,
  invoiceId,
  commissionTransferId,
  onViewTicket,
}: {
  onSubmit: (id: string) => void;
  onCancel: () => void;
  referenceTicketId?: string | null;
  invoiceId?: string | null;
  commissionTransferId?: string;
  onViewTicket: (id: string) => void;
}) {
  const { data, createTicket, action, preview } = usePanelData(),
    { s, fa, n, rawMoney } = usePanelCopy();
  const seed = data.tickets.find((ticket) => ticket.id === referenceTicketId);
  const requestedDebt=new URLSearchParams(location.search).get("debt");
  const debt=data.credit?.rows.find(row=>row.id===requestedDebt);
  const linkedInvoice = data.invoices.find((invoice) => invoice.id === (debt ? debt.invoice_id : invoiceId));
  const reviewText=s("لطفاً هزینهٔ مرتبط با این تیکت را بررسی کنید.\nشرح اعتراض شما", "Please review the linked charge.\nReason for dispute");
  const requestedOperation=new URLSearchParams(location.search).get("operationId");
  const operation=(!seed && !commissionTransferId && !linkedInvoice && !debt) ? data.requests.find(row=>
    row.id===requestedOperation && ["ip-operation","device-operation","recovery-operation"].includes(row.kind)
    && data.services.some(v=>v.id===row.serviceId)) : undefined;
  const ownedResource = [...data.services, ...data.domains].find((v) => v.id === (operation?.serviceId || seed?.context?.resourceId));
  const initialKind = ownedResource && ("kind" in ownedResource ? ownedResource.kind : "domain");
  const seedDept = seed && supportDepartments.find((v) => v.id === baseDepartment(seed.department))?.id;
  const seededTransfer = commissionTransferId || seed?.commissionTransferId;
  const params = new URLSearchParams(location.search);
  const accessTopic = !referenceTicketId && !invoiceId && !seededTransfer && !operation && !requestedDebt &&
    params.get("newTicket")==="1" && params.get("department")==="security" && params.get("issue")==="access"
    ? issuesFor("security",undefined,"general").find(item=>item.id==="access") : undefined;
  const bankDemo = preview && params.get("newTicket")==="1" && params.get("department")==="billing"
    && !referenceTicketId && !invoiceId && !seededTransfer && !operation && !requestedDebt
    ? /^(edit|remove)(0[1-3])$/.exec(params.get("bankDemo")||"") : null;
  const bankSubject=bankDemo?.[1]==="edit"?s("درخواست ویرایش حساب بانکی","Bank account edit request"):s("درخواست حذف حساب بانکی","Bank account removal request");
  const [step, setStep] = useState(bankDemo || accessTopic || operation || debt || linkedInvoice || seededTransfer ? 2 : 0),
    [reference, setReference] = useState<TicketReference | null>(seed ? {id:seed.id,number:seed.number,subject:seed.subject} : null),
    [resourceId, setResourceId] = useState(ownedResource?.id || ""),
    [category, setCategory] = useState(initialKind ? supportCategoryForKind(initialKind) : seed?.context?.serviceCategory || "general"),
    [department, setDepartment] = useState<SupportDepartment>(() => {
      const d = new URLSearchParams(location.search).get("department");
      return debt || linkedInvoice || seededTransfer ? "billing" : seedDept || supportDepartments.find((v) => v.id === d)?.id || "technical";
    }),
    [issueId, setIssueId] = useState(() => {
      if(bankDemo) return "billing-wallet";
      if(accessTopic) return accessTopic.id;
      if(operation) return "other";
      const id = seed?.context?.issueId;
      if (debt) return "debt-review";
      if (linkedInvoice) return "invoice-review";
      if (seededTransfer) return commissionTransferTopic;
      return id && seedDept && (id === "other" || issuesFor(seedDept, initialKind, seed?.context?.serviceCategory).some((v) => v.id === id)) ? id : "";
    }),
    [subject, setSubject] = useState(bankDemo?bankSubject:accessTopic ? accessTopic.title[fa?0:1] : operation ? s("پیگیری عملیات سرویس","Service operation follow-up") : debt ? s("اعتراض به هزینه سرویس","Service charge dispute") : linkedInvoice ? s("درخواست بررسی صورتحساب", "Invoice review request")
      : seededTransfer ? s(...commissionTransferSubject) : ""),
    [body, setBody] = useState(bankDemo?bankSubject+" · DEMO ••••"+bankDemo[2]:accessTopic ? ticketTemplate("security","general",accessTopic.id,fa) : operation ? s("شماره پیگیری عملیات","Operation reference")+" · "+operation.id+"\n"+s("سرویس","Service")+" · "+operation.serviceId+"\n" : debt ? reviewText+"\n" : linkedInvoice
      ? s("لطفاً صورتحساب مرتبط با این تیکت را بررسی کنید.\nشرح درخواست: ", "Please review the invoice linked to this ticket.\nRequest details: ")
      : ""),
    [suggestion, setSuggestion] = useState(""),
    [files, setFiles] = useState<File[]>([]),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  const titleRef = useRef<HTMLHeadingElement>(null);
  const autoBody = useRef(debt ? reviewText : "");
  const autoSubject = useRef("");
  const [transferId,setTransferId] = useState(seededTransfer ?? "");
  const [transfer,setTransfer] = useState<CommissionTransferDetail>();
  const [transferError,setTransferError] = useState(false);
  const [confirmedTicket,setConfirmedTicket] = useState<string>();
  const [transferRevision,setTransferRevision] = useState(0);
  const followsTransfer = department === "billing" && issueId === commissionTransferTopic;
  const actionRef = useRef(action);
  actionRef.current = action;
  useEffect(() => {
    if (!followsTransfer || !transferId) return;
    let active = true;
    setTransfer(undefined);
    setTransferError(false);
    setConfirmedTicket(undefined);
    void actionRef.current("commission-transfer-detail-v1",{transferId}).then(result => {
      if (active) setTransfer(result);
    }).catch(() => { if (active) setTransferError(true); });
    return () => { active = false; };
  },[followsTransfer,transferId,transferRevision]);
  useEffect(() => {
    if (!followsTransfer || transfer?.receipt.id !== transferId || !transfer) return;
    const template = commissionTicketTemplate(transfer.receipt,fa);
    const previousTemplate = autoBody.current;
    autoBody.current = template;
    setBody(previous => {
      if (!previous.trim() || previous === previousTemplate) return template;
      if (previousTemplate && previous.includes(previousTemplate)) return previous.replace(previousTemplate,template);
      return previous;
    });
    setSuggestion(previous => template !== previousTemplate ? template : previous);
  },[followsTransfer,transfer,transferId,fa]);
  const openTransferTicket = transfer?.openTicket;
  const canSubmitTransfer = !followsTransfer || (
    transfer?.receipt.id === transferId && (!openTransferTicket || confirmedTicket === openTransferTicket.id)
  );
  const resources = [
    ...data.services.map((v) => ({ id: v.id, name: v.name, kind: v.kind })),
    ...data.domains.map((v) => ({ id: v.id, name: v.domain, kind: "domain" })),
  ];
  const categoryResources = resources.filter(
    (v) => supportCategoryForKind(v.kind) === category,
  );
  const resource = resources.find((v) => v.id === resourceId),
    issues = issuesFor(department, resource?.kind, category),
    issue = issues.find((v) => v.id === issueId);
  const text = (v: readonly string[]) => v[fa ? 0 : 1];
  const initialDraft=useRef({subject,body});
  const dirty=files.length>0 || (!!subject.trim() && subject!==initialDraft.current.subject && subject!==autoSubject.current) ||
    (!!body.trim() && body!==initialDraft.current.body && body!==autoBody.current);
  const {discard,stay,confirm,guard}=useTicketExit(dirty);
  function leave(){guard(onCancel)}
  const move = (v: number) => {
    setError("");
    setStep(v);
    requestAnimationFrame(() => {
      titleRef.current?.focus({preventScroll:true});
      titleRef.current?.scrollIntoView({ block: "nearest" });
    });
  };
  if (requestedDebt!==null && (!debt || !!referenceTicketId || !!commissionTransferId || (invoiceId && invoiceId!==debt.invoice_id))) {
    return <section className="space-y-3">
      <p role="alert">{s("بدهی مرتبط با این حساب در دسترس نیست.","The linked charge is unavailable for this account.")}</p>
      <BackButton onClick={leave}>{s("بازگشت به تیکت‌ها","Back to tickets")}</BackButton>
    </section>;
  }
  const icons = {technical:Headphones,billing:Wallet,sales:ShoppingBag,security:ShieldCheck,feedback:MessageSquare};
  const deptLabel = (id: string) =>
    text(
      id === "technical"
        ? technicalTeam(resource?.kind || category)
        : supportDepartments.find((d) => d.id === id)!.title,
    );
  return (
    <div className="space-y-5 w-full min-w-0">
      <PanelHeading
        title={s("ثبت تیکت جدید", "Open a support ticket")}
        action={
          <><TicketDecision open={discard} onOpenChange={stay} onConfirm={confirm} discard />
          <BackButton onClick={leave}>
            {fa ? <ArrowRight size={16} /> : <ArrowLeft size={16} />}{" "}
            {s("بازگشت به تیکت‌ها", "Back to tickets")}
          </BackButton></>
        }
      />
      <ol
        aria-label={s("مراحل ثبت تیکت", "Ticket steps")}
        className="grid grid-cols-3 gap-2"
      >
        {[
          s("سرویس و دپارتمان", "Service & department"),
          s("راهنمای حل مشکل", "Troubleshooting"),
          s("ثبت درخواست", "Submit request"),
        ].map((label, i) => (
          <li
            key={label}
            aria-current={step === i ? "step" : undefined}
            className={
              "rounded-xl p-3 text-xs sm:text-sm border " +
              (step === i
                ? "bg-blue-600 text-white border-blue-600"
                : step > i
                  ? "bg-emerald-50 text-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-200"
                  : "bg-card text-muted-foreground")
            }
          >
            <span className="me-2">{n(i + 1)}</span>
            {label}
          </li>
        ))}
      </ol>
      <div className="rounded-2xl border bg-card p-5 sm:p-7 space-y-5">
        <h2
          ref={titleRef}
          tabIndex={-1}
          className="text-lg font-bold outline-none"
        >
          {step === 0
            ? s("در چه زمینه‌ای کمک می‌خواهید؟", "What do you need help with?")
            : step === 1
              ? s("مشکل شما چیست؟", "What is the issue?")
              : s("جزئیات درخواست را بنویسید", "Tell us about your request")}
        </h2>
        {step === 0 ? (
          <>
            <Label htmlFor="ticket-category">
              {s("دسته‌بندی سرویس", "Service category")}
            </Label>
            <select
              id="ticket-category"
              className="w-full rounded-xl border bg-background p-3"
              value={category}
              onChange={(e) => {
                setCategory(e.target.value);
                setResourceId("");
                setIssueId("");
              }}
            >
              {supportResourceCategories.map((v) => (
                <option key={v.id} value={v.id}>
                  {text(v.title)}
                </option>
              ))}
            </select>
            {category !== "general" && (
              <>
                <Label htmlFor="ticket-service">
                  {s("سرویس مرتبط", "Related service")}
                </Label>
                <select
                  id="ticket-service"
                  className="w-full rounded-xl border bg-background p-3"
                  value={resourceId}
                  onChange={(e) => {
                    setResourceId(e.target.value);
                    setIssueId("");
                  }}
                >
                  <option value="">
                    {s("بدون سرویس مرتبط / انتخاب نشده", "No related service selected")}
                  </option>
                  {categoryResources.map((v) => (
                    <option key={v.id} value={v.id}>
                      {n(v.name)} · {n(v.id)}
                    </option>
                  ))}
                </select>
                {!categoryResources.length && (
                  <p className="text-sm text-muted-foreground">
                    {s(
                      "در این دسته سرویس ثبت‌شده‌ای ندارید. اگر درخواست دربارهٔ سفارش تازه است، می‌توانید بدون انتخاب سرویس ادامه دهید.",
                      "You have no registered service in this category. For a new order, you may continue without selecting one.",
                    )}
                  </p>
                )}
              </>
            )}
            <fieldset>
              <legend className="mb-3 text-sm font-medium">
                {s("دپارتمان مربوطه", "Relevant department")}
              </legend>
              <div className="grid sm:grid-cols-2 gap-3">
                {supportDepartments.map((d) => {
                  const Icon = icons[d.id];
                  return (
                    <label
                      key={d.id}
                      className={
                        "cursor-pointer rounded-xl border p-4 flex items-start gap-3 " +
                        (department === d.id
                          ? "border-blue-500 bg-blue-50 text-blue-950"
                          : "")
                      }
                    >
                      <input
                        type="radio"
                        name="department"
                        value={d.id}
                        checked={department === d.id}
                        disabled={!!linkedInvoice && d.id !== "billing"}
                        onChange={() => {
                          setDepartment(d.id);
                          setIssueId("");
                        }}
                        className="mt-1"
                      />
                      <Icon size={21} className="shrink-0 text-blue-600" />
                      <span>
                        <strong className="block text-sm">
                          {deptLabel(d.id)}
                        </strong>
                        <small className="text-muted-foreground">
                          {text(d.description)}
                        </small>
                      </span>
                    </label>
                  );
                })}
              </div>
            </fieldset>
            {!linkedInvoice && <TicketReferencePicker value={reference} onChange={setReference} />}
            <TicketGuidance department={department} category={category} />
            <Button
              type="button"
              onClick={() => move(1)}
            >
              {s("ادامه و بررسی راهنما", "Continue to troubleshooting")}
            </Button>
          </>
        ) : step === 1 ? (
          <>
            <p className="text-sm text-muted-foreground">
              {s(
                "موضوع نزدیک به مشکل خود را انتخاب کنید. اگر راهنما کافی نبود، درخواستتان را ارسال کنید.",
                "Choose the closest issue. If the guide does not help, continue to submit your request.",
              )}
            </p>
            <div className="grid sm:grid-cols-2 gap-3">
              {!issues.length && <p>{s("راهنمایی برای این بخش موجود نیست.","No help topics are available for this section.")}</p>}
              {issues.map((v) => (
                <button
                  type="button"
                  key={v.id}
                  aria-pressed={issueId === v.id}
                  disabled={v.id === commissionTransferTopic && !!linkedInvoice}
                  onClick={() => {
                    if (v.id === commissionTransferTopic) {
                      setCategory("general");
                      setResourceId("");
                    }
                    setIssueId(v.id);
                  }}
                  className={
                    "p-4 border rounded-xl text-start flex gap-3 items-center " +
                    (issueId === v.id
                      ? "border-blue-500 bg-blue-50 text-blue-950"
                      : "")
                  }
                >
                  <BookOpen size={20} className="shrink-0 text-blue-600" />
                  {text(v.title)}
                </button>
              ))}
              <button
                type="button"
                aria-pressed={issueId === "other"}
                onClick={() => setIssueId("other")}
                className={
                  "p-4 border rounded-xl text-start " +
                  (issueId === "other"
                    ? "border-blue-500 bg-blue-50 text-blue-950"
                    : "")
                }
              >
                {s(
                  "موضوع دیگری دارم / در فهرست نیست",
                  "Something else / my issue is not listed",
                )}
              </button>
            </div>
            {issue && (
              <div
                className="rounded-xl bg-blue-50 text-blue-950 p-5 space-y-4"
                role="region"
                aria-label={s("راهنمای پیشنهادی", "Suggested help")}
              >
                <h3 className="font-bold">{text(issue.title)}</h3>
                <p className="text-sm leading-7">{text(issue.tips)}</p>
                <a
                  href={"/blog/" + issue.article}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-blue-700 underline dark:text-blue-300"
                >
                  {s(
                    "مطالعه راهنما در صفحه جدید",
                    "Open the guide in a new tab",
                  )}
                </a>
                <div>
                  <Button type="button" variant="outline" onClick={leave}>
                    <CheckCircle2 size={16} />
                    {s(
                      "مشکل حل شد؛ بازگشت به تیکت‌ها",
                      "Solved — return to tickets",
                    )}
                  </Button>
                </div>
              </div>
            )}
            <div className="flex gap-3 flex-wrap">
              <Button type="button" variant="outline" onClick={() => move(0)}>
                {s("مرحله قبل", "Previous step")}
              </Button>
              <Button
                type="button"
                disabled={!issueId}
                onClick={() => {
                  if (issue && (!subject || subject === autoSubject.current)) {
                    autoSubject.current = text(issue.title);
                    setSubject(autoSubject.current);
                  }
                  if (followsTransfer) {
                    move(2);
                    return;
                  }
                  const template = ticketTemplate(department,category,issueId,fa);
                  if (!body.trim() || body === autoBody.current) {
                    autoBody.current = template;
                    setBody(template);
                    setSuggestion("");
                  } else {
                    setSuggestion(body.includes(template) ? "" : template);
                  }
                  move(2);
                }}
              >
                {s("نیاز به ارسال تیکت دارم", "Continue to ticket form")}
              </Button>
            </div>
          </>
        ) : (
          <form
            className="space-y-5"
            onSubmit={async (e) => {
              e.preventDefault();
              if (busy || !canSubmitTransfer || (!followsTransfer && !(accessTopic && department==="security" && issueId===accessTopic.id) && body.trim() === autoBody.current.trim())) return;
              setError("");
              setBusy(true);
              try {
                const ticket = await createTicket(
                  subject,
                  routedDepartment(department, resource?.kind, category),
                  body,
                  {
                    debtId: debt?.id,
                    resourceId: resource?.id,
                    resourceKind: resource?.kind,
                    issueId,
                    serviceCategory: category,
                  },
                  reference?.id,
                  files,
                  linkedInvoice?.id,
                  followsTransfer ? {commissionTransferId:transferId,confirmDuplicate:confirmedTicket} : undefined,
                );
                onSubmit(ticket.id);
              } catch (e) {
                setError((e as Error).message);
                if (followsTransfer) setTransferRevision(value => value+1);
              } finally {
                setBusy(false);
              }
            }}
          >
            <div className="rounded-xl bg-muted p-4 text-sm space-y-1">
              <p>
                <strong>{s("سرویس: ", "Service: ")}</strong>
                {debt?.service_id || resource?.name || s("درخواست عمومی", "General request")}
              </p>
              <p>
                <strong>{s("دپارتمان: ", "Department: ")}</strong>
                {deptLabel(department)}
              </p>
              {debt && <div className="space-y-1 break-words">
                <p>{s("شناسه بدهی","Charge ID")} · <bdi>{n(debt.id)}</bdi></p>
                <p>{s("مبلغ اولیه","Original charge")} · {rawMoney(debt.original)} · {s("مانده","Outstanding")} · {rawMoney(debt.outstanding)}</p>
                <p>{s("ثبت اعتراض مبلغ یا وضعیت بدهی را تغییر نمی‌دهد.","Submitting a dispute does not change the balance or charge status.")}</p>
              </div>}
              {followsTransfer && <p><strong>{s("نوع درخواست: ","Request type: ")}</strong>{s(...commissionTransferSubject)}</p>}
              {reference && <p>{s("تیکت مرجع: ", "Reference ticket: ")}<bdi dir="ltr" className="me-2">{n(reference.number)}</bdi>{reference.subject}</p>}
              {linkedInvoice && <p>{s("صورتحساب مرتبط: ", "Linked invoice: ")}<bdi dir="ltr">{n(linkedInvoice.id)}</bdi></p>}
            </div>
            {linkedInvoice && <TicketReferencePicker value={reference} onChange={setReference} />}
            {followsTransfer && (
              <section className="space-y-4 rounded-xl border p-4">
                {!seededTransfer && <CommissionTransferSearch selectedId={transferId} disabled={busy}
                  onSelect={id => { setTransferId(id); setError(""); }} />}
                {transferError && (
                  <div className="flex flex-wrap gap-2 items-center">
                    <p role="alert">{s("رسید انتقال در دسترس نیست.","The transfer receipt is unavailable.")}</p>
                    <Button type="button" variant="outline" onClick={() => setTransferRevision(value => value+1)}>
                      {s("تلاش دوباره","Try again")}
                    </Button>
                  </div>
                )}
                {transferId && !transfer && !transferError && <p role="status">{s("دریافت رسید…","Opening receipt…")}</p>}
                {transfer?.receipt.id === transferId && <CommissionReceiptDetails receipt={transfer.receipt} />}
                {openTransferTicket && transfer?.receipt.id === transferId && (
                  <div className="space-y-3 rounded-xl border bg-muted p-3 text-sm">
                    <p>{s("برای این انتقال تیکت باز دارید. می‌توانید همان درخواست را ادامه دهید.","You have an open ticket for this transfer. You can continue in that ticket.")}</p>
                    <CommissionTicketLink {...openTransferTicket} onView={id=>guard(()=>onViewTicket(id))} />
                    <label className="flex items-center gap-2">
                      <input type="checkbox" disabled={busy} checked={confirmedTicket === openTransferTicket.id}
                        onChange={event => setConfirmedTicket(event.target.checked ? openTransferTicket.id : undefined)} />
                      {s("با وجود تیکت باز، به درخواست جدید نیاز دارم.","I need to create a new request anyway.")}
                    </label>
                  </div>
                )}
              </section>
            )}
            <Label className="block space-y-2">
              {s("موضوع", "Subject")}
              <Input
                required
                minLength={3}
                maxLength={200}
                autoFocus={!!accessTopic || !!bankDemo}
                value={displayText(subject,fa)}
                onChange={(e) => setSubject(textEdit(subject,fa,e.currentTarget))}
              />
            </Label>
            <Label className="block space-y-2">
              {s("متن درخواست", "Your message")}
              <Textarea
                required
                minLength={5}
                maxLength={12000}
                rows={7}
                placeholder={s(
                  "شرح مشکل، زمان شروع، متن خطا و کارهایی که امتحان کرده‌اید…",
                  "Describe the issue, when it started, the error and what you tried…",
                )}
                value={displayText(body,fa)}
                onChange={(e) => setBody(textEdit(body,fa,e.currentTarget))}
              />
            </Label>
            {suggestion && (!followsTransfer || (!!transfer && !body.includes(suggestion))) && <Button type="button" variant="outline" onClick={() => {
              setBody((previous) => previous.trimEnd() + "\n\n" + suggestion);
              setSuggestion("");
            }}>{followsTransfer ? s("افزودن اطلاعات رسید به متن فعلی","Append receipt details to your message")
              : s("افزودن راهنمای موضوع به متن فعلی","Append topic prompts to your message")}</Button>}
            <p className="text-xs text-muted-foreground">
              {followsTransfer
                ? s("شمارهٔ کامل حساب بانکی، رمز، کد یک‌بارمصرف یا کلید محرمانه را در تیکت وارد نکنید.",
                    "Keep full bank account numbers, passwords, one-time codes and secret keys out of the ticket.")
                : s("رمز عبور، کد یک‌بارمصرف یا کلید محرمانه را در تیکت نفرستید.",
                    "Do not include passwords, one-time codes or secret keys.")}
            </p>
            <TicketAttachmentPicker files={files} onChange={setFiles} busy={busy} />
            <div className="flex gap-3 flex-wrap">
              <Button
                type="button"
                disabled={busy}
                variant="outline"
                onClick={() => seededTransfer || debt ? leave() : move(1)}
              >
                {seededTransfer || debt ? s("انصراف","Cancel") : s("مرحله قبل", "Previous step")}
              </Button>
              <Button
                disabled={
                  busy || !canSubmitTransfer || subject.trim().length < 3 || body.trim().length < 5 ||
                  (!followsTransfer && !(accessTopic && department==="security" && issueId===accessTopic.id) && body.trim() === autoBody.current.trim())
                }
              >
                {busy
                  ? s("در حال ثبت…", "Submitting…")
                  : s("ثبت تیکت", "Create ticket")}
              </Button>
            </div>
            {error && (
              <p role="alert" className="text-red-600">
                {error}
              </p>
            )}
          </form>
        )}
      </div>
    </div>
  );
}
