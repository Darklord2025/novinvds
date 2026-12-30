import { panelStamp } from "@/lib/panel-date";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { usePanelData } from "@/contexts/PanelDataContext";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { usePanelCopy } from "./PanelPrimitives";
import { backupSchedule,backupFrequencies,destructiveRecovery,recoveryCounts,usableRecoveryPoint,type ScheduleFrequency } from "../../../supabase/functions/_shared/infrastructure-review";
import { normalizeDigits } from "@/lib/localized-number";
import type { IpOperation, readIpReview, readRecoveryReview } from "../../../supabase/functions/_shared/infrastructure-review";

type Review = ReturnType<typeof readIpReview> & {quoteId?:string};
type RecoveryQuote = {quoteId:string;priceToman:number;expiresAt:string;operation:string;kind:"snapshot"|"backup";schedule?:BackupSchedule;driveId?:string;pointId?:string;days?:number};
export type Recovery = ReturnType<typeof readRecoveryReview> & {recoveryDestructiveEnabled?:boolean;operationsEnabled?:boolean};
type FundingShortfall = {status:"insufficient_funds"|"awaiting_funds";shortfallToman:number};
type BackupSchedule = ReturnType<typeof backupSchedule>;

export function FundingContinuation({funding,authorize,busy}:{funding:FundingShortfall;authorize:()=>void;busy:boolean}) {
  const {s,rawMoney:money} = usePanelCopy();
  return <div className="rounded-xl border p-3 space-y-2 text-sm">
    <p>{s("کسری موجودی","Wallet shortfall")} · {money(funding.shortfallToman)}</p>
    {funding.status==="awaiting_funds" ? <div className="space-y-2">
      <p>{s("پس از شارژ تأییدشده، همین استعلام در صورت اعتبار دوباره بررسی می‌شود.",
        "After verified funding, this quote will be checked again while it remains valid.")}</p>
      <Button asChild size="sm"><a href="/user-panel?tab=wallet-topup">{s("افزایش موجودی","Add funds")}</a></Button>
    </div> : <Button size="sm" disabled={busy} onClick={authorize}>
      {s("ادامهٔ خودکار پس از افزایش موجودی","Continue automatically after funding")}
    </Button>}
  </div>;
}

const selectionClass = "w-full rounded-md border bg-background px-3 py-2 text-sm sm:w-auto";

const frequencyNames:Record<ScheduleFrequency,[string,string]>={
  "15min":["هر ۱۵ دقیقه","Every 15 minutes"],hourly:["هر ساعت","Hourly"],"4hour":["هر ۴ ساعت","Every 4 hours"],
  "12hour":["هر ۱۲ ساعت","Every 12 hours"],daily:["روزانه","Daily"],weekly:["هفتگی","Weekly"],monthly:["ماهانه","Monthly"],
};

function BackupScheduleEditor({initial,busy,frequencies=backupFrequencies,onSchedule}:{
  initial:BackupSchedule|null;busy:boolean;frequencies?:ScheduleFrequency[];onSchedule:(schedule:BackupSchedule)=>void;
}) {
  const {s,n}=usePanelCopy();
  const [frequency,setFrequency]=useState(initial?.frequency ?? frequencies[0]);
  const [time,setTime]=useState(initial?.time ?? "02:00");
  const [timezone,setTimezone]=useState(initial?.timezone ?? Intl.DateTimeFormat().resolvedOptions().timeZone ?? "UTC");
  const [weekday,setWeekday]=useState(initial?.weekday ?? 0);
  const [monthday,setMonthday]=useState(initial?.monthday ?? 1);
  const [error,setError]=useState(false);
  const weekdays=[s("یکشنبه","Sunday"),s("دوشنبه","Monday"),s("سه‌شنبه","Tuesday"),
    s("چهارشنبه","Wednesday"),s("پنجشنبه","Thursday"),s("جمعه","Friday"),s("شنبه","Saturday")];
  return <form className="space-y-2 rounded-lg border p-3" onSubmit={event=>{
    event.preventDefault();
    try {const schedule=backupSchedule({frequency,time,timezone,weekday:frequency==="weekly"?weekday:null,
      monthday:frequency==="monthly"?monthday:null},frequencies);
      setError(false);onSchedule(schedule);
    } catch {setError(true);}
  }}>
    <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
      <label className="grid gap-1 text-sm">{s("تناوب اجرا","Frequency")}
        <select className={selectionClass} value={frequency} onChange={event=>setFrequency(event.target.value as BackupSchedule["frequency"])}>
          {frequencies.map(value=><option key={value} value={value}>{s(...frequencyNames[value])}</option>)}
        </select>
      </label>
      {frequency==="weekly"&&<label className="grid gap-1 text-sm">{s("روز هفته","Weekday")}
        <select className={selectionClass} value={weekday} onChange={event=>setWeekday(Number(event.target.value))}>
          {weekdays.map((name,index)=><option key={index} value={index}>{name}</option>)}
        </select>
      </label>}
      {frequency==="monthly" && <label className="grid gap-1 text-sm">{s("روز ماه میلادی","Day of the month")}
        <select className={selectionClass} value={monthday} onChange={event=>setMonthday(Number(event.target.value))}>
          {Array.from({length:31},(_,i)=><option key={i+1} value={i+1}>{n(i+1)}</option>)}
        </select></label>}
      <label className="grid gap-1 text-sm">{s("ساعت اجرا یا شروع دوره","Run or interval start time")}
        <Input type="time" dir="ltr" required value={time} onChange={event=>setTime(event.target.value)}/>
      </label>
      <label className="grid gap-1 text-sm">{s("منطقه زمانی","Time zone")}
        <Input type="text" dir="ltr" required maxLength={64} placeholder="Asia/Tehran" value={timezone} onChange={event=>setTimezone(event.target.value)}/>
      </label>
    </div>
    {error&&<p role="alert" className="text-sm text-destructive">{s("زمان یا منطقه زمانی معتبر نیست.","Enter a valid time and IANA time zone.")}</p>}
    <Button size="sm" type="submit" disabled={busy}>{s("استعلام هزینه زمان‌بندی","Quote schedule")}</Button>
  </form>;
}

function operationAccepted(status:unknown) {
  return ["completed","pending","processing","provider-pending","review-required"].some(value=>value===status);
}

const recoveryActions:Record<string,[string,string]>={
  create:["ایجاد","Create"],delete:["حذف","Delete"],restore:["بازیابی","Restore"],promote:["ساخت دیسک","Create drive"],
  schedule:["تنظیم زمان‌بندی","Set schedule"],"disable-schedule":["لغو زمان‌بندی","Disable schedule"],
};

export function InfrastructureStatus({serviceId,kind,label,renderExtra,productKind}:{
  serviceId:string;kind:"ip-operation"|"recovery-operation"|"device-operation";
  productKind?:"snapshot"|"backup";
  label?:(operation:string|undefined)=>string|undefined;
  renderExtra?:(id:string,status:string)=>ReactNode;
}) {
  const {data,refresh,action} = usePanelData();
  const {s,fa,rawMoney} = usePanelCopy();
  const [limit,setLimit]=useState(8);
  const [cancelling,setCancelling] = useState(false);
  const [error,setError] = useState("");
  const requests = data.requests.filter((row) => row.kind === kind && row.serviceId === serviceId &&
    (!productKind || row.operation?.startsWith(productKind+":"))).sort((a,b)=>Date.parse(b.createdAt)-Date.parse(a.createdAt));
  const recoveryLabel=(operation?:string)=>{
    const [product,actionName]=(operation??"").split(":");
    const name=recoveryActions[actionName];
    return name ? (product==="snapshot"?s("اسنپ‌شات","Snapshot"):s("پشتیبان","Backup"))+" · "+s(...name) : "";
  };
  const labels:Record<string,string> = {
    quoted:s("استعلام","Quoted"),
    pending:s("در صف اجرا","Queued"),
    awaiting_funds:s("در انتظار افزایش موجودی","Awaiting funding"),
    requote:s("استعلام تازه لازم است","A new quote is required"),
    processing:s("در حال اجرا","Processing"),
    "provider-pending":s("در انتظار نتیجهٔ ارائه‌دهنده","Waiting for provider"),
    "review-required":s("نیاز به بررسی","Needs review"),
    failed:s("ناموفق","Failed"),
    completed:s("انجام شد","Completed"),
    cancelled:s("لغو شد","Cancelled"),
  };
  if (!requests.length) return null;
  return <section className="rounded-xl border bg-card p-3 space-y-2">
    <h3 className="font-semibold text-sm">{s("وضعیت درخواست‌ها","Request status")}</h3>
    <ul className="space-y-1 text-sm">{requests.slice(0,limit).map((row) =>
      <li key={row.id} className="flex flex-wrap items-center gap-2"><bdi className="break-all">{row.id}</bdi>
        <span>{s("ثبت","Submitted")}</span><time dateTime={row.createdAt}>{panelStamp(new Date(row.createdAt),fa?"fa-IR":"en-US")}</time>
        {["completed","failed","cancelled"].includes(row.status) && row.deviceHistory?.filter(event=>event.status===row.status && Date.parse(event.at)>=Date.parse(row.createdAt)).slice(-1).map(event=>
          <time key={event.at} dateTime={event.at}>{s("پایان","Ended")} · {panelStamp(new Date(event.at),fa?"fa-IR":"en-US")} · {s("مدت","Duration")} {Math.round((Date.parse(event.at)-Date.parse(row.createdAt))/1000).toLocaleString(fa?"fa-IR":"en-US")} {s("ثانیه","seconds")}</time>)}
        {kind==="recovery-operation" && <>
          <span>{recoveryLabel(row.operation)}</span>
          {row.amountToman!=null && ["pending","processing","provider-pending","review-required","completed"].includes(row.status) &&
            <span>{row.status==="completed"?s("پرداخت‌شده","Paid"):s("رزروشده","Reserved")} · {rawMoney(row.amountToman)}</span>}
        </>}
        {label && <span>{label(row.operation)}</span>}<span>{labels[row.status] ?? row.status}</span>
        {row.status==="awaiting_funds" && <Button size="sm" variant="outline" disabled={cancelling}
          onClick={() => {
            setCancelling(true);setError("");
            void action("recovery-cancel-continuation-v1",{requestId:row.id})
              .catch((failure) => setError(failure.message)).finally(() => setCancelling(false));
          }}>{s("لغو ادامهٔ خودکار","Cancel automatic continuation")}</Button>}
        {kind!=="device-operation" && !!row.deviceHistory?.length && <details className="w-full text-xs">
          <summary className="cursor-pointer">{s("تاریخچه عملیات","Operation history")}</summary>
          <ol className="space-y-1 py-2">{row.deviceHistory.map(({at,status},index)=>
            <li key={index}>{labels[status]??status} · <time dateTime={at}>{panelStamp(new Date(at),fa?"fa-IR":"en-US")}</time></li>
          )}</ol>
        </details>}
        {renderExtra?.(row.id,row.status)}
      </li>)}</ul>
    {requests.length>limit && <Button size="sm" variant="outline" onClick={()=>setLimit(value=>value+8)}>{s("درخواست‌های بیشتر","More requests")}</Button>}
    {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
    <Button size="sm" variant="outline" onClick={() => void refresh()}>{s("به‌روزرسانی وضعیت","Refresh status")}</Button>
  </section>;
}

export function IpReview({ serviceId }: { serviceId: string }) {
  const { action, data, preview } = usePanelData();
  const { s, money, n, fa } = usePanelCopy();
  const [mode, setMode] = useState<IpOperation>("replace");
  const [target, setTarget] = useState("");
  const [review, setReview] = useState<Review>();
  const [resourceId, setResourceId] = useState("");
  const [result, setResult] = useState("");
  const [funding,setFunding]=useState<FundingShortfall>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  const servers = data.services.filter((item) => item.id !== serviceId &&
    ["vps","dedicated","cloud","hourly","multilocation"].includes(item.kind));

  async function reviewIp() {
    setError(false);
    setResult("");
    setFunding(undefined);
    setBusy(true);
    setReview(undefined);
    try {
      const quote:Review = await action("ip-review-v1", { serviceId, mode, targetServiceId: target });
      setResourceId(quote.resources[0]?.id ?? "");
      setReview(quote);
    } catch {
      setError(true);
    } finally {
      setBusy(false);
    }
  }
  async function confirm(continueAfterFunding = false) {
    if (busy || !review?.quoteId || !resourceId) return;
    setBusy(true);
    setError(false);
    try {
      const receipt = await action("ip-confirm-v1",{serviceId,quoteId:review.quoteId,resourceId,continueAfterFunding});
      if (receipt.status==="insufficient_funds" || receipt.status==="awaiting_funds") { setFunding(receipt); return; }
      setFunding(undefined);
      setReview(undefined);
      if (!operationAccepted(receipt.status)) {
        setError(true);
        return;
      }
      setResult(receipt.status === "completed"
        ? (preview ? s("عملیات IP آزمایشی انجام شد.","Preview IP operation completed.")
          : s("عملیات IP انجام شد.","IP operation completed."))
        : s("درخواست ثبت شد. وضعیت آن در همین بخش قابل پیگیری است.","The request was recorded. Track its status here."));
    } catch {
      setError(true);
    } finally { setBusy(false); }
  }
  return <section className="mt-4 rounded-xl border bg-card p-4 space-y-3">
    <h2 className="font-semibold">{s("مدیریت آدرس IP", "IP address management")}</h2>
    <div className="flex flex-wrap items-end gap-3">
      <label className="grid gap-1 text-sm">{s("نوع عملیات", "Operation")}
        <select className={selectionClass} value={mode} disabled={busy} onChange={(event) => {
          setMode(event.target.value as IpOperation);
          setReview(undefined);
          setError(false);
          setResult("");
        }}>
          <option value="buy">{s("خرید و رزرو IP","Buy and reserve an IP")}</option>
          <option value="add">{s("افزودن IP به این سرور","Attach an IP to this server")}</option>
          <option value="replace">{s("جایگزینی IP روی این سرور","Replace an IP on this server")}</option>
          <option value="reassign">{s("انتقال IP قابل جابه‌جایی","Reassign a movable IP")}</option>
        </select>
      </label>
      {mode === "buy" && <p className="basis-full text-sm text-muted-foreground">
        {s("آدرس به حساب شما رزرو می‌شود و اتصال آن عملیات جداگانه است.","A purchased address is reserved for your account. Attaching it is a separate operation.")}
      </p>}
      {mode === "add" && <p className="basis-full text-sm text-muted-foreground">
        {s("یک آدرس واجد شرایط حساب به این دستگاه اضافه می‌شود.","An eligible address from your account is attached to this device.")}
      </p>}
      {mode === "reassign" && <label className="grid gap-1 text-sm">{s("سرور مقصد","Destination server")}
        <select className={selectionClass} value={target} disabled={busy}
          onChange={(event) => { setTarget(event.target.value); setReview(undefined); setError(false); }}>
          <option value="">{s("سرویس را انتخاب کنید","Select a service")}</option>
          {servers.map((item) => <option value={item.id} key={item.id}>{item.name} · {item.id}</option>)}
        </select>
      </label>}
      {mode === "reassign" && <p className="basis-full text-sm text-muted-foreground">
        {s("انتقال فقط میان سرورهای همان ارائه‌دهنده و همان دیتاسنتر قابل بررسی است.",
          "Reassignment is available only between servers in the same provider and datacenter.")}
      </p>}
      <Button variant="outline" disabled={busy || (mode === "reassign" && !target)} onClick={reviewIp}>
        {busy ? s("در حال بررسی","Checking") : s("استعلام امکان و هزینه","Check eligibility and cost")}
      </Button>
    </div>
    {preview && <p className="text-sm text-muted-foreground">{s("آدرس‌ها و مسیر شبکه در این بخش آزمایشی‌اند.","Addresses and routing here are for testing.")}</p>}
    {result && <p role="status" className="text-sm text-emerald-700 dark:text-emerald-400">{result}</p>}
    {error && <p role="alert" className="text-sm text-destructive">{s("ارائه‌دهنده امکان عملیات، مسیر شبکه یا قیمت را تأیید نکرد.","The provider could not verify eligibility, routing or price.")}</p>}
    <InfrastructureStatus serviceId={serviceId} kind="ip-operation" />
    {review && <div className="space-y-2 text-sm" aria-live="polite">
      <label className="grid gap-1">{s("آدرس IP","IP address")}
        <select className={selectionClass} dir="ltr" value={resourceId} disabled={busy}
          onChange={(event) => setResourceId(event.target.value)}>
          {review.resources.map((item) => <option key={item.id} value={item.id}>{item.address}</option>)}
        </select>
      </label>
      <dl className="grid gap-2 sm:grid-cols-2">
        <div><dt>{s("هزینه","Cost")}</dt><dd>{money(review.costToman)}</dd></div>
        <div><dt>{s("قطعی مورد انتظار","Expected downtime")}</dt><dd>{n(review.downtimeSeconds)} {s("ثانیه","seconds")}</dd></div>
        <div><dt>{s("امکان بازگشت","Rollback")}</dt><dd>{{
          unavailable: s("در دسترس نیست","Unavailable"),
          "provider-approval": s("منوط به تأیید ارائه‌دهنده","Requires provider approval"),
          "within-window": s("فقط در بازهٔ اعلام‌شده توسط ارائه‌دهنده","Limited to the provider's rollback window"),
        }[review.rollback]}</dd></div>
        <div><dt>{s("اعتبار استعلام","Quote expires")}</dt><dd>{panelStamp(new Date(review.expiresAt),fa ? "fa-IR" : "en-US")}</dd></div>
      </dl>
      {funding && <FundingContinuation funding={funding} authorize={() => void confirm(true)} busy={busy} />}
      {review.quoteId ? <Button disabled={busy || !resourceId} onClick={() => void confirm()}>
        {s("تأیید عملیات IP","Confirm IP operation")}
      </Button> : <p className="text-muted-foreground">{s("ارائه‌دهنده برای این استعلام تأیید اجرایی صادر نکرد.","The provider did not issue an actionable quote.")}</p>}
    </div>}
  </section>;
}

export function RecoveryReview({ serviceId,productKind,createFrom }: { serviceId: string; productKind?:"snapshot"|"backup"; createFrom?:Recovery }) {
  const { action, preview } = usePanelData();
  const { s, money, rawMoney, n, fa } = usePanelCopy();
  const [review, setReview] = useState<Recovery>(createFrom);
  const [driveId,setDriveId]=useState("");
  const scheduleDrive=review?.snapshotScheduleDrives?.find(row=>row.driveId===driveId);
  const [days, setDays] = useState<Partial<Record<"snapshot"|"backup",string>>>({});
  const [quote, setQuote] = useState<RecoveryQuote>();
  const quotePanel=useRef<HTMLDivElement>(null);
  const [confirmPoint,setConfirmPoint]=useState("");
  const destructive=!!quote && destructiveRecovery(quote.operation);
  const mayChange=preview || review?.operationsEnabled===true;
  const mayDestroy=preview || review?.recoveryDestructiveEnabled===true;
  const [result, setResult] = useState("");
  const [funding,setFunding]=useState<FundingShortfall>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  const time = (date: string) => panelStamp(new Date(date),fa ? "fa-IR" : "en-US");
  const [expired,setExpired]=useState(false);
  useEffect(()=>{
    setExpired(false);
    if(!quote)return;
    quotePanel.current?.focus();
    const timeout=window.setTimeout(()=>setExpired(true),Math.max(0,Date.parse(quote.expiresAt)-Date.now()));
    return ()=>window.clearTimeout(timeout);
  },[quote]);
  function invalidateQuote(){
    setQuote(undefined);
    setConfirmPoint("");
    setFunding(undefined);
  }

  async function load() {
    setBusy(true);
    setError(false);
    invalidateQuote();
    setReview(undefined);
    setDays({});
    try {
      setReview(await action("recovery-review-v1", {serviceId}));
    } catch {
      setError(true);
    } finally {
      setBusy(false);
    }
  }

  async function requestQuote(kind: "snapshot"|"backup", operation: string, extra: Record<string,unknown> = {}) {
    setBusy(true);
    setError(false);
    setResult("");
    invalidateQuote();
    try {
      const reply = await action("recovery-quote-v1",{serviceId,kind,operation,...extra});
      setQuote({...reply,kind,operation,schedule:extra.schedule,driveId:extra.driveId,days:extra.days,pointId:extra.pointId});
    } catch { setError(true); }
    finally { setBusy(false); }
  }

  async function confirm(continueAfterFunding = false) {
    if (!quote || busy || expired || Date.parse(quote.expiresAt)<=Date.now() ||
      (destructive && (continueAfterFunding || (!preview && confirmPoint!==quote.pointId)))) return;
    setBusy(true);
    setError(false);
    try {
      const receipt = await action("recovery-confirm-v1",{serviceId,kind:quote.kind,quoteId:quote.quoteId,continueAfterFunding,confirmPoint});
      if (receipt.status==="insufficient_funds" || receipt.status==="awaiting_funds") { setFunding(receipt); return; }
      setFunding(undefined);
      setQuote(undefined);
      if (!operationAccepted(receipt.status)) {
        setError(true);
        return;
      }
      setResult(receipt.status === "completed"
        ? (preview ? s("عملیات بازیابی آزمایشی انجام شد.","Preview recovery operation completed.")
          : s("عملیات بازیابی انجام شد.","Recovery operation completed."))
        : s("درخواست ثبت شد. وضعیت آن در همین بخش قابل پیگیری است.","The request was recorded. Track its status here."));
      await load();
    } catch { setError(true); }
    finally { setBusy(false); }
  }

  return <section className="space-y-3 py-4">
    <Button variant="outline" disabled={busy} onClick={load}>
      {busy ? s("در حال دریافت","Checking") : s("بررسی وضعیت و تعرفه‌های بازیابی","Check recovery status and pricing")}
    </Button>
    {error && <p role="alert" className="text-sm text-destructive">{s("اطلاعات قابل تأیید از ارائه‌دهنده دریافت نشد.","Verified recovery details could not be retrieved.")}</p>}
    {result && <p role="status" className="text-sm text-emerald-700 dark:text-emerald-400">{result}</p>}
    <InfrastructureStatus serviceId={serviceId} kind="recovery-operation" productKind={productKind} />
    {review?.lastRestore && <p className="text-sm">{s("آخرین بازیابی این سرور","Last restore on this server")} · {time(review.lastRestore)}</p>}
    {review && !mayChange && <p className="text-sm text-muted-foreground">{s("عملیات بازیابی برای این سرویس غیرفعال است.","Recovery operations are disabled for this service.")}</p>}
    {quote && <div ref={quotePanel} tabIndex={-1} className="rounded-xl border bg-card p-4 space-y-3 scroll-mt-24" aria-live="polite">
      <h3 className="font-semibold">{quote.kind==="snapshot"?s("اسنپ‌شات","Snapshot"):s("پشتیبان","Backup")} · {s(...recoveryActions[quote.operation])}</h3>
      <p>{s("سرویس","Service")} · <bdi className="break-all">{serviceId}</bdi></p>
      {quote.pointId && <p>{s("نقطهٔ بازیابی","Recovery point")} · <bdi dir="ltr" className="break-all">{quote.pointId}</bdi></p>}
      <p>{s("هزینهٔ استعلام‌شده","Quoted cost")} · {rawMoney(quote.priceToman)}</p>
      {!preview && <p className="text-sm text-muted-foreground">{s("مبلغ با تأیید شما رزرو می‌شود و تنها پس از تأیید نتیجه کسر خواهد شد.","Funds are reserved on confirmation and charged only after the outcome is verified.")}</p>}
      {quote.driveId && <p>{s("دیسک اسنپ‌شات","Snapshot drive")} · <bdi>{quote.driveId}</bdi> · {quote.operation==="disable-schedule"?s("لغو زمان‌بندی","Disable schedule"):s("تنظیم زمان‌بندی","Set schedule")}</p>}
      {quote.days!==undefined && <p>{s("مدت نگهداری (روز)","Retention (days)")} · {n(quote.days)}</p>}
      {quote.schedule && <p className="text-sm">{s("زمان اجرا","Schedule")} ·
        {" "}{s(...frequencyNames[quote.schedule.frequency])}
        {quote.schedule.monthday!=null && " · "+s("روز ماه میلادی","Day of month")+" "+n(quote.schedule.monthday)}
        {quote.schedule.weekday!=null && " · "+new Intl.DateTimeFormat(fa?"fa-IR":"en-US",{weekday:"long",timeZone:"UTC"}).format(Date.UTC(2023,0,1+quote.schedule.weekday))}
        {" · "}<bdi>{quote.schedule.time} · {quote.schedule.timezone}</bdi>
      </p>}
      {destructive && <div className="space-y-2 text-sm text-amber-800 dark:text-amber-300">
        <p>{quote.operation==="delete"?s("حذف نقطهٔ بازیابی برگشت‌پذیر نیست.","Deleting this recovery point is irreversible."):
          s("بازیابی ممکن است داده‌های فعلی سرور را بازنویسی کند.","Restoring may overwrite the server’s current data.")}</p>
        {!preview && <label className="grid gap-1">{s("برای تأیید، شناسهٔ نقطهٔ بازیابی را وارد کنید.","Enter the recovery point ID to confirm.")}
          <Input dir="ltr" autoComplete="off" disabled={busy} value={confirmPoint} onChange={event=>setConfirmPoint(event.target.value)} />
        </label>}
      </div>}
      {!expired && funding && (destructive ? <p>{s("کسری موجودی","Wallet shortfall")} · {rawMoney(funding.shortfallToman)} ·
        <a className="underline" href="/user-panel?tab=wallet-topup">{s("افزایش موجودی و استعلام مجدد","Add funds and request a new quote")}</a></p> :
        <FundingContinuation funding={funding} authorize={()=>void confirm(true)} busy={busy}/>)}
      <p className="text-sm">{s("مهلت تأیید","Expires")} · {time(quote.expiresAt)}</p>
      {expired && <p role="alert">{s("مهلت تأیید پایان یافت. دوباره استعلام بگیرید.","This quote expired. Request a new quote.")}</p>}
      <div className="flex flex-wrap gap-2">
        <Button variant={destructive?"destructive":"default"} disabled={busy || expired || !!funding || (destructive && !preview && confirmPoint!==quote.pointId)}
          onClick={() => void confirm()}>{s("تأیید درخواست بازیابی","Confirm recovery request")}</Button>
        <Button disabled={busy} variant="outline" onClick={invalidateQuote}>{s("انصراف","Cancel")}</Button>
      </div>
    </div>}
    <fieldset disabled={busy || !!quote || !mayChange} className={productKind?"min-w-0 grid gap-3":"min-w-0 grid gap-3 xl:grid-cols-2"}>
      {(productKind?[productKind]:["snapshot","backup"] as const).map((kind) => {
        const product = review?.[kind];
        const retentionText=days[kind] ?? String(product?.defaultRetentionDays ?? "");
        const retention=Number(retentionText);
        const invalidRetention=!product || !Number.isSafeInteger(retention) || retention<product.minRetentionDays || retention>product.maxRetentionDays;
        const counts=product && recoveryCounts(product);
        return <article key={kind} className="rounded-xl border bg-card p-4 space-y-3">
          <h2 className="font-semibold">{kind === "snapshot" ? s("اسنپ‌شات","Snapshots") : s("نسخهٔ پشتیبان","Backups")}</h2>
          {!product || !counts ? <p className="text-sm text-muted-foreground">
            {review ? s("برای این سرویس در دسترس نیست.","Unavailable for this service.")
              : s("هنوز وضعیت تأییدشده‌ای دریافت نشده است.","Verified status has not been retrieved.")}
          </p> : <>
            <p className="text-sm">{s("هزینهٔ اولیه","Initial price")} · {money(product.initialPriceToman)}</p>
            <p className="text-sm">{s("هزینهٔ روزانهٔ نگهداشت","Daily retention price")} · {money(product.retentionPriceTomanPerDay)}</p>
            <p className="text-sm">{s("حداقل و حداکثر تعداد","Minimum and maximum points")} · {n(product.minPoints)} – {n(product.maxPoints)}</p>
            <p className="text-sm">{s("ظرفیت اشغال‌شده","Occupied slots")} · {n(counts.occupied)} / {n(product.maxPoints)} · {s("نقاط معتبر","Valid points")} · {n(counts.usable)}</p>
            <p className="text-sm">{s("پاک‌سازی خودکار توسط ارائه‌دهنده","Automatic provider cleanup")} · {
              product.automaticCleanup==null ? s("تأیید نشده","Unverified") : product.automaticCleanup ? s("فعال","Enabled") : s("غیرفعال","Disabled")}</p>
            {product.lastCleanupAt && <p className="text-sm">{s("آخرین پاک‌سازی","Last cleanup")} · {time(product.lastCleanupAt)}</p>}
            <p className="text-sm">{s("روز نگهداشت (حداقل، پیش‌فرض، حداکثر)","Retention days (minimum, default, maximum)")} · {n(product.minRetentionDays)} / {n(product.defaultRetentionDays)} / {n(product.maxRetentionDays)}</p>
            <label className="grid gap-1 text-sm">{s("مدت نگهداشت (روز)","Retention (days)")}
              <Input inputMode="numeric" value={n(retentionText)} disabled={busy} aria-invalid={invalidRetention}
                onChange={(event) => {const value=normalizeDigits(event.target.value);if(/^\d{0,16}$/.test(value))setDays(values=>({...values,[kind]:value}));}}/>
            </label>
            {invalidRetention && <p role="alert" className="text-sm text-destructive">{s("مدت نگهداری باید در محدودهٔ اعلام‌شده باشد.","Enter a retention period within the specified range.")}</p>}
            {!counts.canCreate && <p role="status" className="text-sm">{s("ظرفیت ثبت نقطهٔ جدید تکمیل است.","The recovery point limit has been reached.")}</p>}
            <div className="flex flex-wrap gap-2">
              <Button size="sm" disabled={busy || invalidRetention || !counts.canCreate} onClick={() => void requestQuote(kind,"create",{days:retention})}>
                {kind === "snapshot" ? s("ساخت اسنپ‌شات","Create snapshot") : s("ساخت بکاپ","Create backup")}
              </Button>
              {!createFrom && kind === "backup" && (review?.scheduleDays || (!review?.customScheduling && (preview || review?.backupScheduling))) && <Button size="sm" variant="outline" disabled={busy || (!review?.scheduleDays && invalidRetention)}
                onClick={() => void requestQuote(kind,review?.scheduleDays ? "disable-schedule" : "schedule",review?.scheduleDays ? {} : {days:retention})}>
                {review?.scheduleDays ? s("لغو زمان‌بندی","Disable schedule") : s("تنظیم بکاپ روزانه","Schedule daily backup")}
              </Button>}
            </div>
            {!createFrom && <>
            {kind==="backup" && !preview && !review?.backupScheduling && !review?.scheduleDays &&
              <p className="text-sm text-muted-foreground">{s("امکان زمان‌بندی پشتیبان تأیید نشده است.","Backup scheduling is not verified for this service.")}</p>}
            {kind==="snapshot" && !!review?.snapshotScheduleDrives?.length && <div className="space-y-2">
              <label className="grid gap-1 text-sm">{s("دیسک برای زمان‌بندی اسنپ‌شات","Drive for scheduled snapshots")}
                <select className={selectionClass} value={scheduleDrive?.driveId ?? ""} disabled={busy} onChange={event=>{setDriveId(event.target.value);setQuote(undefined);setFunding(undefined);}}>
                  <option value="">{s("انتخاب دیسک","Choose a drive")}</option>
                  {review.snapshotScheduleDrives.map(row=><option key={row.driveId} value={row.driveId}>{row.driveId}</option>)}
                </select>
              </label>
              {scheduleDrive && <>
                {scheduleDrive.days!=null && <p>{s("نگهداری زمان‌بندی فعلی (روز)","Current scheduled retention (days)")} · {n(scheduleDrive.days)}</p>}
                <BackupScheduleEditor key={JSON.stringify(scheduleDrive)} initial={scheduleDrive.schedule} frequencies={scheduleDrive.frequencies} busy={busy || invalidRetention}
                  onSchedule={schedule=>void requestQuote(kind,"schedule",{driveId:scheduleDrive.driveId,days:retention,schedule})}/>
                {scheduleDrive.schedule && <Button variant="outline" disabled={busy} onClick={()=>void requestQuote(kind,"disable-schedule",{driveId:scheduleDrive.driveId})}>{s("لغو زمان‌بندی دیسک","Disable drive schedule")}</Button>}
              </>}
            </div>}
            {kind==="backup" && review?.customScheduling && <BackupScheduleEditor
              key={JSON.stringify(review.scheduleSettings)} initial={review.scheduleSettings} busy={busy || invalidRetention}
              onSchedule={schedule=>void requestQuote(kind,"schedule",{days:retention,schedule})}/>}
            {kind==="backup" && review?.lastBackupSuccess && <p className="text-sm">{s("آخرین بکاپ موفق","Last successful backup")} · {time(review.lastBackupSuccess)} · <bdi className="break-all">{review.lastBackupPointId}</bdi></p>}
            {kind==="backup" && review?.lastBackupStatus && <p className="text-sm">{s("آخرین اجرا","Last run")} · {{
              succeeded:s("موفق","Succeeded"),failed:s("ناموفق","Failed"),running:s("در حال اجرا","Running"),
              unverified:s("نقطهٔ بازیابی معتبر تأیید نشده است.","No valid recovery point was verified."),
            }[review.lastBackupStatus]}</p>}
            {kind === "backup" && review?.scheduleDays && <p className="text-sm">
              {preview?s("زمان‌بندی آزمایشی بکاپ روزانه ذخیره شد","Preview daily backup schedule saved"):
                review.scheduleSettings?s("زمان‌بندی بکاپ فعال است","Backup schedule is enabled"):s("بکاپ روزانه فعال است","Daily backup is enabled")}
                {" · "}{n(review.scheduleDays)} {s("روز نگهداشت","days of retention")}
              {preview && <Button size="sm" className="ms-2" variant="outline" disabled={busy}
                onClick={() => void requestQuote(kind,"create",{days:review.scheduleDays})}>
                {s("آزمون اجرای بکاپ زمان‌بندی‌شده","Test scheduled backup")}
              </Button>}
            </p>}
            {!mayDestroy && !!counts.usable && <p className="text-sm text-muted-foreground">{s("بازیابی و حذف در این اتصال فعال نیست.","Restore and deletion are disabled for this connection.")}</p>}
            {!product.points.length && <p className="text-sm text-muted-foreground">{s("هنوز نقطهٔ بازیابی ثبت نشده است.","No recovery points yet.")}</p>}
            <ul className="divide-y text-sm">{product.points.map((point) => <li key={point.id} className="py-2 space-y-1 break-words">
              <p><bdi>{point.id}</bdi> · {{
                ready: s("آماده","Ready"), restoring: s("در حال بازیابی","Restoring"),
                protected: s("محافظت‌شده","Protected"), deleting: s("در حال حذف","Deleting"),
                "delete-failed": s("حذف ناموفق","Deletion failed"), deleted: s("حذف‌شده","Deleted"),
              }[point.status]}</p>
              <p>{s("ساخت","Created")} · {time(point.createdAt)}</p>
              <p>{s("انقضا","Expires")} · {time(point.expiresAt)}</p>
              {point.status==="ready" && Date.parse(point.expiresAt)-Date.now()<=86_400_000 &&
                <p className="font-medium text-amber-800 dark:text-amber-300">{Date.parse(point.expiresAt)<=Date.now()
                  ?s("مهلت نگهداشت گذشته است. وضعیت حذف را از ارائه‌دهنده بررسی کنید.","Retention has ended. Check deletion status with the provider.")
                  :s("کمتر از یک روز تا انقضا باقی مانده است.","Expires within one day.")}</p>}
              <p>{s("حجم ذخیره","Stored size")} · {n(point.storageBytes)} {s("بایت","bytes")}</p>
              {point.status === "ready" && usableRecoveryPoint(point) && <div className="flex flex-wrap gap-2">
                <Button variant="outline" size="sm" disabled={busy || !mayDestroy} onClick={() => void requestQuote(kind,"restore",{pointId:point.id})}>
                  {s("بازیابی","Restore")}
                </Button>
                <Button variant="outline" size="sm" disabled={busy || !mayDestroy || !counts.canDelete} onClick={() => void requestQuote(kind,"delete",{pointId:point.id})}>
                  {s("حذف","Delete")}
                </Button>
                {kind==="snapshot" && review?.promoteSnapshot && Date.parse(point.expiresAt)>Date.now() &&
                  <Button variant="outline" size="sm" disabled={busy} onClick={()=>void requestQuote(kind,"promote",{pointId:point.id})}>
                    {s("ساخت دیسک از اسنپ‌شات","Create drive from snapshot")}
                  </Button>}
              </div>}
            </li>)}</ul>
            </>}
          </>}
        </article>;
      })}
    </fieldset>
    {preview && <p className="text-sm text-muted-foreground">{s("هزینه و وضعیت بازیابی فقط به کیف پول و سرویس نمونه اعمال می‌شود.","Recovery costs and state apply to the preview wallet and service only.")}</p>}
  </section>;
}
