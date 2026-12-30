import {searchEdit} from "@/lib/panel-display-text";
import {exportWorkbook,reportDay} from "@/lib/panel-workbook";
import CampaignExpiry,{PanelClock} from "./CampaignExpiry";
import BackButton from "./BackButton";
import { useState } from "react";
import { usePanelData } from "@/contexts/PanelDataContext";
import { categoryLabel } from "@/lib/panel-model";
import {Dialog,DialogContent,DialogHeader,DialogTitle,DialogDescription} from "@/components/ui/dialog";
import {calendarDay} from "@/lib/panel-calendar";
import { panelDate } from "@/lib/panel-date";
import { searchText } from "@/lib/localized-number";
import { downloadCsv } from "@/lib/report-export";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { PanelHeading, usePanelCopy } from "./PanelPrimitives";
export default function TransactionsPage({ onBack }: { onBack?: () => void }) {
  const { data } = usePanelData();
  const { s, n, fa, money, displayUnit } = usePanelCopy();
  const [query, setQuery] = useState(""),
    [status, setStatus] = useState("all"),
    [direction, setDirection] = useState("all");
  const [from,setFrom]=useState(""),[to,setTo]=useState(""),[detail,setDetail]=useState("");
  const [since,setSince]=useState("00:00"),[until,setUntil]=useState("23:59");
  const start=from?from+"T"+since:"",end=to?to+"T"+until:"";
  const minute=(at:string)=>calendarDay(at,"Asia/Tehran")+"T"+new Date(at).toLocaleTimeString("en-GB",{timeZone:"Asia/Tehran",hour:"2-digit",minute:"2-digit",hourCycle:"h23"});
  const invalid=start===null||end===null||Boolean(start&&end&&start>end);
  const selected=data.ledger.find(r=>r.id===detail);
  const rows = data.ledger.filter(
    (r) =>
      !invalid && (!(start||end)||(Number.isFinite(Date.parse(r.at))&&(!start||minute(r.at)>=start)&&(!end||minute(r.at)<=end))) &&
      (status === "all" || r.status === status) &&
      (direction === "all" ||
        (direction === "credit" ? r.amountToman > 0 : r.amountToman < 0)) &&
      searchText([r.description, r.id, categoryLabel(r.category, fa),r.at,panelDate(r.at,fa)].join(" "))
        .includes(searchText(query)),
  );
  const headers = [
      s("شناسه", "Reference"),
      s("تاریخ", "Date"),
      s("نوع تراکنش", "Type"),
      s("شرح", "Description"),
      s("مبلغ — تومان", "Amount — Toman"),
      s("وضعیت", "Status"),
    ],
    cells = rows.map((r) => [
      r.id,
      panelDate(r.at, fa),
      categoryLabel(r.category, fa),
      r.description,
      n(r.amountToman),
      r.status === "confirmed"
        ? s("تاییدشده", "Confirmed")
        : s("در انتظار", "Pending"),
    ]);
  const columns=[s("ردیف","No."),headers[0],headers[1],s("ساعت","Time"),...headers.slice(2),s("عملیات","Actions")];
  return (
    <div className="space-y-5">
      <PanelHeading
        title={s("تراکنش‌های مالی", "Financial transactions")}
        subtitle={s(
          "واریز، برداشت، پرداخت و پورسانت؛ مجزا از گزارش مصرف سرویس‌ها",
          "Deposits, withdrawals, payments and commission, separate from service usage",
        )}
        action={
          onBack && (
            <BackButton variant="outline" onClick={onBack}>
              {s("بازگشت", "Back")}
            </BackButton>
          )
        }
      />
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 [&>*]:text-xs [&_strong]:text-xl [&_strong]:tabular-nums" data-tx-summary>
        {(["confirmed","pending"] as const).map(key=>{
          const group=rows.filter(r=>r.status===key);
          return <section key={key} className="rounded-xl border bg-card p-3 text-sm">
            {key==="confirmed"?s("خالص تأییدشده","Confirmed net"):s("خالص در انتظار","Pending net")}
            <strong className="block mt-1">{group.length?money(group.reduce((sum,r)=>sum+r.amountToman,0)):"—"}</strong>
          </section>
        })}
        <div className="rounded-xl border bg-card p-3 text-sm">{s("تعداد نتایج","Results")}<strong className="block mt-1">{n(rows.length)}</strong></div>
      </div>
      <div className="nv-tx-filter flex flex-wrap items-end gap-2">
        <CampaignExpiry dateOnly label={s("از تاریخ","From date")} value={from} change={setFrom}/>
        <div className="grid gap-1 text-sm">{s("ساعت شروع","Start time")}<PanelClock required label={s("ساعت شروع","Start time")} value={since} change={setSince}/></div>
        <CampaignExpiry dateOnly label={s("تا تاریخ","To date")} value={to} change={setTo}/>
        <div className="grid gap-1 text-sm">{s("ساعت پایان","End time")}<PanelClock required label={s("ساعت پایان","End time")} value={until} change={setUntil}/></div>
        {invalid&&<p role="alert">{s("بازه تاریخ معتبر نیست.","Invalid date range.")}</p>}
        <Input
          aria-label={s("جستجوی تراکنش", "Search transactions")}
          placeholder={s(
            "جستجو بر اساس شناسه یا شرح",
            "Search reference or description",
          )}
          className="min-w-40 flex-1 h-10"
          value={n(query)}
          onChange={(e) => setQuery(searchEdit(e.currentTarget,n))}
        />
        <select
          className="border rounded-xl bg-card px-2 h-10 text-sm"
          aria-label={s("وضعیت تراکنش", "Transaction status")}
          value={status}
          onChange={(e) => setStatus(e.target.value)}
        >
          {[
            ["all", "همه وضعیت‌ها", "All statuses"],
            ["confirmed", "تاییدشده", "Confirmed"],
            ["pending", "در انتظار", "Pending"],
          ].map(([id, f, en]) => (
            <option key={id} value={id}>
              {s(f, en)}
            </option>
          ))}
        </select>
        <select
          className="border rounded-xl bg-card px-2 h-10 text-sm"
          aria-label={s("جهت تراکنش", "Transaction direction")}
          value={direction}
          onChange={(e) => setDirection(e.target.value)}
        >
          {[
            ["all", "واریز و برداشت", "All movements"],
            ["credit", "ورودی", "Credits"],
            ["debit", "خروجی", "Debits"],
          ].map(([id, f, en]) => (
            <option key={id} value={id}>
              {s(f, en)}
            </option>
          ))}
        </select>
      </div>
      <div className="flex justify-end">
        <div className="flex flex-wrap gap-2 items-center"><Button type="button" variant="outline" disabled={invalid} onClick={()=>exportWorkbook({fa,kind:"transactions",title:s("تراکنش‌ها","Transactions"),headers,filters:[start,end,query,status,direction],amount:4,status:5,rows:rows.map((r,i)=>[r.id,reportDay(r.at),cells[i][2],r.description,r.amountToman,cells[i][5]])})}>XLSX</Button><Button
          disabled={invalid}
          variant="outline"
          onClick={() => downloadCsv("transactions.csv", headers, cells.map((row,i)=>row.map((v,j)=>j===4?rows[i].amountToman:v)))}
        >
          {s("دانلود گزارش تراکنش", "Export transactions")}
         CSV</Button></div>
      </div>
      <Dialog open={!!selected} onOpenChange={open=>{if(!open)setDetail("")}}>
        <DialogContent dir={fa?"rtl":"ltr"}>
          <DialogHeader className="!text-start"><DialogTitle>{s("جزئیات تراکنش","Transaction details")}</DialogTitle>
            <DialogDescription><bdi dir="ltr" className="break-all">{selected?.id}</bdi></DialogDescription>
          </DialogHeader>
          {selected&&<dl className="grid gap-3 text-sm">{[
            [headers[1],panelDate(selected.at,fa)],
            [columns[3],/[T ]\d{2}:\d{2}/.test(selected.at)&&Number.isFinite(Date.parse(selected.at))?new Date(selected.at).toLocaleTimeString(fa?"fa-IR":"en-GB",{timeZone:"Asia/Tehran",hour12:false}):"—"],
            [headers[2],categoryLabel(selected.category,fa)],[headers[3],selected.description],
            [s("مبلغ","Amount"),money(selected.amountToman)],[headers[5],selected.status==="confirmed"?s("تأییدشده","Confirmed"):s("در انتظار","Pending")]
          ].map(([label,value])=><div className="grid grid-cols-[minmax(5rem,30%)_1fr] gap-3 border-b pb-2" key={label}><dt className="text-muted-foreground">{label}</dt><dd className="break-words min-w-0 text-end font-semibold"><bdi>{value}</bdi></dd></div>)}</dl>}
        </DialogContent>
      </Dialog>
      <div className="nv-ledger overflow-x-auto border rounded-2xl bg-card">
        <table className="w-full text-start text-sm">
          <thead className="bg-blue-500/5">
            <tr>
              {columns.map((h,index) => (
                <th scope="col" key={h} className="p-2 text-center">
                  {index===6 && displayUnit==="USD"?"USD":h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {cells.map((row, i) => (
              <tr key={rows[i].id} className="border-t">
                {[n(i+1),n(row[0]),row[1],/[T ]\d{2}:\d{2}/.test(rows[i].at) && Number.isFinite(Date.parse(rows[i].at)) ? new Date(rows[i].at).toLocaleTimeString(fa?"fa-IR":"en-GB",{timeZone:"Asia/Tehran",hour:"2-digit",minute:"2-digit",hour12:false}):"—", ...row.slice(2),""].map((v, j) => (
                  <td
                    key={j}
                    className={
                      "p-2 md:text-center [overflow-wrap:anywhere] " +
                      (j === 6
                        ? rows[i].amountToman > 0
                          ? "text-emerald-700 dark:text-emerald-300"
                          : "text-rose-700 dark:text-rose-300"
                        : "")
                    }
                  >
                    <span className="nv-ledger-label text-muted-foreground" aria-hidden="true">{j===6 && displayUnit==="USD"?"USD":columns[j]}</span>
                    {j===8?<Button variant="outline" size="sm" data-tx-view onClick={()=>setDetail(rows[i].id)}>{s("جزئیات","Details")}</Button>:j === 6 ? <bdi>{money(rows[i].amountToman)}</bdi> : <bdi dir={j===1?"ltr":"auto"}>{v}</bdi>}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
        {!rows.length && (
          <p className="p-8 text-center text-muted-foreground">
            {s(
              "تراکنشی با این فیلتر پیدا نشد.",
              "No transactions match your filters.",
            )}
          </p>
        )}
      </div>
    </div>
  );
}
