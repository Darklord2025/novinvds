import {useState} from "react";
import {usePanelData} from "@/contexts/PanelDataContext";
import {usePanelCopy} from "./PanelPrimitives";
import {Button} from "@/components/ui/button";
import {settlementSummary,type Credit,type Debt} from "@/lib/credit-policy";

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
 const date=(v:string)=>new Date(v).toLocaleString(fa?"fa-IR":"en-GB");
 async function pay(d:Debt){
   const amount=Math.min(c.available,d.outstanding);
   if(!amount||busy||!window.confirm(s("پرداخت از اعتبار کیف پول","Pay from wallet")+" · "+money(amount)))return;
   setBusy(true);
   try{const r=await action("debt-pay-v1",{id:d.id,amount,requestId:crypto.randomUUID()});
    setMessage(r.paid>0?s("پرداخت ثبت شد","Payment recorded")+" · "+money(r.paid):s("پرداختی ثبت نشد","No payment recorded"));
   }catch{setMessage(s("وضعیت را دوباره بررسی کنید.","Check the latest status."))}finally{setBusy(false)}
 }
 const states:Record<string,string>={NORMAL:s("عادی","Normal"),OVERDUE:s("سررسید گذشته","Overdue"),PAYMENT_WARNING:s("هشدار پرداخت","Payment warning"),RESTRICTED:s("محدودیت مالی","Restricted"),FINANCIAL_LOCKED:s("قفل مالی","Financial lock"),UNDER_REVIEW:s("در حال بررسی","Under review")};
 return <section className="nv-panel-card space-y-3"><h2 className="font-bold">{s("وضعیت مالی","Financial status")} · {states[c.status]??c.status}</h2>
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
 <Button variant="outline" asChild><a href={"/user-panel?tab=tickets&newTicket=1&department=billing"+(d.invoice_id?"&invoice="+encodeURIComponent(d.invoice_id):"")}>{s("بررسی بدهی","Dispute charge")}</a></Button>
 <Button variant="outline" onClick={()=>window.print()}>{s("چاپ سوابق","Print records")}</Button></div>}
 </details>)}<p role="status">{message}</p></section>
}
export function DebtQueue(){
 const {action}=usePanelData(),{s,rawMoney}=usePanelCopy();
 const [rows,setRows]=useState<(Debt&{user_id:string})[]>([]),[detail,setDetail]=useState<Credit>(),[q,setQ]=useState(""),[status,setStatus]=useState("");
 async function open(userId?:string){
 setDetail(undefined);setStatus("");
 try{const r=await action("finance-debts-v1",{userId});if(userId)setDetail(r);else{setRows(r.rows);if(!r.rows.length)setStatus(s("موردی نیست","No entries"))}}
 catch{setStatus(s("دسترسی فراهم نیست","Access unavailable"))}}
 const list=rows.filter(r=>[r.user_id,r.service_id,r.kind].join(" ").includes(q.trim()));
 return <section className="nv-panel-card space-y-3"><Button variant="outline" onClick={()=>void open()}>{s("بدهی‌های باز","Outstanding debts")}</Button>
 {rows.length>0&&<><input aria-label={s("جست‌وجو","Search")} className="rounded border bg-background p-2 w-full" value={q} onChange={e=>setQ(e.target.value)}/>
 <p>{s("جمع معوق در فهرست","Overdue in this list")} · {rawMoney(list.reduce((t,r)=>t+(Date.parse(r.due_at)<Date.now()?r.outstanding:0),0))}</p>
 {list.map((r,i)=><button className="block text-start break-all" key={i} onClick={()=>void open(r.user_id)}>{r.user_id} · {r.service_id} · {rawMoney(r.outstanding)} · {r.due_at.slice(0,10)}</button>)}</>}
 {detail&&<DebtOverview credit={detail} staff/>}<p role="status">{status}</p></section>
}
