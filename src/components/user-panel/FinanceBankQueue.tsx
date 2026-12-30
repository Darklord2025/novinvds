import { panelStamp } from "@/lib/panel-date";
import {DebtQueue} from "./DebtOverview";
import { useEffect, useRef, useState } from "react";
import { usePanelData } from "@/contexts/PanelDataContext";
import { usePanelCopy, PanelHeading } from "./PanelPrimitives";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import BackButton from "./BackButton";
import { normalizeDigits } from "@/lib/localized-number";

type Row = {id:string; kind:"bank-verification"|"bank-deposit"|"withdraw"; status:"pending"|"approved";
  data:{iban?:string; amountToman?:number; destination?:string;reference?:string;
    receiptTicketId?:string;receiptTicketNumber?:number;
    receipt?:{paymentAt:string;lastFour:string;notes?:string}}};

const emptyEvidence = {
  evidenceReference:"",externalId:"",iban:"",amount:"",destination:"",reference:"",
  ownerKind:"personal",legalId:"",bankOwnerId:"",representativeId:"",rejectionReason:"",
};

export default function FinanceBankQueue({onBack,onViewTicket}:{onBack:()=>void;onViewTicket?:(id:string)=>void}) {
  const {action,preview,data,ready} = usePanelData();
  const canReview=preview || !!data.financeReview;
  const {s,rawMoney:money,n} = usePanelCopy();
  const [paymentId,setPaymentId]=useState("");
  const [payment,setPayment]=useState<{network:string;state:string;quotedToman:number;postingMatched:boolean|null}>();
  const [looking,setLooking]=useState(false);
  const [merchantStatus,setMerchantStatus]=useState<"APPROVED"|"DISABLED"|"PENDING_APPROVAL">();
  const [rows,setRows] = useState<Row[]>();
  const [selected,setSelected] = useState<Row>();
  const [evidence,setEvidence] = useState(emptyEvidence);
  const [busy,setBusy] = useState(false);
  const [message,setMessage] = useState("");
  const [error,setError] = useState("");
  const [advice,setAdvice] = useState("");
  const actionRef = useRef(action);
  actionRef.current = action;

  async function load() {
    const result = await actionRef.current("finance-bank-requests-v1",{});
    setRows(result.requests);
    setMerchantStatus(result.merchantStatus);
  }
  useEffect(() => {
    if(canReview)void load().catch((failure) => setError((failure as Error).message));
  }, [canReview]);

  function input(key:keyof typeof emptyEvidence,label:string) {
    return <label className="grid gap-1 text-sm" key={key}>{label}
      <Input dir="ltr" value={evidence[key]} maxLength={200}
        onChange={(event) => setEvidence((value) => ({...value,[key]:normalizeDigits(event.target.value)}))} />
    </label>;
  }

  function choose(row:Row) {
    setSelected(row);
    setEvidence(emptyEvidence);
    setError("");
    setMessage("");
    setAdvice("");
  }

  async function act(operation:"approve"|"reject"|"settle"|"advice") {
    if (!selected || busy) return;
    setBusy(true);
    setError("");
    setAdvice("");
    const amountToman = evidence.amount ? Number(evidence.amount) : null;
    const base = {requestId:selected.id,evidenceReference:evidence.evidenceReference,
      iban:evidence.iban || null,amountToman,destination:evidence.destination || null,reference:evidence.reference || null};
    try {
      if (operation === "advice") {
        const result = await action("finance-bank-advice-v1",base);
        const label:Record<string,string> = {
          approve:s("قابل بررسی برای تأیید","Ready for review"),
          reject:s("مغایرت دارد","Mismatch"),
          escalate:s("به بررسی بیشتر نیاز دارد","Needs further review"),
        };
        setAdvice(label[result.advice.recommendation] ?? label.escalate);
        return;
      }
      if (operation === "settle") {
        await action("finance-reconcile-bank-v1",{evidence:{...base,version:1,status:"settled",externalId:evidence.externalId}});
      } else {
        await action("finance-review-bank-v1",{...base,decision:operation === "approve" ? "approved" : "rejected",
          rejectionReason:operation==="reject" && selected.kind==="bank-deposit" ? evidence.rejectionReason : undefined,
          ownerKind:evidence.ownerKind,legalId:evidence.legalId || null,bankOwnerId:evidence.bankOwnerId || null,
          representativeId:evidence.representativeId || null});
      }
      await load();
      setSelected(undefined);
      setMessage(operation === "settle" ? s("تسویه در دفترکل ثبت شد.","Settlement posted to the ledger.")
        : s("نتیجهٔ بررسی ثبت شد.","Review decision recorded."));
    } catch (failure) {
      setError((failure as Error).message);
    } finally { setBusy(false); }
  }

  if(!canReview)return <p role="status">{ready?s("این صفحه فقط برای کارمند مجاز امور مالی در دسترس است.","This page is available to authorized finance staff."):s("در حال بررسی مجوز دسترسی…","Checking access…")}</p>;
  return <div className="space-y-5">
    {!preview&&data.credit&&<DebtQueue/>}
    <PanelHeading title={s("صف بررسی امور مالی","Finance review queue")}
      action={<BackButton variant="outline" onClick={onBack}>{s("بازگشت به کیف پول","Back to wallet")}</BackButton>} />
    {data.financeReview && !preview && <form className="grid gap-3 rounded-xl border bg-card p-4" onSubmit={async e=>{
      e.preventDefault();setLooking(true);setError("");setPayment(undefined);
      try{setPayment(await action("payment-reconciliation-v1",{requestId:paymentId.trim()}));}catch{setError(s("درخواست پیدا نشد یا امکان تطبیق آن وجود ندارد.","Request unavailable for reconciliation."));}finally{setLooking(false);}
    }}>
      {merchantStatus && <p>FaucetPay Merchant · {merchantStatus==="APPROVED" ? s("پذیرندگی پیکربندی شده","Merchant configured") : merchantStatus==="PENDING_APPROVAL" ? s("در انتظار تأیید پذیرندگی","Awaiting merchant approval") : s("غیرفعال","Disabled")}</p>}
      <label>{s("تطبیق پرداخت رمزارزی با شناسه درخواست","Reconcile a crypto payment by request ID")}<Input dir="ltr" required value={paymentId} disabled={looking} onChange={e=>{setPaymentId(e.target.value);setPayment(undefined);}}/></label>
      <Button disabled={looking} type="submit">{s("بررسی ثبت حسابداری","Check accounting entry")}</Button>
      {payment && <output>{payment.network} · {money(payment.quotedToman)} · {payment.state} · {payment.postingMatched===true?s("ثبت حسابداری تطبیق دارد","Accounting matched"):payment.postingMatched===false?s("مغایرت حسابداری","Accounting mismatch"):s("تسویه ثبت نشده","Settlement pending")}</output>}
    </form>}
    {preview && <p className="rounded-lg border bg-amber-500/10 p-3 text-sm">
      {s("صف آزمایشی با نقش کارمند مالی و مدرک نمونه.","Sandbox queue with a sample finance reviewer and evidence.")}
    </p>}
    {message && <p role="status" className="font-medium">{message}</p>}
    {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
    {rows && !rows.length && <p>{s("درخواستی در صف بررسی یا تسویه نیست.","No requests are awaiting review or settlement.")}</p>}
    <ul className="grid grid-cols-1 gap-2">{rows?.map((row) => <li key={row.id}
      className="flex flex-wrap items-center justify-between gap-3 rounded-xl border bg-card p-4">
      <div className="min-w-0 [overflow-wrap:anywhere]">
        <p className="font-medium">{row.kind==="bank-verification" ? s("مالکیت حساب بانکی","Bank ownership")
          : row.kind==="bank-deposit" ? s("واریز بانکی","Bank deposit") : s("برداشت","Withdrawal")}
          {row.data.amountToman ? " · "+money(row.data.amountToman) : ""}</p>
        <p className="text-sm text-muted-foreground">
          {row.status==="approved" ? s("در انتظار تسویه","Awaiting settlement") : s("در انتظار بررسی","Awaiting review")}
          {row.data.reference && <> · <bdi dir="ltr">{row.data.reference}</bdi></>}
          {row.data.receiptTicketNumber && <> · {s("تیکت رسید","Receipt ticket")} {n(row.data.receiptTicketNumber)}</>}
        </p>
      </div>
      <Button variant="outline" disabled={busy} onClick={() => choose(row)}>{s("باز کردن درخواست","Open request")}</Button>
    </li>)}</ul>
    {selected && <section aria-label={s("مدرک بانکی","Bank evidence")} className="rounded-xl border bg-card p-4 space-y-4">
      <h2 className="font-semibold">{s("مدرک بررسی یا تسویه","Review or settlement evidence")}</h2>
      <p className="text-sm text-muted-foreground">{s("مقادیر را از مدرک مستقل بانک وارد کنید.","Enter the values from independent bank evidence.")}</p>
      {selected.data.receipt && <div className="space-y-2 rounded-lg border bg-muted/40 p-3 text-sm">
        <p className="font-medium">{s("اطلاعات اعلام‌شده توسط مشتری","Customer-reported details")}</p>
        <p>{s("زمان پرداخت","Payment time")} · <time dateTime={selected.data.receipt.paymentAt}>
          {panelStamp(new Date(selected.data.receipt.paymentAt),s("fa-IR","en-GB"))}
        </time></p>
        <p>{s("چهار رقم پایانی حساب مبدأ","Sender account ending")} · <bdi>{n(selected.data.receipt.lastFour)}</bdi></p>
        {selected.data.receipt.notes && <p className="whitespace-pre-wrap break-words">{selected.data.receipt.notes}</p>}
        {selected.data.receiptTicketId && (preview
          ? data.tickets.some(ticket=>ticket.id===selected.data.receiptTicketId) && onViewTicket &&
            <Button variant="link" className="h-auto p-0" onClick={()=>onViewTicket(selected.data.receiptTicketId!)}>
              {s("مشاهدهٔ پیوست رسید","View receipt attachment")}
            </Button>
          : <a className="font-medium text-primary underline underline-offset-4"
            href={"/user-panel?tab=ticket-details&ticket=" + encodeURIComponent(selected.data.receiptTicketId)}>
            {s("مشاهدهٔ پیوست رسید","View receipt attachment")}
          </a>)}
      </div>}
      {preview && <Button variant="outline" onClick={() => setEvidence({...emptyEvidence,
        evidenceReference:"TEST-review-verified",externalId:"test-bank:"+selected.id,
        iban:selected.data.iban ?? "",amount:String(selected.data.amountToman ?? ""),
        destination:selected.data.destination ?? "",reference:selected.data.reference ?? "",
        legalId:"0000000000",bankOwnerId:"0000000000",
      })}>{s("پر کردن مدرک نمونه","Fill sample evidence")}</Button>}
      <div className="grid sm:grid-cols-2 gap-3">
        {selected.status==="approved" ? input("externalId",s("شناسهٔ مستقل تسویه","Independent settlement ID"))
          : input("evidenceReference",s("شناسهٔ مدرک بررسی","Review evidence ID"))}
        {input("iban",s("شبای تأییدشده","Verified IBAN"))}
        {selected.kind==="bank-verification" ? <>
          <label className="grid gap-1 text-sm">{s("نوع مالک","Owner type")}
            <select className="rounded-md border bg-background px-3 py-2" value={evidence.ownerKind}
              onChange={(event) => setEvidence((value) => ({...value,ownerKind:event.target.value}))}>
              <option value="personal">{s("حقیقی","Individual")}</option>
              <option value="company">{s("حقوقی","Company")}</option>
            </select>
          </label>
          {input("legalId",s("شناسهٔ ملی مالک حساب کاربری","Verified account identity"))}
          {input("bankOwnerId",s("شناسهٔ ملی مالک بانکی","Verified bank owner identity"))}
          {evidence.ownerKind==="company" && input("representativeId",s("کد ملی نماینده","Representative identity"))}
        </> : input("amount",s("مبلغ ثبت‌شده در بانک (تومان)","Bank amount (Toman)"))}
        {selected.kind==="bank-deposit" && <>
          {input("destination",s("شناسهٔ مقصد پرداخت","Payment destination reference"))}
          {input("reference",s("شماره پیگیری بانک","Bank tracking number"))}
          {selected.status==="pending" && <label className="grid gap-1 text-sm">
            {s("دلیل عمومی رد (فقط هنگام رد درخواست)","Customer-facing rejection reason (for rejection only)")}
            <select className="rounded-md border bg-background p-2" value={evidence.rejectionReason}
              onChange={event=>setEvidence(previous=>({...previous,rejectionReason:event.target.value}))}>
              <option value="">{s("انتخاب دلیل","Select a reason")}</option>
              <option value="amount_mismatch">{s("مغایرت مبلغ","Amount mismatch")}</option>
              <option value="account_mismatch">{s("عدم تأیید مالکیت حساب","Account ownership not verified")}</option>
              <option value="evidence_unverified">{s("عدم تطبیق مدرک","Bank evidence could not be reconciled")}</option>
            </select>
          </label>}
        </>}
      </div>
      {advice && <p role="status">{s("نتیجهٔ بررسی خودکار","Advisory check")} · {advice}</p>}
      <div className="flex flex-wrap gap-2">
        {selected.status==="approved" ? <Button disabled={busy || !evidence.externalId} onClick={() => void act("settle")}>
          {s("ثبت تسویه","Post settlement")}
        </Button> : <>
          <Button variant="outline" disabled={busy} onClick={() => void act("advice")}>{s("بررسی تطبیق","Check evidence")}</Button>
          <Button disabled={busy || !evidence.evidenceReference} onClick={() => void act("approve")}>{s("تأیید بررسی","Approve review")}</Button>
          <Button variant="outline" disabled={busy || !evidence.evidenceReference || selected.kind==="bank-deposit" && !evidence.rejectionReason}
            onClick={() => void act("reject")}>{s("رد درخواست","Reject request")}</Button>
        </>}
        <Button variant="ghost" disabled={busy} onClick={() => setSelected(undefined)}>{s("بستن","Close")}</Button>
      </div>
    </section>}
  </div>;
}
