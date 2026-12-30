import {Dialog, DialogContent, DialogTitle, DialogDescription} from "@/components/ui/dialog";
import {displayText,textEdit} from "@/lib/panel-display-text";
import CampaignExpiry from "./CampaignExpiry";
import PaymentMark from "./PaymentMark";
import { panelStamp } from "@/lib/panel-date";
import { useEffect, useId, useRef, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { ArrowDownLeft, Banknote, Building2 } from "lucide-react";
import { usePanelData } from "@/contexts/PanelDataContext";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {accountWallet} from "@/lib/panel-model";
import {fundingDigits,fundingWords} from "@/lib/funding-input";
import { normalizeDigits } from "@/lib/localized-number";
import CryptoFundingDetails from "./CryptoFundingDetails";
import BrandLogo from "@/components/BrandLogo";
import { historicalPaymentNames, paymentMethods } from "@/data/paymentMethods";
import { walletAmount, walletNumberText } from "@/lib/wallet-number";
import { fundingRequestId, isManualFunding, type FundingMethod, type FundingOptions, type FundingRequestDetail } from "@/lib/wallet-funding";
import { PanelHeading, usePanelCopy } from "./PanelPrimitives";
import BackButton from "./BackButton";

const [,cardToCard,bankTransfer,cryptoPayment]=paymentMethods;
const methods = [
  cardToCard,
  {id:"account", fa:"واریز به حساب بانکی", en:"Bank account deposit", icon:Building2},
  bankTransfer,
  {id:"gateway", fa:"درگاه بانکی", en:"Online bank gateway", icon:Banknote},
  cryptoPayment,
  {id:"faucetpay",fa:"پرداخت با موجودی FaucetPay",en:"FaucetPay balance",icon:Banknote},
] as const;

const bankGuides = {
  card2card:[
    "از کارت خودتان واریز کنید و شماره پیگیری را نگه دارید.",
    "Use your own card and keep the transfer reference.",
  ],
  account:[
    "مبلغ را به حساب بانکی معرفی‌شده واریز کنید. شماره پیگیری و چهار رقم آخر حساب مبدأ را از رسید بردارید.",
    "Deposit the exact amount into the listed bank account. Use the reference and the last four digits of your sending account from the receipt.",
  ],
  transfer:[
    "حواله را با مشخصات بانکی مقصد انجام دهید. شماره پیگیری حواله را در فرم رسید وارد کنید.",
    "Send the transfer using the destination bank details. Enter the bank transfer reference on the receipt form.",
  ],
} as const;

const emptyReceipt = {reference:"",date:"",lastFour:"",notes:""};
const sectionClass = "space-y-5 rounded-2xl border bg-card p-4 sm:p-6";

function useFundingLabels() {
  const {s}=usePanelCopy();
  const status:Record<string,string> = {
    awaiting_payment:s("در انتظار پرداخت","Awaiting payment"),
    pending:s("رسید ثبت شد، در انتظار بررسی","Receipt submitted, awaiting review"),
    approved:s("مدرک تأیید شد، در انتظار تسویه","Evidence approved, awaiting settlement"),
    settled:s("تسویه شد و اعتبار اعمال شد","Settled and credited"),
    payment_detected:s("تراکنش شناسایی شد","Payment detected"),confirming:s("در انتظار تأیید شبکه","Confirming"),
    failed_verification:s("شواهد تراکنش تأیید نشد","Transaction verification failed"),
    partially_paid:s("پرداخت ناقص","Partially paid"), paid:s("تأیید و تسویه شد","Paid and settled"),
    overpaid:s("اضافه‌پرداخت · نیازمند بررسی","Overpaid · review required"), wrong_asset:s("ارز پشتیبانی‌نشده","Unsupported asset"),
    late_payment:s("پرداخت خارج از مهلت · نیازمند بررسی","Outside payment window · review required"),manual_review:s("در انتظار بررسی مالی","Manual review"),
    cancelled:s("لغو شد","Cancelled"), expired:s("منقضی شد","Expired"),
    rejected:s("رد شد","Rejected"), failed:s("ناموفق","Failed"),
  };
  return {
    status:(value:string)=>status[value] ?? s("وضعیت نامشخص","Status unavailable"),
    method:(value:string)=>{const item=methods.find(row=>row.id===value);return item ? s(item.fa,item.en) : historicalPaymentNames[value.toLowerCase().replace(/[^a-z]/g,"")] ?? value;},
  };
}

export function WalletFundingHistory() {
  const {data,preview}=usePanelData();
  const [params]=useSearchParams();
  const {s,fa,money}=usePanelCopy();
  const labels=useFundingLabels();
  const requests=data.requests.filter(row=>row.kind==="bank-deposit" || row.kind==="wallet-gateway" || row.kind==="tron-payment" || row.kind==="faucetpay");
  const {n}=usePanelCopy();
  const [filter,setFilter]=useState("");
  const [page,setPage]=useState(1);
  const matching=requests.filter(r=>!filter||r.status===filter);
  const pages=Math.ceil(matching.length/5);
  const current=Math.min(page,pages||1);
  const start=(current-1)*5;
  const shown=matching.slice(start,start+5);
  const date=new Intl.DateTimeFormat(fa?"fa-IR":"en-GB",{dateStyle:"medium"});
  return <section className={sectionClass} aria-label={s("تاریخچهٔ افزایش موجودی","Wallet funding history")}>
    <h2 className="font-semibold">{s("تاریخچهٔ افزایش موجودی","Wallet funding history")}</h2>
    <div className="flex flex-wrap items-center gap-3 text-sm">
      <span>{s("موجودی فعلی","Current balance")} {money(data.credit?.available??accountWallet(data).balance)}</span>
      <span>{s("در انتظار پرداخت","Awaiting payment")} {n(requests.filter(r=>r.status==="awaiting_payment").length)}</span>
      <select className="ms-auto border bg-background rounded-lg p-2" aria-label={s("وضعیت","Status")} value={filter} onChange={e=>{setFilter(e.target.value);setPage(1)}}>
        <option value="">{s("همه وضعیت‌ها","All statuses")}</option>
        {Array.from(new Set(requests.map(r=>r.status))).map(v=><option key={v} value={v}>{labels.status(v)}</option>)}
      </select>
    </div>
    <div className="nv-ledger overflow-x-auto"><table className="w-full text-sm">
      <thead><tr>{[s("ردیف","Row"),s("شناسه","Reference"),s("تاریخ","Date"),s("مبلغ","Amount"),s("وضعیت","Status"),s("عملیات","Actions")].map(h=><th className="p-2" key={h}>{h}</th>)}</tr></thead>
      <tbody>{shown.map((row,i)=><tr key={row.id} className="border-t text-center">
       {[[s("ردیف","Row"),n(start+i+1)],[s("شناسه","Reference"),walletNumberText(row.fundingCode||row.id,fa)],[s("تاریخ","Date"),fa?date.format(new Date(row.createdAt)):panelStamp(new Date(row.createdAt),"en-GB","date")],[s("مبلغ","Amount"),row.amountToman==null?"—":money(row.amountToman)],[s("وضعیت","Status"),labels.status(row.status)]].map(([label,value])=><td className="p-2 [overflow-wrap:anywhere]" key={label}><span className="nv-ledger-label">{label}</span><bdi>{value}</bdi></td>)}
       <td className="p-2"><span className="nv-ledger-label">{s("عملیات","Actions")}</span>{fundingRequestId.test(row.id) && <Button asChild variant="outline" size="sm">
        <a href={(preview?location.pathname:"/user-panel")+"?"+fundingQuery(params,row.id,preview)}>
          {s("پیگیری درخواست","Track request")}
        </a></Button>}
    </td></tr>)}</tbody></table></div>
    <div className="flex flex-wrap gap-2 items-center text-sm">
      <span className="me-auto" aria-live="polite">{matching.length?s("نمایش ","Showing ")+n(start+1)+s(" تا "," to ")+n(start+shown.length)+s(" از "," of ")+n(matching.length):s("درخواستی یافت نشد.","No requests found.")}</span>
      {pages>1&&<>
        <Button size="sm" variant="outline" disabled={current===1} onClick={()=>setPage(current-1)}>{s("قبلی","Previous")}</Button>
        {Array.from({length:pages},(_,i)=>i+1).filter(i=>Math.abs(i-current)<3).map(i=><Button key={i} size="sm" aria-current={i===current?"page":undefined} variant={i===current?"default":"outline"} onClick={()=>setPage(i)}>{n(i)}</Button>)}
        <Button size="sm" variant="outline" disabled={current===pages} onClick={()=>setPage(current+1)}>{s("بعدی","Next")}</Button>
      </>}
    </div>
  </section>;
}

function fundingQuery(params:URLSearchParams,id:string,preview:boolean) {
  const next=new URLSearchParams(params);
  if (preview) next.set("mode","panel");
  next.set("tab","wallet-topup");
  next.set("funding",id);
  return next;
}

export default function WalletTopUpPage({onBack}:{onBack?:()=>void}) {
  const {action,preview,refresh,data}=usePanelData();
  const {s,fa,rawMoney,money,original}=usePanelCopy();
  const labels=useFundingLabels();
  const [params,setParams]=useSearchParams();
  const trackingId=params.get("funding");
  const [options,setOptions]=useState<FundingOptions>();
  const [step,setStep]=useState<"amount"|"payment"|"receipt"|"status">(trackingId?"status":"amount");
  const [method,setMethod]=useState<FundingMethod>("card2card");
  const [amount,setAmount]=useState("");
  const [invalidEntry,setInvalidEntry]=useState(false);
  const [destinationId,setDestination]=useState("");
  const [gatewayId,setGateway]=useState("");
  const [request,setRequest]=useState<FundingRequestDetail>();
  const [receipt,setReceipt]=useState(emptyReceipt);
  const [file,setFile]=useState<File>();
  const [review,setReview]=useState(false);
  const [completed,setCompleted]=useState<string>();
  const attachmentId=useId();
  const fileInput=useRef<HTMLInputElement>(null);
  const [error,setError]=useState("");
  const [optionsError,setOptionsError]=useState(false);
  const [copied,setCopied]=useState("");
  const [busy,setBusy]=useState(false);
  const [reload,setReload]=useState(0);
  const actionRef=useRef(action);
  actionRef.current=action;
  const requestKey=useRef<{draft:string;key:string}>();
  const receiptFor=useRef<string>();
  const sending=useRef(false);
  const previousTracking=useRef(trackingId);
  const destinationName=(value?:string)=>preview && value?.includes(" / ") ? value.split(" / ")[fa?0:1] : value;

  const date=new Intl.DateTimeFormat(fa?"fa-IR":"en-GB",{dateStyle:"medium",timeStyle:"short"});
  const timeZone=date.resolvedOptions().timeZone;
  const manual=isManualFunding(method);
  const bank=manual || method==="gateway";
  const available=(id:FundingMethod)=>!!options && (isManualFunding(id)
    ? options.verified && options.destinations.some(row=>row.method===id)
    : id==="gateway" ? options.verified && options.gateways.length>0
    : id==="faucetpay" ? options.faucetpayEnabled===true : id==="crypto" && options.cryptoEnabled===true);
  const choices=options?.destinations.filter(row=>row.method===method) ?? [];
  const gateway=method==="gateway" ? options?.gateways.find(row=>row.id===gatewayId) : undefined;
  const valueToman=invalidEntry?0:walletAmount(amount,"TOMAN");
  const fee=gateway?.fee_toman??0;
  const payable=valueToman+fee;
  const balance=data.credit?.available??accountWallet(data).balance;
  const debt=data.credit?.debt;
  const eligible=choices.filter(row=>valueToman>=row.min_toman && valueToman<=row.max_toman);
  const selected=eligible.find(row=>row.id===destinationId);
  const amountValid=available(method) && valueToman>0 && valueToman<=100000000000 &&
    (manual ? eligible.length>0 : method==="gateway" ? !!gateway && valueToman>=gateway.min_toman && valueToman<=gateway.max_toman : true);

  useEffect(()=>{
    if (trackingId) return;
    let active=true;
    void actionRef.current("wallet-funding-options-v1",{}).then((result:FundingOptions)=>{
      if (!active) return;
      setOptions(result);
      setOptionsError(!!result.partialFailure);
      const bankMethod=result.verified ? result.destinations[0]?.method ?? (result.gateways.length?"gateway":undefined) : undefined;
      const initial=bankMethod ?? (result.cryptoEnabled?"crypto":result.faucetpayEnabled?"faucetpay":undefined);
      if (initial) {
        setMethod(initial);

      }
      setGateway(result.gateways[0]?.id ?? "");
    }).catch(()=>{if(active)setOptionsError(true);});
    return ()=>{active=false;};
  },[preview,trackingId]);

  useEffect(()=>{
    const previous=previousTracking.current;
    previousTracking.current=trackingId;
    if (!trackingId) {
      if (previous) {
        setRequest(undefined);
        setStep("amount");
      }
      return;
    }
    setStep("status");
    if (!fundingRequestId.test(trackingId)) {
      setRequest(undefined);
      setError("درخواست در دسترس نیست / Funding request unavailable");
      return;
    }
    let active=true;
    setError("");
    void actionRef.current("wallet-funding-detail-v1",{requestId:trackingId}).then(result=>{
      if(active)setRequest(result);
    }).catch(()=>{
      if(active){
        setRequest(undefined);
        setError("درخواست در دسترس نیست / Funding request unavailable");
      }
    });
    return ()=>{active=false;};
  },[trackingId,reload]);

  useEffect(()=>{
    const watchMerchant=request?.method==="faucetpay" && request.status==="awaiting_payment";
    const watchChain=request?.crypto && ["awaiting_payment","partially_paid","expired","wrong_asset"].includes(request.status);
    if(!trackingId || !(watchMerchant || watchChain))return;
    const timer=setInterval(()=>setReload(n=>n+1),20000);
    return ()=>clearInterval(timer);
  },[trackingId,request?.status,request?.method,!!request?.crypto]);
  const errorText=error.includes(" / ") ? error.split(" / ")[fa?0:1] : error;
  const stamp=(value?:string)=>value && Number.isFinite(Date.parse(value)) ? panelStamp(new Date(value),fa?"fa-IR":"en-GB","short") : "—";
  async function run(task:()=>Promise<void>) {
    if (sending.current) return;
    sending.current=true;
    setBusy(true);setError("");setCopied("");
    try {await task();}
    catch (failure) {setError(failure instanceof Error ? failure.message : s("عملیات انجام نشد.","The request could not be completed."));}
    finally {sending.current=false;setBusy(false);}
  }
  function keyFor(...parts:unknown[]) {
    const draft=JSON.stringify(parts);
    if (requestKey.current?.draft!==draft) requestKey.current={draft,key:crypto.randomUUID()};
    return requestKey.current.key;
  }
  function track(id:string) {
    setStep("status");
    if (id===trackingId) {
      setReload(value=>value+1);
      return;
    }
    setParams(previous=>fundingQuery(previous,id,preview));
  }
  function changeMethod(next:FundingMethod) {
    setMethod(next);

    setDestination("");setError("");
  }
  function startsNew() {
    setRequest(undefined);setReceipt(emptyReceipt);setFile(undefined);
    setDestination("");setInvalidEntry(false);setAmount("");setError("");setCopied("");requestKey.current=undefined;
    setParams(previous=>{
      const next=new URLSearchParams(previous);
      next.set("tab","wallet-topup");next.delete("funding");return next;
    });
    setStep("amount");
  }
  const [switchId,setSwitchId]=useState<string>();
  const switchPayment=request?.status==="awaiting_payment" && (
    <Button type="button" variant="outline" disabled={busy} onClick={()=>{setError("");setSwitchId(request.id)}}>
      {s("تغییر روش پرداخت","Change payment method")}
    </Button>
  );
  function openReceipt() {
    if (!request) return;
    if (receiptFor.current!==request.id) {
      receiptFor.current=request.id;
      setReceipt(emptyReceipt);
      setFile(undefined);
    }
    setCopied("");setStep("receipt");
  }
  async function openDestination(id:string) {
    const result=await action("wallet-funding-open-v1",{destinationId:id,amountToman:valueToman,requestKey:keyFor(method,id,valueToman)});
    setRequest({...result,method});
    if (result.status==="awaiting_payment") setStep("payment");
    else track(result.id);
  }
  async function copy(value:string) {
    try {await navigator.clipboard.writeText(value);setCopied(s("کپی شد","Copied"));}
    catch {setCopied(s("کپی ممکن نشد. مقدار را انتخاب کنید.","Could not copy. Select the value to copy."));}
  }
  function goToGateway(urlText:unknown) {
    if (typeof urlText!=="string") throw Error(s("نشانی پرداخت تأیید نشد.","Checkout address could not be verified."));
    const url=new URL(urlText);
    if(url.protocol!=="https:" || url.username || url.password) throw Error(s("نشانی پرداخت تأیید نشد.","Checkout address could not be verified."));
    window.location.assign(url.href);
  }
  const activeMethodCount=methods.filter(item=>available(item.id)).length;
  const displayedMethods=options?methods.filter(row=>row.id!=="faucetpay" || options.faucetpayEnabled):[];
  const paymentMethod=request?.method ?? method;
  const guide=isManualFunding(paymentMethod)?bankGuides[paymentMethod]:undefined;
  const cardField=["card",s("شماره کارت","Card number")] as const;
  const accountField=["account",s("شماره حساب","Account number")] as const;
  const ibanField=["iban",s("شماره شبا","IBAN")] as const;
  const bankFields=paymentMethod==="card2card"?[cardField]:
    paymentMethod==="transfer"?[ibanField]:[accountField];
  const rejectionLabels:Record<string,string>={
    amount_mismatch:s("مبلغ رسید با درخواست هم‌خوانی ندارد.","Receipt amount does not match the request."),
    account_mismatch:s("مالکیت حساب مبدأ تأیید نشد.","Sender account ownership could not be verified."),
    evidence_unverified:s("تطبیق رسید با مدارک بانکی ممکن نبود.","The receipt could not be reconciled with bank evidence."),
  };
  const activeStep=step==="amount"?1:step==="payment"?2:step==="receipt"?3:4;
  const progress=[s("مبلغ و روش","Amount and method"),s("اطلاعات پرداخت","Payment details")];
  if (manual) progress.push(s("ثبت رسید","Submit receipt"));
  progress.push(s("پیگیری","Track request"));

  return <div className="mx-auto max-w-4xl space-y-5">
    {request && switchId===request.id && <Dialog open onOpenChange={v=>{if(!v&&!busy)setSwitchId(undefined)}}>
      <DialogContent dir={fa?"rtl":"ltr"}>
        <DialogTitle className="px-6">{s("آیا پرداخت کرده‌اید؟","Have you already paid?")}</DialogTitle>
        <DialogDescription>{s("اگر پرداخت کرده‌اید یا رسید دارید، درخواست را نگه دارید و دوباره پرداخت نکنید. برای رسید دیرهنگام، شناسه قبلی را به امور مالی بدهید.","Keep this request if you paid or have evidence. Do not pay again. For late evidence contact finance with the old ID.")}</DialogDescription>
        <bdi dir="ltr">{request.id}</bdi>
        <Button disabled={busy} onClick={()=>{
          setSwitchId(undefined);setError("");
          if(request.destination && request.status==="awaiting_payment" && !request.reference){changeMethod(request.method);openReceipt()}
          else track(request.id)
        }}>{s("پرداخت کرده‌ام، حفظ و پیگیری","Already paid — keep and resume")}</Button>
        {preview && request.destination && !request.reference && request.status==="awaiting_payment" ?
          <Button variant="outline" disabled={busy} onClick={()=>void run(async()=>{
            const result=await action("wallet-funding-cancel-v1",{requestId:request.id});
            if(result?.preview!==true || result.id!==request.id || result.status!=="cancelled") throw Error(s("لغو تأیید نشد","Cancellation not confirmed"));
            setSwitchId(undefined);startsNew();setAmount(String(request.amountToman));void refresh();
          })}>{s("پرداخت نکرده‌ام، لغو و تغییر روش","Not paid — cancel and change method")}</Button>
          :<p>{s("تغییر روش نیازمند بررسی امور مالی است.","Changing method requires financial review.")}</p>}
        {error && <p role="alert">{error}</p>}
        <Button variant="ghost" disabled={busy} onClick={()=>setSwitchId(undefined)}>{s("انصراف","Dismiss")}</Button>
      </DialogContent>
    </Dialog>}
    <PanelHeading title={step==="status"?s("وضعیت درخواست افزایش موجودی","Funding request status"):s("افزایش موجودی کیف پول","Add funds to your wallet")}
      action={onBack && <BackButton variant="outline" onClick={()=>{
        if (busy) return;
        if (step==="receipt") {setStep("payment");return;}
        if (step==="payment" && !request) {setStep("amount");setError("");return;}
        if (step==="payment" && trackingId) {track(trackingId);return;}
        setParams(previous=>{
          const next=new URLSearchParams(previous);
          next.delete("funding");
          next.set("tab","wallet");
          return next;
        },{replace:true});
        if (step==="status") void refresh();
        onBack();
      }}>{s("بازگشت به کیف پول","Back to wallet")}</BackButton>}/>
    {step!=="status" && <ol className="grid grid-cols-2 gap-2 text-sm sm:flex" aria-label={s("مراحل افزایش موجودی","Funding steps")}>
      {progress.map((label,index)=>
        <li key={label} aria-current={activeStep===index+1?"step":undefined}
          className={activeStep===index+1?"flex-1 rounded-lg border border-primary bg-primary/10 p-2 font-semibold":"flex-1 rounded-lg border bg-card p-2 text-muted-foreground"}>{label}</li>)}
    </ol>}
    {step==="amount" && <form className={sectionClass} onSubmit={event=>{
      event.preventDefault();
      if(!amountValid) return;
      void run(async()=>{
        if (eligible.length===1) {
          await openDestination(eligible[0].id);
          return;
        }
        if(method==="faucetpay"){
          const checkout=await action("faucetpay-open-v1",{amountToman:valueToman,requestKey:keyFor(method,valueToman)});
          if(checkout.url!=="https://faucetpay.io/merchant/webscr")throw Error("Invalid checkout");
          const form=document.createElement("form");
          form.method="post";form.action=checkout.url;
          for(const [name,value] of Object.entries(checkout.fields)){const input=document.createElement("input");input.type="hidden";input.name=name;input.value=String(value);form.append(input);}
          document.body.append(form);form.submit();return;
        }
        if(method==="crypto"){
          const result=await action("tron-intent-open-v1",{amountToman:valueToman,requestKey:keyFor(method,valueToman)});
          track(result.id);return;
        }
        setDestination("");
        setError("");setStep("payment");
      });
    }}>
      <h2 className="flex items-center gap-2 font-semibold"><ArrowDownLeft size={18}/>{s("مبلغ و روش پرداخت","Amount and payment method")}</h2>
      <div className="flex items-end gap-2">
        <label className="grid flex-1 gap-1 text-sm">{s("مبلغ به تومان","Amount in Toman")}
          <Input required id="funding-amount" dir="ltr" inputMode="numeric" autoComplete="off" aria-invalid={invalidEntry}
            value={amount?walletNumberText(Number(amount).toLocaleString("en-US"),fa):""}
            onChange={event=>{
              const input=event.currentTarget;
              const pos=input.selectionStart??input.value.length;
              const tail=normalizeDigits(input.value.slice(pos)).replace(/\D/g,"").length;
              const digits=fundingDigits(input.value);
              setInvalidEntry(digits===null);
              if(digits===null)return;
              setAmount(digits);setError("");
              requestAnimationFrame(()=>{
                let caret=input.value.length,remaining=tail;
                while(caret>0 && remaining>0)if(/\d/.test(normalizeDigits(input.value[--caret])))remaining--;
                input.setSelectionRange(caret,caret);
              });
            }}/>
        </label>
        <Button type="button" variant="outline" disabled={!amount&&!invalidEntry} onClick={()=>{setAmount("");setInvalidEntry(false);setError("")}}>{s("پاک‌کردن","Clear")}</Button>
      </div>
      {invalidEntry && <p role="alert" className="text-sm text-destructive">{s("مبلغ صحیح به تومان وارد کنید.","Enter a valid whole Toman amount.")}</p>}
      {valueToman>=100000 && <p className="text-sm text-muted-foreground">{fundingWords(valueToman,fa)}</p>}
      <div className="flex flex-wrap gap-2" aria-label={s("مبالغ پیشنهادی","Suggested amounts")}>
        {[100000,250000,500000,1000000].map(preset=><Button key={preset} type="button" size="sm"
          variant={valueToman===preset?"secondary":"outline"} disabled={busy}
          onClick={()=>{setInvalidEntry(false);setAmount(String(preset));setError("");}}>{money(preset)}</Button>)}
      </div>
      {displayedMethods.length>0 && <fieldset className="grid gap-2 sm:grid-cols-2">
        <legend className="mb-2 text-sm font-medium">{s("روش پرداخت","Payment method")}</legend>
        {displayedMethods.map(({id,fa:persian,en,icon:Icon})=>{
          const enabled=available(id);
          const selectable=enabled || id==="crypto";
          const label=attachmentId+"-method-"+id;
          return <div key={id} onClick={event=>{
            if (!(event.target as Element).closest("a,input,label,button,details")) event.currentTarget.querySelector("input")?.click();
          }} className={selectable && method===id
            ?"flex self-start items-start gap-2 rounded-lg border border-primary bg-primary/10 p-3 text-sm"
            :"flex self-start items-start gap-2 rounded-lg border p-3 text-sm"}>
            <input id={label} type="radio" name="funding-method" className="mt-1"
              disabled={!selectable || busy} checked={selectable && method===id} onChange={()=>changeMethod(id)}
              aria-describedby={enabled?undefined:label+"-status"} />
            {id==="gateway"||id==="faucetpay"?<Icon size={16} aria-hidden/>:<PaymentMark method={id}/>}
            <div className="min-w-0">
              <label htmlFor={label}>{s(persian,en)}</label>
              {!enabled && <p id={label+"-status"} className="mt-0.5 text-xs text-muted-foreground">
                {s("فعلاً در دسترس نیست","Currently unavailable")}
              </p>}
            </div>
          </div>;
        })}
      </fieldset>}
      {method==="crypto" && <div className="grid max-w-lg gap-3 sm:grid-cols-2">
        <label className="grid gap-1">{s("ارز","Asset")}<select className="rounded-md border bg-background p-2"><option>USDT</option></select></label>
        <label className="grid gap-1">{s("شبکه","Network")}<select className="rounded-md border bg-background p-2"><option>TRON (TRC20)</option>{["Ethereum (ERC20)","BNB Smart Chain","Polygon"].map(network=><option disabled key={network}>{network} · {s("غیرفعال","Unavailable")}</option>)}</select></label>
      </div>}
      {method==="gateway" && !!options?.gateways.length && <label className="grid max-w-sm gap-2 text-sm">
        {s("درگاه پرداخت","Payment gateway")}
        <select value={gatewayId} onChange={event=>setGateway(event.target.value)} className="rounded-md border bg-background p-2">
          {options.gateways.map(item=><option key={item.id} value={item.id}>{item.label}</option>)}
        </select>
      </label>}
      {!options && !optionsError && <p role="status">{s("در حال دریافت روش‌های فعال…","Loading available methods…")}</p>}
      {optionsError && <p role="alert" className="text-destructive">{options?.partialFailure
        ? s("اطلاعات بعضی روش‌ها دریافت نشد. روش‌های در دسترس را می‌توانید انتخاب کنید.","Some payment methods could not be loaded. Available methods can still be selected.")
        : s("روش‌های پرداخت در دسترس نیستند. صفحه را دوباره بارگذاری کنید.","Payment methods are unavailable. Reload the page.")}</p>}
      {options && !activeMethodCount && <p role="status" className="text-sm text-muted-foreground">
        {s("در حال حاضر روش فعالی برای این حساب در دسترس نیست.","No payment methods are currently available for this account.")}
      </p>}
      {options && !options.verified && (options.destinations.length>0 || options.gateways.length>0) &&
        <p className="text-sm text-muted-foreground">{s("برای دسترسی به روش‌های بانکی، مالکیت حساب فرستنده را در تنظیمات بانکی تأیید کنید.","Verify the sending account in bank settings to use bank payment methods.")}</p>}
      {amount && available(method) && activeMethodCount>0 && !amountValid && <p className="text-sm text-destructive">{s("برای این روش، مبلغی در بازهٔ مجاز وارد کنید.","Enter an amount within the allowed limits for this method.")}</p>}
      {available(method) && <dl className="grid gap-2 rounded-xl border bg-muted/40 p-3 text-sm sm:grid-cols-2">
        {[
          [s("اعتبار فعلی","Available credit"),money(balance)],
          [s("مبلغ افزایش","Top-up amount"),valueToman?rawMoney(valueToman):"—"],
          [s("کارمزد","Fee"),bank?original(fee):s("کارمزد شبکه با فرستنده است","Sender pays network fees")],
          [s("بدهی قابل تسویه","Outstanding debt"),debt==null?"—":money(debt)],
          [s("افزایش خالص در صورت تسویه بدهی","Net top-up if debt is settled"),valueToman&&debt!=null?money(Math.max(0,valueToman-debt)):"—"],
          [s("مانده تخمینی پس از تسویه","Estimated net balance after settlement"),valueToman&&debt!=null?money(balance+valueToman-debt):"—"],
          [s("مبلغ قابل پرداخت","Amount payable"),valueToman?rawMoney(payable):"—"]
        ].map(([label,price])=><div key={label}><dt className="text-muted-foreground">{label}</dt><dd>{price}</dd></div>)}
        {gateway && valueToman>0 && <div aria-live="polite" data-gateway-rial><dt>{s("مبلغ قابل پرداخت در درگاه","Payable at gateway")}</dt>
          <dd className="font-semibold">{walletNumberText((payable*10).toLocaleString("en-US"),fa)} {s("ریال","IRR")}</dd></div>}
        {(manual && choices.length>0 || gateway) && <div><dt className="text-muted-foreground">{s("بازهٔ مبلغ","Amount range")}</dt>
          <dd>{[...new Set((gateway?[gateway]:choices).map(row=>rawMoney(row.min_toman)+" – "+rawMoney(row.max_toman)))].join(" / ")}</dd></div>}
      </dl>}
      <Button disabled={!amountValid || busy} type="submit">{busy?s("در حال بررسی…","Checking…"):s("ادامه","Continue")}</Button>
    </form>}
    {step==="payment" && <section className={sectionClass}>
      <h2 className="font-semibold">{s("اطلاعات پرداخت","Payment details")}</h2>
      <p className="text-base font-semibold">{labels.method(request?.method ?? method)} · {request?rawMoney(request.amountToman):bank?rawMoney(valueToman+(gateway?.fee_toman??0)):rawMoney(valueToman)}</p>
      {guide && <p className="text-sm text-muted-foreground">{s(guide[0],guide[1])}</p>}
      {manual && !request && <>
        <Accordion type="single" collapsible value={destinationId} onValueChange={setDestination}>
          {eligible.map(row=><AccordionItem key={row.id} value={row.id}>
            <AccordionTrigger className="text-start">{destinationName(row.bank_name)} · {row.beneficiary}</AccordionTrigger>
            <AccordionContent>{rawMoney(row.min_toman)} – {rawMoney(row.max_toman)}</AccordionContent>
          </AccordionItem>)}
        </Accordion>
        <Button disabled={!selected || busy} onClick={()=>{if(selected)void run(()=>openDestination(selected.id));}}>
          {s("نمایش اطلاعات مقصد","Show destination details")}
        </Button>
      </>}
      {request?.destination && <div className="max-w-xl space-y-2 rounded-xl border border-primary/25 bg-primary/5 p-3 text-sm">
        <div className="flex flex-wrap justify-between items-center gap-2"><BrandLogo className="!max-w-32 object-contain"/>
          <strong className="text-lg">{original(request.amountToman)}</strong></div>
        <p className="font-medium">{destinationName(request.destination.name)} · {request.destination.beneficiary}</p>
        {bankFields.map(([key,label])=>{
          const item=request.destination?.[key];
          return item && <div key={key} className="flex flex-wrap items-center gap-2 text-sm">
            <span>{label}</span><bdi dir="ltr" className="break-all font-mono">{walletNumberText(item,fa)}</bdi>
            <Button size="sm" variant="secondary" onClick={()=>void copy(item)} aria-label={s("کپی","Copy")+" "+label}>{s("کپی","Copy")}</Button>
          </div>;
        })}
        <p className="text-sm">{s("شناسه پرداخت","Payment identifier")} · <bdi dir="ltr" className="break-all">{walletNumberText(request.paymentCode||"—",fa)}</bdi></p>
        <details><summary className="cursor-pointer">{s("شناسه درخواست","Request ID")}</summary><bdi dir="ltr" className="break-all">{walletNumberText(request.id,fa)}</bdi></details>
        {request.destination.instructions?.[fa?"fa":"en"] && <p className="whitespace-pre-line text-sm">{request.destination.instructions[fa?"fa":"en"]}</p>}
        <p className="text-sm">{s("مهلت ثبت رسید","Receipt deadline")} · {stamp(request.expiresAt)} · <bdi>{timeZone}</bdi></p>
      </div>}
      {manual && request && <Button onClick={openReceipt} disabled={busy}>{s("رفتن به فرم رسید","Continue to receipt")}</Button>}
      {method==="gateway" && <>
        <Button disabled={busy} onClick={()=>void run(async()=>{
          if(method==="gateway" && gateway){
            const result=await action("wallet-funding-gateway-v1",{gateway:gateway.id,amountToman:valueToman,requestKey:keyFor(method,gateway.id,valueToman)});
            track(result.id);goToGateway(result.checkoutUrl);return;
          }
        })}>{s("انتقال به درگاه","Open checkout")}</Button>
      </>}
      <div className="flex flex-wrap gap-2">
        {!request && <Button variant="outline" disabled={busy} onClick={()=>{setError("");setStep("amount");}}>
          {s("تغییر مبلغ یا روش","Change amount or method")}
        </Button>}
        {switchPayment}
        {request && <Button variant="outline" onClick={()=>track(request.id)}>{s("پیگیری بعداً","Track later")}</Button>}
      </div>
    </section>}
    {step==="receipt" && request && <form className={sectionClass} onSubmit={event=>{
      event.preventDefault();
      const time=new Date(receipt.date);
      if(!/^[A-Z0-9-]{4,64}$/.test(receipt.reference) || !/^[0-9]{4}$/.test(receipt.lastFour) ||
        !Number.isFinite(time.getTime()) || time.getTime()>Date.now()+300000) {
        setError(s("تاریخ، شماره پیگیری و چهار رقم مبدأ را بررسی کنید.","Check the payment time, reference and sender ending."));
        return;
      }
      setReview(true);
    }}>
      <Dialog open={review} onOpenChange={v=>{if(!busy)setReview(v)}}>
        <DialogContent dir={fa?"rtl":"ltr"} className="max-w-[min(94vw,28rem)] max-h-[88dvh] overflow-y-auto">
          <DialogTitle className="px-6">{s("مرور رسید افزایش موجودی","Review top-up receipt")}</DialogTitle>
          <DialogDescription>{s("افزایش موجودی پس از تأیید مالی انجام می‌شود.","Funds are credited only after finance approval.")}</DialogDescription>
          <dl className="grid grid-cols-2 gap-3 text-sm">{[
            [s("مبلغ","Amount"),rawMoney(request.amountToman)],[s("روش","Method"),labels.method(request.method)],
            [s("تاریخ","Date"),stamp(receipt.date)],[s("پیگیری","Reference"),walletNumberText(receipt.reference,fa)],
            [s("مبدأ","Source"),"•••• "+walletNumberText(receipt.lastFour,fa)],[s("درخواست","Request"),request.id],
            [s("پیوست","Attachment"),file?.name||"—"]
          ].map(([label,v])=><div key={label} className="contents"><dt>{label}</dt><dd className="break-all"><bdi>{v}</bdi></dd></div>)}</dl>
          {error&&<p role="alert">{error}</p>}
          <Button type="button" disabled={busy} onClick={()=>setReview(false)} variant="outline">{s("بازگشت","Back")}</Button>
          <Button type="button" disabled={busy} onClick={()=>void run(async()=>{
        const time=new Date(receipt.date);
        const saved=await action("wallet-funding-receipt-v1",{requestId:request.id,reference:receipt.reference,paidAt:time.toISOString(),
          amountToman:request.amountToman,lastFour:receipt.lastFour,notes:receipt.notes},file?[file]:[]);
        if(!fundingRequestId.test(saved?.id))throw Error(s("ثبت رسید تأیید نشد.","Receipt not confirmed."));
        setReview(false);setCompleted(saved.id);setRequest(undefined);track(saved.id);
      })}>{s("تأیید و ثبت","Confirm and submit")}</Button>
        </DialogContent>
      </Dialog>
      <h2 className="font-semibold">{s("ثبت رسید بانکی","Submit bank receipt")}</h2>
      <div className="space-y-1 rounded-xl bg-muted/40 p-3 text-sm">
        <p>{labels.method(request.method)} · {destinationName(request.destination?.name)}</p>
        <p className="text-xs text-muted-foreground">{s("شناسه پرداخت","Payment identifier")}{" "}
          <bdi dir="ltr" className="inline-block max-w-full [overflow-wrap:anywhere]">{walletNumberText(request.paymentCode||"—",fa)}</bdi></p>
      </div>
      <div className="grid items-start gap-3 sm:grid-cols-2 [&_input:not([type=file])]:h-11">
        <label className="grid gap-1 text-sm">{request.method==="transfer"
          ?s("شماره پیگیری حواله","Bank transfer reference")
          :s("شماره پیگیری تراکنش","Transaction reference")}
          <Input required dir="ltr" minLength={4} maxLength={64} value={walletNumberText(receipt.reference,fa)}
            onChange={event=>setReceipt({...receipt,reference:normalizeDigits(event.target.value).trim().toUpperCase()})}/>
        </label>
        <div className="grid gap-1 text-sm">
          <label htmlFor="funding-time">{s("تاریخ و ساعت پرداخت","Payment date and time")}</label>
          <CampaignExpiry required id="funding-time" label={s("تاریخ و ساعت پرداخت","Payment date and time")} value={receipt.date} change={date=>setReceipt({...receipt,date})}/>
          <p id="funding-zone" className="text-xs text-muted-foreground">{s("منطقهٔ زمانی دستگاه","Device time zone")} · <bdi>{timeZone}</bdi></p>
        </div>
        <div className="grid gap-1 text-sm">
          <label htmlFor="funding-paid-amount">{s("مبلغ پرداخت‌شده (تومان)","Transferred amount (Toman)")}</label>
          <Input id="funding-paid-amount" readOnly dir="ltr" value={walletNumberText(request.amountToman,fa)} aria-describedby="funding-receipt-amount" />
          <small id="funding-receipt-amount" className="text-muted-foreground">
            {s("مبلغ درخواست باید با مبلغ انتقال بانکی یکسان باشد.","The request amount must match your bank transfer.")}
          </small>
        </div>
        <label className="grid gap-1 text-sm">{request.method==="card2card"
          ?s("چهار رقم آخر کارت مبدأ","Last four digits of sender card")
          :s("چهار رقم آخر حساب مبدأ","Last four digits of sender account")}
          <Input required dir="ltr" inputMode="numeric" minLength={4} maxLength={4} value={walletNumberText(receipt.lastFour,fa)}
            onChange={event=>setReceipt({...receipt,lastFour:normalizeDigits(event.target.value)})}/>
        </label>
        <div className="grid content-start gap-1 text-sm">
          <label htmlFor={attachmentId}>{s("تصویر یا فایل رسید (اختیاری)","Receipt attachment (optional)")}</label>
          <div className="flex flex-wrap items-center gap-2 rounded-md border bg-background p-2">
            <input ref={fileInput} id={attachmentId} hidden type="file" accept="image/jpeg,image/png,image/webp,application/pdf"
              onChange={event=>setFile(event.target.files?.[0])}/>
            <Button type="button" size="sm" variant="outline" onClick={()=>fileInput.current?.click()}>
              {s("انتخاب فایل","Choose file")}
            </Button>
            <span className="min-w-0 text-muted-foreground"><bdi className="break-all">{file?.name ?? s("فایلی انتخاب نشده","No file selected")}</bdi></span>
            {file && <Button type="button" size="sm" variant="ghost" onClick={()=>{
              if (fileInput.current) fileInput.current.value="";
              setFile(undefined);
            }}>{s("حذف فایل","Remove file")}</Button>}
          </div>
        </div>
        <div className="grid gap-1 text-sm">
          <label htmlFor="funding-receipt-notes">{s("توضیحات (اختیاری)","Notes (optional)")}</label>
          <textarea id="funding-receipt-notes" className="rounded-md border bg-background p-2" value={displayText(receipt.notes,fa)} maxLength={1000}
            onChange={event=>setReceipt({...receipt,notes:textEdit(receipt.notes,fa,event.currentTarget)})}/>
        </div>
      </div>
      <div className="flex flex-wrap gap-2"><Button type="submit" disabled={busy}>{s("ثبت رسید","Submit receipt")}</Button>
        <Button type="button" variant="outline" disabled={busy} onClick={()=>setStep("payment")}>
          {s("بازگشت به اطلاعات پرداخت","Back to payment details")}
        </Button></div>
    </form>}
    {step==="status" && <section className={sectionClass}>
      {request?.id!==trackingId && !error && <p role="status">{s("در حال دریافت وضعیت…","Loading request status…")}</p>}
      {request && request.id===trackingId && <>
        {completed===request.id&&request.reference&&request.status==="pending"&&<Dialog open onOpenChange={()=>setCompleted(undefined)}><DialogContent dir={fa?"rtl":"ltr"}>
          <DialogTitle className="px-6">{preview?s("رسید آزمایشی","Preview receipt"):s("رسید ثبت شد","Receipt submitted")}</DialogTitle>
          <DialogDescription>{s("در انتظار بررسی","Awaiting review")}</DialogDescription>
          <strong>{rawMoney(request.amountToman)} · {labels.method(request.method)}</strong>
          <bdi>{walletNumberText(request.reference,fa)}</bdi><bdi>{stamp(receipt.date)}</bdi><bdi className="break-all">{request.id}</bdi>
          {file&&<bdi>{file.name}</bdi>}
          <Button onClick={()=>setCompleted(undefined)}>{s("مشاهدهٔ وضعیت درخواست","View request status")}</Button>
        </DialogContent></Dialog>}
        {request.reference && request.status==="pending" && <div role="status" data-receipt-confirmed className="rounded-xl border border-primary/30 p-3 break-words">
          {s("رسید ثبت شد و در انتظار بررسی امور مالی است","Receipt submitted and awaiting finance review")}
          <a className="block text-primary underline" href={"?"+fundingQuery(params,request.id,preview)}>{s("پیگیری رسید","Track receipt")}</a>
        </div>}
        <p role="status" className="rounded-xl border bg-primary/10 p-3 font-medium flex flex-wrap justify-between gap-2">{labels.status(request.crypto?.observation ?? request.status)}<strong>{isManualFunding(request.method) && request.reference ? money(request.amountToman) : rawMoney(request.amountToman)}</strong></p>
        {["pending","approved"].includes(request.status) && <p className="text-sm text-muted-foreground">
          {s("اعتبار این درخواست پس از تسویهٔ تأییدشده به کیف پول اضافه می‌شود.","This deposit will be added to your wallet after verified settlement.")}
        </p>}
        {request.crypto && <CryptoFundingDetails request={request} onCopy={copy}/>}
        <details className="rounded-xl border p-3"><summary className="cursor-pointer font-medium">{s("جزئیات و شناسه درخواست","Details and request ID")}</summary><dl className="mt-3 grid gap-3 text-sm sm:grid-cols-2">
          {[[s("شناسه درخواست","Request ID"),request.id],[s("شناسه پرداخت","Payment identifier"),request.paymentCode],
            [s("روش","Method"),labels.method(request.method)],
            [s("مقصد","Destination"),[destinationName(request.destinationName),request.beneficiary].filter(Boolean).join("  ")],
            [s("شماره پیگیری","Tracking reference"),request.reference],[s("تاریخ ثبت","Created"),stamp(request.receiptSubmittedAt || request.createdAt)],
            [s("آخرین تغییر","Last updated"),stamp(request.updatedAt)]].map(([label,val],index)=><div key={label} className="min-w-0">
            <dt className="text-muted-foreground">{label}</dt><dd><bdi dir={index<2||index===4?"ltr":"auto"} className="break-all">{val?walletNumberText(String(val),fa):"—"}</bdi>{(index<2||index===4)&&val&&<Button type="button" size="sm" variant="ghost" aria-label={s("کپی ","Copy ")+label} onClick={()=>void copy(String(val))}>{s("کپی","Copy")}</Button>}</dd>
          </div>)}
        </dl></details>
        {request.rejectionReason && rejectionLabels[request.rejectionReason] && <p className="text-sm">{rejectionLabels[request.rejectionReason]}</p>}
        {request.status==="awaiting_payment" && request.destination && <div className="flex flex-wrap gap-2">
          <Button onClick={()=>{changeMethod(request.method);setStep("payment");}}>{s("ادامهٔ پرداخت دستی","Resume manual payment")}</Button>
          <Button variant="outline" disabled={busy} onClick={()=>void run(async()=>{
            await action("wallet-funding-cancel-v1",{requestId:request.id});setReload(current=>current+1);
          })}>{s("لغو درخواست","Cancel request")}</Button>
        </div>}
      </>}
      <div className="flex flex-wrap gap-2">
        <Button variant="outline" onClick={()=>setReload(current=>current+1)}>{s("به‌روزرسانی وضعیت","Refresh status")}</Button>
        {switchPayment}
        <Button variant="outline" onClick={()=>request?.status==="awaiting_payment"?setSwitchId(request.id):startsNew()}>{s("افزایش موجودی جدید","New deposit")}</Button>
      </div>
    </section>}
    {error && <p role="alert" className="rounded-xl border border-destructive/30 p-3 text-sm text-destructive">{errorText}</p>}
    {copied && <p role="status" className="text-sm">{copied}</p>}
  </div>;
}
