import {useState} from "react";
import {usePanelData} from "@/contexts/PanelDataContext";
import {usePanelCopy} from "./PanelPrimitives";
import {Button} from "@/components/ui/button";
import type {HourlyStatement} from "../../../supabase/functions/_shared/hourly-statement";

export default function HourlyUsage({serviceId}:{serviceId:string}){
 const {action,preview}=usePanelData(),{s,n,rawMoney}=usePanelCopy();
 const [start,setStart]=useState(()=>new Date(Math.floor(Date.now()/3600000)*3600000-3600000).toISOString().slice(0,16));
 const [result,setResult]=useState<{report:HourlyStatement;issuable:boolean;checksum:string}>(),[invoice,setInvoice]=useState("");
 const [busy,setBusy]=useState(false),[error,setError]=useState(false);
 const labels={cpu:s("پردازنده","CPU"),ram:s("حافظه","Memory"),disk:s("دیسک","Disk"),ip:"IP",traffic:s("ترافیک","Traffic"),
   license:s("مجوز نرم‌افزار","Software licence"),backup:s("پشتیبان","Backup"),snapshot:s("اسنپ‌شات","Snapshot")};
 async function run(issue:boolean){
   setBusy(true);setError(false);
   try{
     if(issue && result){
       const value=await action("hourly-invoice-v1",{serviceId,start:result.report.start,checksum:result.checksum});
       setInvoice(value.invoiceId);
     }else{
       setResult(undefined);setInvoice("");
       setResult(await action("hourly-statement-v1",{serviceId,start:new Date(start+"Z").toISOString()}));
     }
   }catch{setError(true);setResult(undefined);}finally{setBusy(false);}
 }
 return <section className="space-y-3 rounded-xl border p-4 text-sm">
   <h3 className="font-semibold">{s("گزارش مصرف ساعتی","Hourly usage statement")}</h3>
   {preview?<p>{s("اندازه‌گیری واقعی مصرف در پیش‌نمایش موجود نیست.","Verified hourly metering is unavailable in preview.")}</p>:<>
     <label className="grid gap-1">{s("شروع ساعت مصرف (UTC)","Usage hour start (UTC)")}
       <input type="datetime-local" step={3600} disabled={busy} className="rounded-md border bg-background p-2" value={start}
         onChange={e=>{setStart(e.target.value);setResult(undefined);setInvoice("");}}/></label>
     <Button variant="outline" disabled={busy || !start} onClick={()=>void run(false)}>{s("دریافت گزارش","Get usage statement")}</Button></>}
   {result&&<><ul className="divide-y">{result.report.lines.map((l,i)=><li className="py-2" key={i}>{labels[l.meter]} ·
     <bdi>{n(l.quantityMilli/1000)} {l.unit}</bdi> × {rawMoney(l.rateToman)} = {rawMoney(l.amountToman)}</li>)}</ul>
     <p>{s("جمع پیش از مالیات","Subtotal before VAT")} · {rawMoney(result.report.subtotalToman)}</p>
     {result.issuable&&!invoice&&<Button disabled={busy} onClick={()=>void run(true)}>{s("صدور فاکتور این ساعت","Issue invoice for this hour")}</Button>}</>}
   {invoice&&<p role="status">{s("شماره فاکتور","Invoice ID")} · <bdi>{invoice}</bdi></p>}
   {error&&<p role="alert">{s("دریافت یا تأیید گزارش ممکن نشد.","The usage statement could not be retrieved or verified.")}</p>}
 </section>;
}
