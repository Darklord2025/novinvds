import {BackControl} from "./BackButton";
import {searchEdit} from "@/lib/panel-display-text";
import {useState} from "react";
import {usePanelData} from "@/contexts/PanelDataContext";
import {panelDate} from "@/lib/panel-date";
import {Button} from "@/components/ui/button";
import {usePanelCopy} from "./PanelPrimitives";

const kinds:Record<string,[string,string]>={
  withdraw:["درخواست برداشت","Withdrawal request"],
  "bank-deposit":["واریز بانکی","Bank deposit"],
  "wallet-gateway":["درگاه بانکی","Bank gateway"],
  "tron-payment":["پرداخت تتر","USDT payment"],
  faucetpay:["پرداخت FaucetPay","FaucetPay payment"]
};
export function isFinanceRequest(r:{kind:string}) {return Object.prototype.hasOwnProperty.call(kinds,r.kind)}
export default function CustomerFinanceRequests({back}:{back:()=>void}){
  const {data}=usePanelData();
  const {s,fa,money,n}=usePanelCopy();
  const [filter,setFilter]=useState("pending");
  const [query,setQuery]=useState("");
  const all=data.requests.filter(isFinanceRequest);
  const rows=all.filter(r=>(filter==="all"||r.status===filter)&&[r.id,r.fundingCode].some(v=>v?.toLowerCase().includes(query.trim().toLowerCase())));
  const labels:Record<string,string>={pending:s("در انتظار بررسی","Pending review"),approved:s("تأیید شده","Approved"),rejected:s("رد شده","Rejected"),completed:s("انجام شده","Completed"),awaiting_payment:s("در انتظار پرداخت","Awaiting payment"),cancelled:s("لغو شده","Cancelled"),expired:s("منقضی","Expired")};
  const headers=[s("شماره درخواست","Request ID"),s("موضوع","Subject"),s("تاریخ","Date"),s("ساعت","Time"),s("مبلغ","Amount"),s("وضعیت","Status"),s("جزئیات","Details")];
  return <section data-my-requests className="space-y-4">
    <header className="flex flex-col items-start gap-2"><BackControl onClick={back}>{s("بازگشت","Back")}</BackControl><h1 className="font-bold text-lg">{s("پیگیری درخواست‌های مالی","Track financial requests")}</h1></header>
    <div className="flex flex-wrap gap-2">
      <input className="rounded-lg border bg-background px-3 py-2 max-w-full" aria-label={s("شماره پیگیری","Reference")} placeholder={s("شماره پیگیری","Reference")} value={n(query)} onChange={e=>setQuery(searchEdit(e.currentTarget,n))}/>
      <select className="rounded-lg border bg-background px-2" aria-label={headers[5]} value={filter} onChange={e=>setFilter(e.target.value)}>
        <option value="all">{s("همه وضعیت‌ها","All statuses")}</option>
        {[...new Set(["pending",...all.map(r=>r.status)])].map(k=><option key={k} value={k}>{labels[k]||k}{k==="pending"?" ("+n(all.filter(r=>r.status===k).length)+")":""}</option>)}
      </select>
    </div>
    {!rows.length?<p role="status" className="rounded-xl border p-5 text-sm">{filter==="pending"&&!query?s("درخواست مالی در انتظار بررسی ندارید.","No financial requests awaiting review."):s("درخواستی یافت نشد.","No matching requests.")}</p>:
    <div className="nv-ledger overflow-x-auto rounded-xl border"><table className="w-full text-sm text-center"><thead className="bg-muted"><tr>{headers.map(h=><th className="p-2" key={h}>{h}</th>)}</tr></thead>
    <tbody>{rows.map(r=><tr className="border-t" key={r.id}>{[r.id,s(...kinds[r.kind]),panelDate(r.createdAt,fa),
      /[T ]\d{2}:\d{2}/.test(r.createdAt)&&Number.isFinite(Date.parse(r.createdAt))?new Date(r.createdAt).toLocaleTimeString(fa?"fa-IR":"en-GB",{timeZone:"Asia/Tehran",hour12:false}):"—",
      r.amountToman==null?"—":money(r.amountToman),labels[r.status]||r.status].map((v,i)=><td key={headers[i]} className="p-2"><span className="nv-ledger-label">{headers[i]}</span><bdi className={i===0?"break-all":"whitespace-nowrap"}>{v}</bdi></td>)}
      <td className="p-2"><details><summary className="cursor-pointer text-primary">{headers[6]}</summary>{s("شماره پیگیری","Reference")} <bdi className="break-all">{r.fundingCode||r.id}</bdi>{r.walletKind&&<p>{r.walletKind==="commission"?s("پورسانت","Commission"):s("اعتبار","Credit")}</p>}</details></td>
    </tr>)}</tbody></table></div>}
  </section>
}
