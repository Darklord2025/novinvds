import {useState} from "react";
import {usePanelData} from "@/contexts/PanelDataContext";
import {calendarDay,calendarMonth} from "@/lib/panel-calendar";
import {panelDate} from "@/lib/panel-date";
import {accountWallet,categoryLabel} from "@/lib/panel-model";
import {spendingForecast} from "@/lib/spending-forecast";
import {UsageDonut,usePanelCopy} from "./PanelPrimitives";

export default function SpendingSummary(){
  const {data}=usePanelData();
  const {s,fa,money,n}=usePanelCopy();
  const [range,setRange]=useState("month");
  const [category,setCategory]=useState("all");
  const [view,setView]=useState("trend");
  const today=calendarDay(new Date().toISOString(),"Asia/Tehran");
  const month=calendarMonth(today,fa?"persian":"gregory").filter(d=>d<=today);
  let monthCost=0;
  const days=range==="month"?month:
    Array.from({length:range==="week"?7:1},(_,i)=>new Date(Date.parse(today)-(range==="week"?6-i:0)*86400000).toISOString().slice(0,10));
  const balance=accountWallet(data).balance;
  const forecast=spendingForecast(data.ledger,balance,data.walletAlerts?.monthlySpendingToman);
  const daily=new Map<string,number>(), groups=new Map<string,number>();
  const entries=data.ledger.filter(r=>{
    if(r.status!=="confirmed"||r.amountToman>=0||!Number.isFinite(r.amountToman)||["withdraw","commission-transfer"].includes(r.category)||!Number.isFinite(Date.parse(r.at)))return false;
    const day=calendarDay(r.at,"Asia/Tehran");
    if(category!=="all"&&category!==r.category)return false;
    if(month.includes(day))monthCost-=r.amountToman;
    if(!days.includes(day))return false;
    daily.set(day,(daily.get(day)??0)-r.amountToman);
    groups.set(r.category,(groups.get(r.category)??0)-r.amountToman);
    return true;
  });
  const complete=data.creditLedgerComplete===true;
  const values=days.map(d=>daily.get(d)??0);
  const max=Math.max(1,...values);
  const points=values.map((v,i)=>[values.length===1?150:8+284*i/(values.length-1),95-85*v/max]);
  return <section data-spending className="space-y-3 text-sm min-w-0">
    <div className="flex flex-wrap gap-2 justify-between">
      <select aria-label={s("بازه مصرف","Spending period")} className="rounded-lg border bg-background p-1" value={range} onChange={e=>setRange(e.target.value)}>
        <option value="day">{s("امروز","Today")}</option><option value="week">{s("۷ روز اخیر","Last 7 days")}</option><option value="month">{s("ماه جاری","This month")}</option>
      </select>
      <select className="max-w-full rounded-lg border bg-background p-1" aria-label={s("نوع سرویس","Service type")} value={category} onChange={e=>setCategory(e.target.value)}>
        <option value="all">{s("همه انواع سرویس","All service types")}</option>
        {Array.from(new Set(data.ledger.filter(r=>r.status==="confirmed"&&r.amountToman<0&&!["withdraw","commission-transfer"].includes(r.category)).map(r=>r.category))).map(key=><option value={key} key={key}>{categoryLabel(key,fa)}</option>)}
      </select>
      <div className="flex gap-1">{[["trend",s("روند","Trend")],["share",s("سهم","Share")],["table",s("جدول","Table")]].map(([key,title])=>
        <button type="button" className="rounded-lg px-2 py-1 aria-pressed:bg-primary aria-pressed:text-primary-foreground" key={key} aria-pressed={key===view} onClick={()=>setView(key)}>{title}</button>)}</div>
    </div>
    <dl className="flex flex-wrap gap-3 justify-between">{[
      [s("امروز","Today"),category==="all"&&forecast?money(forecast.today):complete||daily.has(today)?money(daily.get(today)??0):"—"],
      [s("ماه جاری","This month"),monthCost||complete?money(monthCost):"—"],
      [s("مصرف ثبت‌شده","Recorded spending"),entries.length||complete?money(values.reduce((a,b)=>a+b,0)):"—"],
      [s("موجودی","Balance"),money(balance)]
    ].map(([label,value])=><div key={label}><dt className="text-muted-foreground">{label}</dt><dd className="font-semibold">{value}</dd></div>)}</dl>
    <div className="max-h-52 overflow-auto rounded-xl bg-muted/25 p-2">
      {!entries.length?<p className="text-center pt-12">{s("مصرفی در این بازه ثبت نشده است.","No recorded spending in this period.")}</p>:view==="share"?<UsageDonut ledger={entries}/>:view==="table"?
        <table className="w-full text-start"><thead><tr><th>{s("نوع سرویس","Service type")}</th><th>{s("هزینه","Cost")}</th><th>{s("سهم","Share")}</th></tr></thead><tbody>{Array.from(groups,([key,value])=><tr key={key} className="border-t text-center"><td className="py-2">{categoryLabel(key,fa)}</td><td>{money(value)}</td><td>{new Intl.NumberFormat(fa?"fa-IR":"en-US",{style:"percent",maximumFractionDigits:1}).format(value/values.reduce((a,b)=>a+b,0))}</td></tr>)}</tbody></table>:
        <div dir="ltr"><svg viewBox="0 0 300 105" className="w-full h-32 text-blue-500" role="img" aria-label={s("مصرف ثبت‌شده روزانه","Recorded daily spending")}>
          <path d={"M"+points.join(" L")} stroke="currentColor" fill="none" strokeWidth="2" strokeLinejoin="round"/>
          {points.map(([x,y],i)=><circle key={days[i]} cx={x} cy={y} tabIndex={0} aria-label={panelDate(days[i],fa)+" · "+money(values[i])} r={4} fill="currentColor"><title>{panelDate(days[i],fa)} · {money(values[i])}</title></circle>)}
        </svg><div className="flex justify-between"><span>{panelDate(days[0],fa)}</span><span>{panelDate(today,fa)}</span></div></div>}
    </div>
    {forecast && <details><summary className="cursor-pointer">{s("جزئیات برآورد","Forecast details")}</summary>
      <dl className="grid gap-1">{[[s("ماه میلادی جاری","Current Gregorian month"),money(forecast.total)],[s("هفت روز اخیر","Last seven days"),complete?money(forecast.week):"—"],[s("ماه قبل","Previous month"),complete?money(forecast.previous):"—"],[s("برآورد پایان ماه","Projected month-end spending"),forecast.projected===null?"—":money(forecast.projected)]].map(([key,v])=><div key={key} className="flex justify-between"><dt>{key}</dt><dd>{v}</dd></div>)}</dl>
    </details>}
    <p className="text-muted-foreground">{forecast?.remaining!=null?s("دوام تخمینی اعتبار بر اساس روزهای کامل ماه میلادی","Estimated credit based on completed days this Gregorian month")+" · "+n(forecast.remaining)+" "+s("روز","days"):s("برای برآورد دوام اعتبار دادهٔ کافی نداریم.","Not enough data to estimate credit duration.")}</p>
  </section>
}
