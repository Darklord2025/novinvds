import {exportWorkbook,reportDay} from "@/lib/panel-workbook";
import {calendarDay} from "@/lib/panel-calendar";
import BackButton from "./BackButton";
import { panelDate } from "@/lib/panel-date";
import { walletUsageReport } from "@/lib/wallet-usage-report";
import { useState } from "react";
import { Printer, Download } from "lucide-react";
import { Button } from "@/components/ui/button";
import CampaignExpiry from "./CampaignExpiry";
import {panelDateInput} from "@/lib/panel-date";
import { usePanelData } from "@/contexts/PanelDataContext";
import { categoryLabel } from "@/lib/panel-model";
import { PanelHeading, UsageDonut, usePanelCopy } from "./PanelPrimitives";
import { downloadCsv, printReport } from "@/lib/report-export";
export default function WalletUsagePage({ onBack }: { onBack: () => void }) {
  const { data, preview } = usePanelData();
  const { fa, s, n, money, displayUSD } = usePanelCopy();
  const [from, setFrom] = useState(""),
    [to, setTo] = useState(""),
    [category, setCategory] = useState("all"),
    [error, setError] = useState("");
  const { rows:records, categories, invalidDate, reversed } = walletUsageReport(data.ledger, category, from, to, fa);
  const [page,setPage]=useState(0);
  const [chart,setChart]=useState("trend");
  const daily=new Map<string,number>(), groups=new Map<string,number>();
  for(const entry of records){
    const day=calendarDay(entry.at,"Asia/Tehran");
    daily.set(day,(daily.get(day)??0)-entry.amountToman);
    groups.set(entry.category,(groups.get(entry.category)??0)-entry.amountToman);
  }
  const timeline=Array.from(daily).sort(([a],[b])=>a.localeCompare(b));
  const peak=Math.max(1,...daily.values());
  const [sort,setSort]=useState(0);
  const toggleSort=()=>{setPage(0);setSort(sort===1?-1:1)};
  const rows=sort?[...records].sort((a,b)=>sort*a.id.localeCompare(b.id,"en",{numeric:true})):records;
  const last=Math.max(0,Math.ceil(rows.length/10)-1);
  const current=Math.min(last,page);
  const total=rows.reduce((sum,row)=>sum-row.amountToman,0);
  const preset=(length:number)=>{
    const today=calendarDay(new Date().toISOString(),"Asia/Tehran");
    const start=new Date(Date.parse(today)-(length-1)*86400000).toISOString().slice(0,10);
    setError(""); setPage(0);
    setFrom(length?panelDate(start,fa):"");setTo(length?panelDate(today,fa):"");
  };
  const rangeError = invalidDate
    ? s("تاریخ معتبر وارد کنید (سال/ماه/روز).", "Enter a valid date.")
    : reversed
      ? s("تاریخ شروع باید قبل از پایان یا برابر آن باشد.", "Start date must be on or before the end date.")
      : "";
  const headers = [
    s("تاریخ", "Date"),
    s("سرویس", "Service"),
    s("شرح", "Description"),
    s("معادل تومان", "Toman equivalent"),
    s("وضعیت", "Status"),
  ];
  const columns=[s("ردیف","No."),s("شناسه","Reference"),headers[0],s("ساعت","Time"),headers[1],headers[2],s("مقدار","Quantity"),s("هزینه","Cost"),headers[4]];
  const cells = rows.map((r) => [
    panelDate(r.at, fa),
    categoryLabel(r.category, fa),
    r.description,
    n(-r.amountToman),
    s("تاییدشده", "Confirmed"),
  ]);
  return (
    <div className="space-y-5">
      <PanelHeading
        title={s("گزارش ریز مصرف کیف پول", "Wallet usage report")}
        subtitle={s("فقط هزینه‌های تأییدشده بر اساس ساعت تهران", "Confirmed spending only, in Tehran time")}
        action={
          <BackButton variant="outline" onClick={onBack}>

            {s("بازگشت", "Back")}
          </BackButton>
        }
      />
      <div className="flex gap-2 flex-wrap" data-usage-period>
        {[[1,s("امروز","Today")],[7,s("۷ روز","7 days")],[30,s("۳۰ روز","30 days")],[0,s("همه تاریخ‌ها","All dates")]].map(([days,title])=><Button key={days} size="sm" variant="outline" onClick={()=>preset(Number(days))}>{title}</Button>)}
      </div>
      <div className="flex flex-wrap gap-2 items-end [&>button]:h-9 [&>select]:h-9 [&_div.h-10]:h-9" onChange={()=>setPage(0)}>
        <div className="w-36"><CampaignExpiry dateOnly label={s("از تاریخ","From date")} value={panelDateInput(from,fa)||""} change={day=>{setPage(0);setFrom(day?panelDate(day,fa):"")}}/></div>
        <div className="w-36"><CampaignExpiry dateOnly label={s("تا تاریخ","To date")} value={panelDateInput(to,fa)||""} change={day=>{setPage(0);setTo(day?panelDate(day,fa):"")}}/></div>
        <select
          aria-label={s("دسته‌بندی", "Category")}
          className="rounded-lg border bg-card px-3"
          value={category}
          onChange={(e) => setCategory(e.target.value)}
        >
          <option value="all">{s("همه", "All")}</option>
          {categories.map((c) => (
            <option key={c} value={c}>
              {categoryLabel(c, fa)}
            </option>
          ))}
        </select>
        <div className="flex flex-wrap gap-2 items-center"><Button type="button" variant="outline" disabled={!rows.length} onClick={()=>exportWorkbook({fa,kind:"usage",title:s("ریز مصرف","Usage"),headers,filters:[from,to,category],amount:3,status:4,rows:rows.map((r,i)=>[reportDay(r.at),cells[i][1],r.description,-r.amountToman,cells[i][4]])})}>XLSX</Button><Button
          variant="outline"
          disabled={!rows.length}
          onClick={() => downloadCsv("wallet-usage.csv", headers, cells)}
        >
          <Download size={16} />
          {s("دانلود گزارش", "Download report")}
         CSV</Button></div>
        <Button
          disabled={!rows.length}
          onClick={() => {
            setError("");
            try {
              printReport(
                s("گزارش کیف پول", "Wallet report"),
                headers,
                cells,
                fa,
                preview,
              );
            } catch {
              setError(
                s(
                  "باز شدن پنجره چاپ مسدود شده است.",
                  "The print window was blocked.",
                ),
              );
            }
          }}
        >
          <Printer size={16} />
          {s("چاپ گزارش", "Print report")}
        </Button>
      </div>
      <p role="status" className="text-sm text-rose-700 dark:text-rose-300">{rangeError || error}</p>
      {!rangeError && <div className="rounded-2xl border bg-card p-5">
        <div className="grid gap-2 md:grid-cols-3">
          {[[s("کل هزینه","Total cost"),rows.length?money(total):"—"],
            [s("میانگین هر ردیف","Average per entry"),rows.length?money(displayUSD?total/rows.length:Math.round(total/rows.length)):"—"],
            [s("انواع سرویس","Service types"),n(groups.size)]].map(([title,value])=>
            <div key={title} className="rounded-xl border bg-muted/30 px-3 py-2 text-sm text-muted-foreground">{title}<strong className="block mt-1 text-xl text-foreground tabular-nums">{value}</strong></div>)}
        </div>
        <div className="flex flex-wrap gap-2 my-3" data-report-views>
          {[["trend",s("روند مصرف","Trend")],["share",s("سهم انواع سرویس","Share by type")],["table",s("تفکیک","Breakdown")]].map(([key,title])=>
            <Button key={key} size="sm" aria-pressed={chart===key} variant={chart===key?"default":"outline"} onClick={()=>setChart(key)}>{title}</Button>)}
        </div>
        {!records.length?<p>{s("در این بازه مصرفی ثبت نشده","No usage in this period")}</p>:chart==="share"?<UsageDonut ledger={records}/>:chart==="table"?
          <table className="w-full text-start text-sm"><thead><tr><th>{s("نوع سرویس","Type")}</th><th>{s("هزینه","Cost")}</th></tr></thead>
          <tbody>{Array.from(groups,([key,sum])=><tr key={key} className="text-center border-t"><td>{categoryLabel(key,fa)}</td><td>{money(sum)}</td></tr>)}</tbody></table>:
          <div className="flex items-end gap-2" dir="ltr">
          <div className="mb-3 h-[176px] flex flex-col justify-between text-xs tabular-nums">{[peak,peak*.75,peak/2,peak*.25,0].map((v,i)=><span key={i}>{money(displayUSD?v:Math.round(v))}</span>)}</div>
          <div className="flex min-w-0 flex-1 h-56 gap-1 overflow-x-auto items-end" style={{background:"repeating-linear-gradient(to top,transparent 0 39px,hsl(var(--muted-foreground) / .32) 39px 40px) 0 bottom 20px / 100% 161px no-repeat"}} dir="ltr">{timeline.map(([day,sum])=>{
            const detail=panelDate(day,fa)+"  "+money(sum);
            return <div key={day} tabIndex={0} aria-label={detail} title={detail} className="group min-w-max px-1 flex-1 h-full flex flex-col justify-end items-center">
              <small className="whitespace-nowrap tabular-nums mb-1">{money(sum)}</small>
              <div className="bg-primary rounded-t w-3/4 max-w-12" style={{height:Math.max(0,160*sum/peak)}}/>
              <small className="h-5">{panelDate(day,fa).slice(-5)}</small></div>})}</div></div>}
      </div>}
      <div className="nv-ledger rounded-2xl border overflow-x-auto">
        <button type="button" data-sort-id className="nv-ledger-label p-3 text-sm" onClick={toggleSort}>{columns[1]} {sort===1?"↑":sort===-1?"↓":"↕"}</button>
        <table className="w-full text-sm text-start">
          <thead className="bg-muted">
            <tr>
              {columns.map((h,index) => (
                <th scope="col" key={h} className="p-3 text-center" aria-sort={index===1?(sort===1?"ascending":sort===-1?"descending":"none"):undefined}>
                  {index===1?<button type="button" data-sort-id className="nv-sort-desktop" onClick={toggleSort}>{h} {sort===1?"↑":sort===-1?"↓":"↕"}</button>:h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.slice(current*10,current*10+10).map((entry,i) => (
              <tr key={i} className="border-t">
                {[n(current*10+i+1),n(entry.id),panelDate(entry.at,fa),/[T ]\d{2}:\d{2}/.test(entry.at)&&Number.isFinite(Date.parse(entry.at))?new Date(entry.at).toLocaleTimeString(fa?"fa-IR":"en-GB",{timeZone:"Asia/Tehran",hour:"2-digit",minute:"2-digit"}):"—",categoryLabel(entry.category,fa),entry.description,"—",money(-entry.amountToman),s("تأییدشده","Confirmed")].map((v, j) => (
                  <td key={j} className="p-3 text-center">
                    <span className="nv-ledger-label text-muted-foreground" aria-hidden="true">{columns[j]}</span>
                    <bdi className={j===1?"break-all":""} dir={j===1?"ltr":"auto"}>{v}</bdi>
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
        {last>0&&<div className="flex gap-2 items-center justify-center p-2"><Button disabled={!current} onClick={()=>setPage(current-1)}>{s("قبلی","Previous")}</Button><bdi dir="ltr">{n(current+1)} / {n(last+1)}</bdi><Button disabled={current===last} onClick={()=>setPage(current+1)}>{s("بعدی","Next")}</Button></div>}
        {!rangeError && !cells.length && (
          <p className="p-6 text-center text-muted-foreground">
            {s("رکوردی در این بازه نیست.", "No records in this period.")}
          </p>
        )}
      </div>
    </div>
  );
}
