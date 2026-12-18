import {useEffect,useState} from "react";
import {usePanelData} from "@/contexts/PanelDataContext";
import {Input} from "@/components/ui/input";
import {QRCodeSVG} from "qrcode.react";
import {Button} from "@/components/ui/button";
import type {FundingRequestDetail} from "@/lib/wallet-funding";
import {usePanelCopy} from "./PanelPrimitives";

export function usdtAmount(units:string) {
  const raw=units.padStart(7,"0");
  const fraction=raw.slice(-6).replace(/0+$/,"");
  return raw.slice(0,-6)+(fraction?"."+fraction:"");
}

export default function CryptoFundingDetails({request,onCopy}:{request:FundingRequestDetail;onCopy:(value:string)=>Promise<void>}) {
  const {s,original,n}=usePanelCopy();
  const {action,preview}=usePanelData();
  const [network,setNetwork]=useState("tron"),[tx,setTx]=useState("");
  const [sending,setSending]=useState(false),[ticket,setTicket]=useState<number>(),[error,setError]=useState(false);
  useEffect(()=>{setTicket(undefined);setError(false);setTx("");setNetwork("tron");},[request.id]);
  const [now,setNow]=useState(Date.now);
  const deadline=Date.parse(request.expiresAt??"");
  useEffect(()=>{
    if(!Number.isFinite(deadline) || deadline<=Date.now())return;
    const timer=setInterval(()=>{setNow(Date.now());if(Date.now()>=deadline)clearInterval(timer);},1000);
    return ()=>clearInterval(timer);
  },[deadline]);
  const terms=request.crypto;
  if(!terms)return null;
  const seconds=Math.max(0,Math.ceil((deadline-now)/1000));
  const open=seconds>0 && request.status==="awaiting_payment" && !terms.observation;
  const amount=usdtAmount(terms.units);
  return <section className="space-y-3 rounded-xl border bg-card p-4 text-sm">
    <h3 className="font-semibold">USDT · TRON (TRC20)</h3>
    {terms.address.startsWith("DEMO-") && <p className="font-semibold">{s("آدرس و نرخ آزمایشی‌اند. از این صفحه برای انتقال وجه استفاده نکنید.","Sample address and exchange rate. Use this page for review only.")}</p>}
    <p>{s("نرخ هر تتر","Rate per USDT")} · {original(terms.rateToman)}</p>
    <p>{s("مبلغ دقیق","Exact amount")} · <bdi>{n(amount)} USDT</bdi></p>
    <p>{s("دریافت تأییدشده","Confirmed received")} · <bdi>{n(usdtAmount(terms.receivedUnits))} USDT</bdi></p>
    {terms.invoiceId && <p>{s("شماره فاکتور","Invoice ID")} · <bdi>{terms.invoiceId}</bdi></p>}
    {open && <><p className="rounded-lg bg-amber-500/10 p-2">{s("فقط تتر روی شبکه ترون بفرستید. کارمزد شبکه با فرستنده است.","Send only USDT on TRON. The sender pays the network fee.")}</p>
      <QRCodeSVG value={terms.address} size={156} marginSize={4} title={s("آدرس دریافت ترون","TRON receiving address")}/>
      <p>{s("زمان باقی‌مانده","Time remaining")} · <bdi>{n(Math.floor(seconds/60))}∶{n(String(seconds%60).padStart(2,"0"))}</bdi></p></>}
    <bdi dir="ltr" className="block break-all font-mono">{terms.address}</bdi>
    {open && <div className="flex flex-wrap gap-2"><Button variant="outline" onClick={()=>void onCopy(terms.address)}>{s("کپی آدرس","Copy address")}</Button>
      <Button variant="outline" onClick={()=>void onCopy(amount)}>{s("کپی مبلغ","Copy amount")}</Button></div>}
    {terms.observation && <p>{s("در انتظار تطبیق نهایی شبکه؛ اعتبار این پرداخت هنوز ثبت نشده است.","Awaiting final network reconciliation. This payment has not been credited.")}</p>}
    {!open && !terms.observation && <p>{s("برای بررسی مبلغ یا مهلت این درخواست با امور مالی در تماس باشید.","Contact Billing to review the amount or payment window for this request.")}</p>}
    <details className="rounded-lg border p-3"><summary className="cursor-pointer font-medium">{s("پیگیری انتقال یا شبکهٔ اشتباه","Report a transfer or wrong network")}</summary>
      <p className="my-2 text-muted-foreground">{s("امور مالی گزارش را بررسی می‌کند. ثبت گزارش موجودی را تغییر نمی‌دهد.","Billing will review the report. Filing it does not change your balance.")}</p>
      {(ticket || terms.reviewTicket) ? <p role="status">{s("شماره تیکت امور مالی","Billing ticket number")} · {n(String(ticket || terms.reviewTicket))}</p> :
      <form className="grid gap-3" onSubmit={async e=>{
        e.preventDefault();if(preview || sending)return;
        setSending(true);setError(false);
        try{const result=await action("tron-review-ticket-v1",{requestId:request.id,network,txHash:tx.trim()});setTicket(Number(result.number));}
        catch{setError(true);}finally{setSending(false);}
      }}>
        <label>{s("شبکهٔ استفاده‌شده","Network used")}<select className="block rounded border bg-background p-2" value={network} onChange={e=>setNetwork(e.target.value)}>
          <option value="tron">TRON</option><option value="ethereum">Ethereum</option><option value="bsc">BNB Smart Chain</option><option value="other">{s("سایر شبکه‌ها","Other network")}</option></select></label>
        <label>{s("شناسه تراکنش","Transaction hash")}<Input dir="ltr" required pattern="(0x)?[a-fA-F0-9]{64}" maxLength={66} value={tx} onChange={e=>setTx(e.target.value)}/></label>
        <Button type="submit" variant="outline" disabled={preview || sending}>{s("ثبت یا مشاهده تیکت مرتبط","Open or find billing ticket")}</Button>
        {preview && <p>{s("ارسال تیکت در پیش‌نمایش غیرفعال است.","Ticket submission is disabled in this preview.")}</p>}
        {error && <p role="alert">{s("ثبت تیکت انجام نشد. دوباره تلاش کنید.","Ticket submission failed. Please retry.")}</p>}
      </form>}
    </details>
  </section>;
}
