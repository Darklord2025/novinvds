import {useEffect,useState} from "react";
import {Clock,CalendarDays,ChevronLeft,ChevronRight} from "lucide-react";
import {calendarMonth} from "@/lib/panel-calendar";
import {normalizeDigits} from "@/lib/localized-number";
import {panelDateInput,panelDate} from "@/lib/panel-date";
import {Popover,PopoverTrigger,PopoverContent} from "@/components/ui/popover";
import {usePanelCopy} from "./PanelPrimitives";

type Field={value:string;change:(v:string)=>void;label?:string;id?:string;required?:boolean;dateOnly?:boolean};
export function PanelClock({value,change,label,required}:Field){
  const {s,n,fa}=usePanelCopy();
  const [draft,setDraft]=useState(value);
  useEffect(()=>setDraft(value),[value]);
  const valid=/^([01]\d|2[0-3]):[0-5]\d$/.test(draft);
  const [hour,minute]=(valid?draft:value||"00:00").split(":");
  return <div data-panel-clock className="min-w-0 w-24 max-w-full">
    <div className="flex items-center rounded-md border bg-background h-10" dir="ltr">
      <Popover><PopoverTrigger asChild><button className="p-2" type="button" aria-label={s("انتخاب ساعت","Choose time")}><Clock size={16}/></button></PopoverTrigger>
      <PopoverContent data-clock-popover side="bottom" avoidCollisions={false} collisionPadding={12} sideOffset={4} className="w-40 max-w-[calc(100vw-24px)] border-primary/30 shadow-md flex items-center gap-2 p-2" dir="ltr">
        {[24,60].map((limit,i)=><select key={limit} className="min-w-0 rounded border bg-background p-2 flex-1" aria-label={i?s("دقیقه","Minute"):s("ساعت","Hour")} value={i?minute:hour} onChange={e=>{const next=i?hour+":"+e.target.value:e.target.value+":"+minute;setDraft(next);change(next)}}>
          {Array.from({length:limit},(_,j)=>String(j).padStart(2,"0")).map(v=><option key={v} value={v}>{n(v)}</option>)}
        </select>)}
      </PopoverContent></Popover>
      <input data-clock aria-label={label||s("ساعت","Time")} className="w-full min-w-0 bg-transparent" dir="ltr" placeholder="HH:mm" required={required} maxLength={5} value={n(draft)} aria-invalid={!!draft&&!valid}
        ref={el=>el?.setCustomValidity((draft||required)&&!valid?s("ساعت معتبر وارد کنید","Enter a valid time"):"")}
        onChange={e=>{const next=normalizeDigits(e.target.value);setDraft(next);if(/^([01]\d|2[0-3]):[0-5]\d$/.test(next))change(next)}}/>
    </div>
    {!!draft&&!valid&&<small role="alert" className="text-destructive">{s("ساعت نامعتبر","Invalid time")}</small>}
  </div>
}
export default function CampaignExpiry({value,change,label,id,required,dateOnly}:Field){
  const {fa,s,n}=usePanelCopy();
  const now=new Date();
  const today=new Date(now.getTime()-now.getTimezoneOffset()*60000).toISOString().slice(0,10);
  const [selected,time]=value.split("T");
  const formatted=selected?panelDate(selected,fa).split("/").join("-"):"";
  const [draft,setDraft]=useState(formatted);
  useEffect(()=>setDraft(formatted),[formatted]);
  const invalid=!!draft&&!panelDateInput(draft,fa);
  const choose=(day:string)=>{setDraft(day?panelDate(day,fa).split("/").join("-"):"");change(!day||dateOnly?day:day+"T"+(time||"00:00"))};
  const [cursor,setCursor]=useState(selected||today);
  const system=fa?"persian":"gregory";
  const days=calendarMonth(cursor,system);
  const first=new Date(days[0]+"T12:00Z");
  const month=new Intl.DateTimeFormat(fa?"fa-IR":"en-GB",{calendar:system,month:"long",year:"numeric",timeZone:"UTC"}).format(first);
  const solarMonth=Number(new Intl.DateTimeFormat("en-US-u-ca-persian",{month:"numeric",timeZone:"UTC"}).format(new Date(days[14]+"T12:00Z")));
  const color=["bg-emerald-500/10","bg-amber-400/15","bg-orange-500/15","bg-sky-400/15"][Math.floor((solarMonth-1)/3)];
  const Prev=fa?ChevronRight:ChevronLeft,Next=fa?ChevronLeft:ChevronRight;
  return <div className="grid gap-1 min-w-0 text-start text-sm">
    {!id&&<span>{label||s("انقضا (شمسی، اختیاری)","Expiry (Gregorian, optional)")}</span>}
    <div dir="ltr" className="flex items-start gap-1 min-w-0"><div className="flex items-center border rounded-md bg-background h-10 min-w-0 flex-1">
    <Popover onOpenChange={open=>{if(open)setCursor(selected||today)}}>
      <PopoverTrigger asChild><button type="button" data-expiry dir="ltr" aria-label={label||s("انتخاب تاریخ انقضا","Choose expiry")} className="p-2">
        <CalendarDays size={17}/>
      </button></PopoverTrigger>
      <PopoverContent data-expiry-popup dir={fa?"rtl":"ltr"} className="w-[min(320px,92vw)] rounded-xl p-3">
        <div className={"flex items-center justify-between rounded-lg "+color}>
          <button type="button" className="p-2" aria-label={s("ماه قبل","Previous month")} onClick={()=>setCursor(calendarMonth(cursor,system,-1)[0])}><Prev size={18}/></button>
          <strong aria-live="polite">{month}</strong>
          <button type="button" className="p-2" aria-label={s("ماه بعد","Next month")} onClick={()=>setCursor(calendarMonth(cursor,system,1)[0])}><Next size={18}/></button>
        </div>
        <div className="grid grid-cols-7 text-center text-sm my-2">
          {(fa?["ش","ی","د","س","چ","پ","ج"]:["Mo","Tu","We","Th","Fr","Sa","Su"]).map(k=><span key={k} className="text-muted-foreground">{k}</span>)}
          {Array.from({length:(first.getUTCDay()+(fa?1:6))%7},(_,i)=><span key={i}/>)}
          {days.map((day,i)=><button key={day} type="button" data-day={day} aria-pressed={day===selected} aria-current={day===today?"date":undefined}
            onClick={()=>choose(day)} className="grid place-items-center h-9">
            <span className={"grid place-items-center rounded-full size-7 "+(day===selected?"bg-primary text-primary-foreground":"hover:bg-muted")+(day===today?" ring-2 ring-teal-500":"")}>{n(i+1)}</span>
          </button>)}
        </div>
        <div className="flex items-center justify-between gap-2 text-sm">
          <button type="button" onClick={()=>choose("")}>{s("پاک کردن","Clear")}</button>
        </div>
      </PopoverContent>
    </Popover>
      <input data-manual-date id={id} aria-describedby={id?"funding-zone":undefined} aria-label={label||s("تاریخ انقضا","Expiry date")} required={required} aria-invalid={invalid} dir="ltr" placeholder="YYYY-MM-DD" maxLength={10} value={n(draft)}
       className="min-w-0 w-full bg-transparent text-sm" ref={el=>el?.setCustomValidity(invalid?s("تاریخ نامعتبر","Invalid date"):"")}
       onChange={e=>{const text=e.target.value;setDraft(text);const day=panelDateInput(text,fa);if(!text)choose("");else if(day&&normalizeDigits(text).length===10)choose(day)}}
       onBlur={()=>{const day=panelDateInput(draft,fa);if(day)choose(day)}}/>
      </div>
      {!dateOnly&&selected&&<div className="w-24"><PanelClock required value={time||"00:00"} change={v=>change(selected+"T"+v)}/></div>}
    </div>
    {invalid&&<small className="text-destructive" role="alert">{s("تاریخ نامعتبر","Invalid date")}</small>}
  </div>
}
