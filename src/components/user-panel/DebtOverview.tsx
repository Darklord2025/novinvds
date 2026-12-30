import { panelStamp } from "@/lib/panel-date";
import {normalizeDigits} from "@/lib/localized-number";
import {useState} from "react";
import {usePanelData} from "@/contexts/PanelDataContext";
import {usePanelCopy} from "./PanelPrimitives";
import {Button} from "@/components/ui/button";
import {settlementSummary,type Credit,type Debt} from "@/lib/credit-policy";

function creditLabel(status:string,s:(fa:string,en:string)=>string){
 const states:Record<string,string>={NORMAL:s("عادی","Normal"),OVERDUE:s("سررسید گذشته","Overdue"),PAYMENT_WARNING:s("هشدار پرداخت","Payment warning"),RESTRICTED:s("محدودیت مالی","Restricted"),FINANCIAL_LOCKED:s("قفل مالی","Financial lock"),UNDER_REVIEW:s("در حال بررسی","Under review")};
 return states[status]??status;
}

export function SettlementSummary({order}:{order:number}){
 const {data:{credit:c}}=usePanelData(),{s,rawMoney}=usePanelCopy();
 if(!c?.debt)return null;
 return <div className="space-y-2 border-t py-2 text-sm"><p>{s("بدهی قبلی، جدا از سفارش","Existing debt, separate from the order")} · {rawMoney(c.debt)}</p>
 <strong>{s("جمع تسویه و سفارش","Settlement plus order")} · {rawMoney(settlementSummary(order,c))}</strong>
 {c.restricted&&<p role="alert" className="text-destructive">{s("برای خرید، ابتدا بدهی را از کیف پول تسویه کنید.","Settle your debt in Wallet before purchasing.")}</p>}</div>
}
export function DebtOverview({credit:c,staff=false}:{credit:Credit;staff?:boolean}){
 const {action}=usePanelData(),{s,rawMoney:money,fa}=usePanelCopy();
 const [busy,setBusy]=useState(false),[message,setMessage]=useState("");
 const date=(v:string)=>panelStamp(new Date(v),fa?"fa-IR":"en-GB");
 async function pay(d:Debt){
   const amount=Math.min(c.available,d.outstanding);
   if(!amount||busy||!window.confirm(s("پرداخت از اعتبار کیف پول","Pay from wallet")+" · "+money(amount)))return;
   setBusy(true);
   try{const r=await action("debt-pay-v1",{id:d.id,amount,requestId:crypto.randomUUID()});
    setMessage(r.paid>0?s("پرداخت ثبت شد","Payment recorded")+" · "+money(r.paid):s("پرداختی ثبت نشد","No payment recorded"));
   }catch{setMessage(s("وضعیت را دوباره بررسی کنید.","Check the latest status."))}finally{setBusy(false)}
 }

 return <section className="nv-panel-card space-y-3"><h2 className="font-bold">{s("وضعیت مالی","Financial status")} · {creditLabel(c.status,s)}</h2>
 <dl className="nv-panel-grid">{[s("اعتبار قابل استفاده","Available"),s("کل بدهی","Debt"),s("مانده خالص","Net balance"),s("معوق","Overdue"),s("کسری تسویه","Funding needed")].map((label,i)=>{
 const v=[c.available,c.debt,c.net,c.overdue,c.needed][i];return <div key={label}><dt>{label}</dt><dd className={v<0?"text-red-600 dark:text-red-400 font-bold":""}>{money(v)}</dd></div>})}</dl>
 {c.services?.map(service=><div key={service.id} className="space-y-2 border-t pt-3">
 <p>{s("تعلیق مالی","Billing suspension")} · <bdi>{service.id}</bdi> · {s("بدهی سرویس","Service debt")} {money(service.owed)}</p>
 {service.advice&&<div className="space-y-1 text-sm">
 <p>{s("آخرین وضعیت تأییدشده","Last verified state")} · <bdi>{service.advice.phase}</bdi> · {date(new Date(service.advice.asOf).toISOString())}</p>
 <p>{s("پایان مهلت پرداخت","Grace deadline")} · {date(new Date(service.advice.deadline).toISOString())}</p>
 <p>{s("پایان نگهداری","Retention deadline")} · {date(new Date(service.advice.retentionUntil).toISOString())}</p>
 <p>{s("هزینه بازفعال‌سازی","Reactivation cost")} · {money(service.advice.activationToman)}</p>
 {staff&&<p>{s("پیشنهاد برای بررسی، اجرا نشده","Proposed for review, not executed")} · <bdi>{service.advice.decision}</bdi></p>}
 </div>}
 {service.review?<p className="break-all">{s("در انتظار بررسی","Review pending")} · <bdi>{service.review}</bdi></p>:!staff&&<>
 <p className="text-sm">{s("برای شروع مجدد، ظرفیت، هزینه و مجوز سرویس جداگانه بررسی می‌شود.","Capacity, price and authorisation require separate review before restart.")}</p>
 <Button variant="outline" disabled={busy||service.owed>0||c.restricted} onClick={async()=>{
 setBusy(true);
 try{const r=await action("reactivation-review-v1",{serviceId:service.id});setMessage(s("درخواست بررسی ثبت شد","Review requested")+" · "+r.id)}
 catch{setMessage(s("امکان ثبت درخواست نیست.","Review unavailable."))}finally{setBusy(false)}
 }}>{s("درخواست بررسی بازفعال‌سازی","Request reactivation review")}</Button></>}
 </div>)}
 {c.rows.map(d=><details key={d.id} className="text-sm space-y-2 border-t pt-3">
 <summary className="cursor-pointer"><bdi>{d.service_id} · {d.kind}</bdi> · {money(d.outstanding)} · {d.outstanding?s("سررسید","Due")+" "+date(d.due_at):s("تسویه شد","Paid")}</summary>
 <p><bdi>{d.resource_id}</bdi> · {date(d.starts)} – {date(d.ends)}</p>
 <p>{s("مبلغ اولیه","Original")} {money(d.original)} · {s("پرداخت","Paid")} {money(d.original-d.outstanding)}</p>
 {d.daily_rate&&<p>{s("نرخ روزانه","Daily rate")} {money(d.daily_rate)}</p>}
 <p>{s("آخرین تغییر","Updated")} {date(d.updated_at)}</p>
 {d.invoice_id&&<a href={"/user-panel?tab=invoice-detail&service="+encodeURIComponent(d.invoice_id)}>{s("فاکتور","Invoice")} <bdi>{d.invoice_id}</bdi></a>}
 {c.events.filter(e=>e.debt_id===d.id).map(e=><div key={e.id} className="break-all">{date(e.at)} · {e.kind} · {money(e.amount)} <bdi>{e.ledger_id}</bdi></div>)}
 {!staff&&<div className="flex flex-wrap gap-2">
 {d.outstanding>0&&<Button disabled={busy||c.available<=0} onClick={()=>void pay(d)}>{s("پرداخت با کیف پول","Pay with wallet")}</Button>}
 <Button variant="outline" asChild><a href={"/user-panel?tab=tickets&newTicket=1&department=billing&debt="+encodeURIComponent(d.id)+(d.invoice_id?"&invoice="+encodeURIComponent(d.invoice_id):"")}>{s("بررسی بدهی","Dispute charge")}</a></Button>
 <Button variant="outline" onClick={()=>window.print()}>{s("چاپ سوابق","Print records")}</Button></div>}
 </details>)}<p role="status">{message}</p></section>
}
type DebtPage = {
 total:number;
 accounts:number;
 outstanding:number;
 overdue:number;
 rows:(Pick<Debt,"id"|"service_id"|"kind"|"resource_id"|"due_at"|"outstanding"|"daily_rate"> & {
   user_id:string;
   account_status:string;
   late_days:number;
   service_status?:string;
   warning:"sent"|"final"|"unknown";
 })[];
};
type DebtSearch={search:string;filter:string;offset:number};

export function DebtQueue(){
 const {action}=usePanelData();
 const {s,rawMoney,fa,n}=usePanelCopy();
 const [page,setPage]=useState<DebtPage>();
 const [detail,setDetail]=useState<Credit>();
 const [selected,setSelected]=useState("");
 const [q,setQ]=useState("");
 const [filter,setFilter]=useState("all");
 const [applied,setApplied]=useState<DebtSearch>({search:"",filter:"all",offset:0});
 const [status,setStatus]=useState("");
 const [busy,setBusy]=useState(false);
 const filters=[
  ["all",s("همه بدهی‌های باز","All outstanding")],
  ["overdue",s("سررسید گذشته","Overdue")],
  ["warning",s("فاقد مدرک اخطار","Missing warning evidence")],
  ["suspended",s("سرویس معلق","Suspended service")],
  ["restricted",s("حساب‌های محدود","Restricted accounts")],
  ["locked",s("قفل مالی","Financial lock")],
 ];
 async function open(query:DebtSearch,userId?:string){
   if(busy)return;
   setBusy(true);
   setDetail(undefined);
   setSelected("");
   setStatus("");
   try{
     if(userId){
       const credit=await action("finance-debts-v1",{userId});
       setSelected(userId);
       setDetail(credit);
     }else{
       const result:DebtPage=await action("finance-debts-v1",query);
       setApplied(query);
       setPage(result);
       if(!result.rows.length)setStatus(s("ردیفی یافت نشد.","No matching rows."));
     }
   }catch{
     setPage(undefined);
     setStatus(s("دسترسی به اطلاعات بدهی فراهم نیست.","Debt records are unavailable."));
   }finally{setBusy(false)}
 }
 return <section className="nv-panel-card space-y-4" aria-busy={busy}>
  <h2 className="font-bold">{s("بدهی‌های باز","Outstanding debts")}</h2>
  <form className="flex flex-wrap gap-2" onSubmit={event=>{
    event.preventDefault();
    void open({search:normalizeDigits(q.trim()),filter,offset:0});
  }}>
   <input aria-label={s("جست‌وجو در بدهی‌ها","Search debts")} placeholder={s("شناسه حساب، سرویس، فاکتور یا منبع","Account, service, invoice or resource ID")}
    className="min-w-0 flex-auto rounded-xl border bg-background p-3" value={q} maxLength={128} onChange={e=>setQ(e.target.value)}/>
   <select aria-label={s("وضعیت بدهی","Debt status")} className="max-w-full rounded-xl border bg-background p-3" value={filter} onChange={e=>setFilter(e.target.value)}>
    {filters.map(([id,label])=><option key={id} value={id}>{label}</option>)}
   </select>
   <Button type="submit" disabled={busy}>{s("جست‌وجو","Search")}</Button>
  </form>
  {page&&<>
   <dl className="nv-panel-grid">
    <div><dt>{s("حساب‌ها","Accounts")}</dt><dd>{n(page.accounts)}</dd></div>
    <div><dt>{s("بدهی‌های باز","Open charges")}</dt><dd>{n(page.total)}</dd></div>
    <div><dt>{s("جمع بدهی نتایج","Outstanding across results")}</dt><dd>{rawMoney(page.outstanding)}</dd></div>
    <div><dt>{s("جمع معوق نتایج","Overdue across results")}</dt><dd>{rawMoney(page.overdue)}</dd></div>
   </dl>
   {page.rows.map(r=><article key={r.id} className="space-y-2 border-t pt-3 text-sm">
    <button className="block text-start break-all font-semibold underline" disabled={busy} onClick={()=>void open(applied,r.user_id)}>
     <bdi>{r.user_id}</bdi> · <bdi>{r.service_id}</bdi> · {rawMoney(r.outstanding)}
    </button>
    <p className="break-all"><bdi>{r.kind} · {r.resource_id}</bdi> · {s("سررسید","Due")} {panelStamp(new Date(r.due_at),fa?"fa-IR":"en-GB", "date")} · {n(r.late_days)} {s("روز تأخیر","days late")}</p>
    <p>{creditLabel(r.account_status,s)} · {r.service_status==="suspended"?s("سرویس معلق","Service suspended"):s("تعلیق تأیید نشده","No confirmed suspension")} · {r.warning==="final"?s("اخطار نهایی","Final notice"):r.warning==="sent"?s("اخطار ثبت شده","Warning recorded"):s("فاقد مدرک اخطار","No warning evidence")}</p>
    {r.daily_rate!=null&&<p>{s("نرخ روزانه دوره","Period daily rate")} · {rawMoney(r.daily_rate)}</p>}
   </article>)}
   <div className="flex flex-wrap gap-2">
    <Button variant="outline" disabled={busy||applied.offset===0} onClick={()=>void open({...applied,offset:Math.max(0,applied.offset-40)})}>{s("قبلی","Previous")}</Button>
    <Button variant="outline" disabled={busy||applied.offset+page.rows.length>=page.total} onClick={()=>void open({...applied,offset:applied.offset+40})}>{s("بعدی","Next")}</Button>
   </div>
  </>}
  {detail&&<div className="space-y-2" tabIndex={-1} autoFocus><bdi className="break-all">{selected}</bdi><DebtOverview credit={detail} staff/></div>}
  <p role="status">{status}</p>
 </section>;
}
