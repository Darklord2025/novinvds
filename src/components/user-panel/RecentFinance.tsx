import { ChevronLeft, ChevronRight } from "lucide-react";
import { usePanelData } from "@/contexts/PanelDataContext";
import { inToman, invoiceServiceNames, invoiceTotals, statusLabels } from "@/lib/billing";
import { categoryLabel } from "@/lib/panel-model";
import { panelDate } from "@/lib/panel-date";
import { usePanelCopy } from "./PanelPrimitives";
import "./financial-panel.css";

type Props = {limit?:number;viewAll?:()=>void; openInvoice?:(id:string)=>void};
export default function RecentFinance({limit,openInvoice,viewAll}:Props){
  const {data}=usePanelData();
  const {fa,s,n,money}=usePanelCopy();
  const Arrow=fa?ChevronLeft:ChevronRight;
  const title=openInvoice?s("فاکتورهای اخیر","Recent invoices"):s("تراکنش‌های اخیر","Recent transactions");
  const headers=[openInvoice?s("شناسه و سرویس","ID and service"):s("نام تراکنش","Transaction name"),s("تاریخ","Date"),s("ساعت","Time"),s("مبلغ","Amount"),s("وضعیت","Status")];
  const rows=openInvoice?data.invoices.slice(0,limit).map(i=>({
    id:i.id, date:i.issueDate, amount:inToman(invoiceTotals(i).total,i.currency),
    label:invoiceServiceNames(i), state:statusLabels[i.status][fa?0:1],
  })):data.ledger.slice(0,limit).map(r=>({
    id:r.id,date:r.at,amount:r.amountToman,label:r.description||categoryLabel(r.category,fa),
    state:r.status==="confirmed"?s("تأییدشده","Confirmed"):r.status==="pending"?s("در انتظار","Pending"):"—",
  }));
  const confirmed=viewAll&&!openInvoice?data.ledger.slice(0,limit).filter(r=>r.status==="confirmed"):[];
  const credit=confirmed.reduce((a,r)=>a+Math.max(0,r.amountToman),0);
  const debit=confirmed.reduce((a,r)=>a+Math.max(0,-r.amountToman),0);
  return <section style={viewAll?{display:"flex",flexDirection:"column",alignSelf:"stretch"}:undefined} dir={fa?"rtl":"ltr"} className="nv-recent rounded-2xl border bg-card min-w-0" data-recent={openInvoice?"invoices":"transactions"}>
    <h2 className="px-4 py-3 font-bold">{title}</h2>
    {rows.length ? <table aria-label={title} className="w-full text-sm">
      <thead><tr>{headers.map(h=><th scope="col" key={h}>{h}</th>)}</tr></thead>
      <tbody>{rows.map(r=><tr key={r.id} className="border-t">
        <td data-title={headers[0]}>{openInvoice?<button className="text-start hover:underline" onClick={()=>openInvoice(r.id)}>
          <span className="flex items-center gap-1 font-semibold"><bdi dir="ltr" title={r.id}>{n(r.id)}</bdi></span>
          <bdi title={r.label}>{n(r.label)}</bdi>
        </button>:<bdi>{r.label}</bdi>}</td>
        <td data-title={headers[1]}><bdi dir="ltr">{panelDate(r.date,fa)}</bdi></td>
        <td data-title={headers[2]}><bdi dir="ltr">{/[T ]\d{2}:\d{2}/.test(r.date) && Number.isFinite(Date.parse(r.date)) ? new Date(r.date).toLocaleTimeString(fa?"fa-IR":"en-GB",{timeZone:"Asia/Tehran",hour:"2-digit",minute:"2-digit",hour12:false}) : "—"}</bdi></td>
        <td data-title={headers[3]} className="font-semibold"><bdi>{money(r.amount)}</bdi></td>
        <td data-title={headers[4]} className="relative"><span>{r.state}</span>{openInvoice && <button className="inline-flex p-1 align-middle nv-recent-eye" aria-label={s("نمایش فاکتور ","View invoice ")+r.id} onClick={()=>openInvoice(r.id)}><Arrow size={20}/></button>}</td>
      </tr>)}</tbody>
    </table>:<p className="px-4 pb-4">{s("موردی ثبت نشده است.","No records yet.")}</p>}
    {confirmed.length>0&&<div className="p-3 text-xs" data-recent-totals>
      <h3 className="font-semibold mb-2">{s("خلاصهٔ همین تراکنش‌های تأییدشده","Confirmed transactions shown above")}</h3>
      <div className="grid grid-cols-3 gap-1">
        {[s("واریز","Credits"),s("برداشت و مصرف","Debits and usage"),s("خالص گردش","Net flow")].map((label,i)=>
          <div key={label} className={"rounded-lg p-2 text-center "+["bg-emerald-500/10","bg-orange-500/10","bg-blue-500/10"][i]}>{label}<strong className="block mt-1 [overflow-wrap:anywhere]">{money([credit,debit,credit-debit][i])}</strong></div>)}
      </div>
    </div>}
    {viewAll&&<footer className="mt-auto p-3"><button className="border rounded-lg py-2 w-full text-sm text-primary hover:bg-muted" onClick={viewAll}>{openInvoice?s("مشاهدهٔ همه فاکتورها","View all invoices"):s("مشاهدهٔ همه تراکنش‌ها","View all transactions")}</button></footer>}
  </section>
}
