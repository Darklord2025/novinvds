import {useLocalSetting} from "./useLocalSetting";
import { gregorianDay } from "@/lib/panel-date";
import { useEffect, useMemo, useRef, useState } from "react";
import { CalendarDays, ChevronLeft, ChevronRight, Plus } from "lucide-react";
import { usePanelData } from "@/contexts/PanelDataContext";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { calendarDay, calendarLocale,calendarMonth,calendarSources,type CalendarSystem,type PersonalCalendarEvent } from "@/lib/panel-calendar";
import { usePanelCopy } from "./PanelPrimitives";

const browserZone=Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
const dateAtNoon=(day:string)=>new Date(day+"T12:00:00.000Z");
const offsetDay=(day:string,days:number)=>new Date(dateAtNoon(day).getTime()+days*86400000).toISOString().slice(0,10);
const control="rounded-lg border bg-background px-2 py-1.5 text-sm";

export default function DashboardCalendar({onNavigate}:{onNavigate:(path:string)=>void}) {
  const {data,action,preview}=usePanelData();
  const {fa,s,n}=usePanelCopy();
  const [zone,setZone]=useLocalSetting("zone","");
  const [format,setFormat]=useLocalSetting("date-format","default");
  const zones=useMemo(()=>(Intl as typeof Intl & {supportedValuesOf?:(key:string)=>string[]}).supportedValuesOf?.("timeZone")??[browserZone,"Asia/Tehran","UTC"],[]);
  const timeZone=zones.includes(zone)?zone:browserZone;
  const [now,setNow]=useState(Date.now);
  const today=calendarDay(new Date(now).toISOString(),timeZone);
  const [selected,setSelected]=useState(today);
  const [calendar,setCalendar]=useLocalSetting("calendar","");
  const [hour12,setHour12]=useState(false);
  const [seconds,setSeconds]=useState(false);
  const system=calendar==="persian"||calendar==="gregory"?calendar:(fa?"persian":"gregory");
  const locale=calendarLocale(fa,system);
  const days=useMemo(()=>calendarMonth(selected,system),[selected,system]);
  const first=days[0], last=days[days.length-1];
  const [events,setEvents]=useState<PersonalCalendarEvent[]>([]);
  const [revision,setRevision]=useState(0);
  const [loadFailed,setLoadFailed]=useState(false);
  const [open,setOpen]=useState(false);
  const [title,setTitle]=useState("");
  const [at,setAt]=useState("");
  const [remindAt,setRemindAt]=useState("");
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState("");
  const call=useRef(action);
  call.current=action;

  useEffect(()=>{
    setNow(Date.now());
    const timer=window.setInterval(()=>setNow(Date.now()),seconds?1000:15000);
    return ()=>window.clearInterval(timer);
  },[seconds]);
  useEffect(()=>{
    let active=true;
    setLoadFailed(false);
    const since=dateAtNoon(offsetDay(first,-2)).toISOString();
    const until=dateAtNoon(offsetDay(last,2)).toISOString();
    void call.current("calendar-events-v1",{since,until})
      .then(result=>{if(active)setEvents(result.events);})
      .catch(()=>{if(active)setLoadFailed(true);});
    return ()=>{active=false;};
  },[first,last,revision]);

  const displayDay=new Intl.DateTimeFormat(locale,{day:"numeric",timeZone:"UTC"});
  const displayMonth=new Intl.DateTimeFormat(locale,{month:"long",year:"numeric",timeZone:"UTC"});
  const displayDate=format==="text"?new Intl.DateTimeFormat(locale,{year:"numeric",month:"long",day:"numeric",timeZone:"UTC"}):format==="numeric"?{format:(value:Date|number)=>{
    const parts=new Intl.DateTimeFormat(locale,{year:"numeric",month:"2-digit",day:"2-digit",timeZone:"UTC"}).formatToParts(value);
    return ["year","month","day"].map(k=>parts.find(p=>p.type===k)?.value).join("/");
  }}:system==="gregory"?{format:(value:Date|number)=>n(gregorianDay(new Date(value),"UTC"))}:new Intl.DateTimeFormat(locale,{dateStyle:"full",timeZone:"UTC"});
  const formatter=new Intl.DateTimeFormat(locale,{hour:"2-digit",minute:"2-digit",
    second:seconds?"2-digit":undefined,hour12,timeZone});
  const sources=useMemo(()=>calendarSources(data),[data]);
  const dayOf=(at:string)=>calendarDay(at,timeZone);
  const calendarEntries=[...sources,...events];
  const totals=new Map<string,number>();
  for(const entry of calendarEntries) {
    const day=dayOf(entry.at);
    totals.set(day,(totals.get(day) ?? 0)+1);
  }
  const selectedEvents=events.filter(event=>dayOf(event.at)===selected);
  const selectedSources=sources.filter(item=>dayOf(item.at)===selected);
  const weekStarts=fa?6:1;
  const shift=(dateAtNoon(first).getUTCDay()-weekStarts+7)%7;
  const weekday=new Intl.DateTimeFormat(locale,{weekday:"short",timeZone:"UTC"});
  const labels={invoice:s("سررسید فاکتور","Invoice due"),service:s("انقضای سرویس","Service expiry"),
    domain:s("انقضای دامنه","Domain expiry"),notice:s("اطلاعیه","Announcement")};
  const Prev=fa?ChevronRight:ChevronLeft,Next=fa?ChevronLeft:ChevronRight;
  function openEvent(day:string,name="") {
    setAt(day+"T12:00");
    setTitle(name.slice(0,120));
    setRemindAt("");
    setError("");
    setOpen(true);
  }

  return <Card className="rounded-2xl">
    <CardHeader><CardTitle className="flex items-center gap-2 text-base"><CalendarDays size={19} className="text-blue-500"/>
      {s("تقویم و یادآورها","Calendar and reminders")}</CardTitle></CardHeader>
    <CardContent className="grid gap-5 xl:grid-cols-2">
      <div className="min-w-0 space-y-3">
        <div className="flex flex-wrap items-center gap-2">
          <select className={control} value={system} aria-label={s("نوع تقویم","Calendar system")}
            onChange={event=>setCalendar(event.target.value as CalendarSystem)}>
            <option value="persian">{s("شمسی","Persian")}</option>
            <option value="gregory">{s("میلادی","Gregorian")}</option>
          </select>
          <select className={control} aria-label={s("قالب تاریخ","Date format")} value={format} onChange={e=>setFormat(e.target.value)}>
            <option value="default">{s("پیش‌فرض","Default")}</option><option value="numeric">{s("عددی","Numeric")}</option><option value="text">{s("متنی","Text")}</option>
          </select>
          <select className={control+" max-w-full"} aria-label={s("منطقه زمانی","Time zone")} value={zone} onChange={e=>setZone(e.target.value)}>
            <option value="">{s("خودکار","Automatic")} · {browserZone}</option>{zones.map(z=><option key={z}>{z}</option>)}
          </select>
          <Button size="sm" variant="outline" onClick={()=>setSelected(today)}>{s("امروز","Today")}</Button>
        </div>
        <div className="flex items-center justify-between gap-2">
          <Button size="icon" variant="ghost" aria-label={s("ماه قبل","Previous month")}
            onClick={()=>setSelected(calendarMonth(selected,system,-1)[0])}><Prev size={18}/></Button>
          <h3 className={"font-semibold rounded-full px-3 py-1 "+["bg-emerald-500/15","bg-amber-400/20","bg-orange-500/15","bg-sky-400/15"][Math.floor((Number(new Intl.DateTimeFormat("en-US-u-ca-persian",{month:"numeric",timeZone:"UTC"}).format(dateAtNoon(days[Math.floor(days.length/2)])))-1)/3)]}>{displayMonth.format(dateAtNoon(first))}</h3>
          <Button size="icon" variant="ghost" aria-label={s("ماه بعد","Next month")}
            onClick={()=>setSelected(calendarMonth(selected,system,1)[0])}><Next size={18}/></Button>
        </div>
        <div className="grid grid-cols-7 mx-auto max-w-sm gap-y-0.5 text-center">
          {Array.from({length:7},(_,i)=>{
            const date=new Date(Date.UTC(2026,0,4+(weekStarts+i)%7));
            return <div key={i} className="truncate text-xs text-muted-foreground">{weekday.format(date)}</div>;
          })}
          {Array.from({length:shift},(_,i)=><span key={"skip-"+i} aria-hidden />)}
          {days.map(day=><button type="button" key={day} aria-pressed={day===selected}
            aria-current={day===today?"date":undefined}
            aria-label={displayDate.format(dateAtNoon(day))+(totals.has(day)?" · "+s("دارای رویداد","Has events"):"")}
            className={"relative min-h-9 rounded-lg text-sm focus-visible:outline focus-visible:outline-primary hover:bg-muted"}
            onClick={()=>setSelected(day)}>
            <span className={"inline-grid size-7 place-items-center rounded-full "+(day===selected?"bg-blue-600 text-white ":"")+(day===today?"ring-2 ring-teal-500":"")}>{displayDay.format(dateAtNoon(day))}</span>
            {totals.has(day) && <span aria-hidden className="absolute bottom-1 start-1/2 size-1 rounded-full bg-current" />}
          </button>)}
        </div>
      </div>
      <div className="min-w-0 space-y-4">
        <div className="flex flex-wrap items-center gap-3 border-b pb-3">
          <div className="me-auto">
            <time dateTime={new Date(now).toISOString()} className="block text-xl font-bold tabular-nums">{formatter.format(now)}</time>
            <bdi className="text-xs text-muted-foreground">{timeZone==="Asia/Tehran"?s("به وقت تهران","Tehran Time"):timeZone} ({n(new Intl.DateTimeFormat("en",{timeZone,timeZoneName:"longOffset"}).formatToParts(now).find(p=>p.type==="timeZoneName")?.value.replace("GMT","UTC")||"UTC")})</bdi>
          </div>
          <select aria-label={s("قالب ساعت","Clock format")} className={control} value={hour12?"12":"24"}
            onChange={event=>setHour12(event.target.value==="12")}>
            <option value="24">{s("۲۴ ساعته","24-hour")}</option>
            <option value="12">{s("۱۲ ساعته","12-hour")}</option>
          </select>
          <label className="flex items-center gap-1 text-sm"><input type="checkbox" checked={seconds}
            onChange={event=>setSeconds(event.target.checked)} />{s("ثانیه","Seconds")}</label>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="font-semibold"><bdi dir={format==="numeric"||format==="default"&&system==="gregory"?"ltr":fa?"rtl":"ltr"}>{displayDate.format(dateAtNoon(selected))}</bdi></h3>
          <Button size="sm" variant="outline" onClick={()=>openEvent(selected<=today?offsetDay(today,1):selected)}><Plus size={15}/>{s("رویداد شخصی","Personal event")}</Button>
        </div>
        {loadFailed && <p role="alert" className="text-sm text-destructive">{s("رویدادهای شخصی در دسترس نیستند.","Personal events could not be loaded.")}</p>}
        {!loadFailed && !selectedEvents.length && !selectedSources.length &&
          <p className="text-sm text-muted-foreground">{s("برای این روز رویدادی ثبت نشده است.","No events for this day.")}</p>}
        <ul className="divide-y">
          {selectedSources.map(item=><li key={item.id} className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm">
            <span className="break-all"><span className="text-muted-foreground">{labels[item.type]} · </span>
              <bdi>{n(typeof item.title==="string"?item.title:item.title[fa?"fa":"en"])}</bdi></span>
            <div className="flex flex-wrap gap-1">
              {"path" in item && <Button variant="link" size="sm" onClick={()=>onNavigate(item.path)}>
                {s("مشاهده جزئیات","View details")}</Button>}
              {selected>today && <Button variant="outline" size="sm" onClick={()=>{
                const name=typeof item.title==="string"?item.title:item.title[fa?"fa":"en"];
                openEvent(selected,(labels[item.type]+" · "+n(name)).slice(0,120));
              }}>{s("تنظیم یادآور","Set reminder")}</Button>}
            </div>
          </li>)}
          {selectedEvents.map(item=><li key={item.id} className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm">
            <div className="min-w-0">
              <p className={"break-words "+(item.completedAt?"line-through":"")}>{item.title}</p>
              <span className="text-xs text-muted-foreground">{formatter.format(new Date(item.at))}
                {item.remindAt && " · "+s("یادآور","Reminder")+" "+(system==="gregory"?n(gregorianDay(new Date(item.remindAt),timeZone))+" "+new Intl.DateTimeFormat(locale,{timeStyle:"short",timeZone}).format(new Date(item.remindAt)):new Intl.DateTimeFormat(locale,{dateStyle:"short",timeStyle:"short",timeZone}).format(new Date(item.remindAt)))}
              </span>
            </div>
            {item.completedAt?<span className="text-xs">{s("انجام شده","Completed")}</span>:
              <Button size="sm" variant="outline" disabled={busy} onClick={async()=>{
                setBusy(true);setError("");
                try{await action("calendar-complete-v1",{id:item.id});setRevision(value=>value+1);}
                catch{setError(s("وضعیت ذخیره نشد.","Could not save completion."));}
                finally{setBusy(false);}
              }}>{s("علامت‌گذاری انجام‌شده","Mark complete")}</Button>}
          </li>)}
        </ul>
        {!open && error && <p role="alert" className="text-sm text-destructive">{error}</p>}
      </div>
      <Dialog open={open} onOpenChange={value=>{if(!busy)setOpen(value);}}>
        <DialogContent dir={fa?"rtl":"ltr"}>
          <DialogHeader className="sm:text-start"><DialogTitle>{s("رویداد شخصی","Personal event")}</DialogTitle>
            <DialogDescription>{preview?s("رویداد پیش‌نمایش","Preview event"):s("منطقهٔ زمانی مرورگر","Browser time zone")} · {browserZone}</DialogDescription>
          </DialogHeader>
          <form className="space-y-3" onSubmit={async event=>{
            event.preventDefault();
            if(busy)return;
            const time=Date.parse(at),reminder=remindAt?Date.parse(remindAt):null;
            if(!title.trim() || !Number.isFinite(time) || time<=Date.now() ||
              (reminder!==null && (!Number.isFinite(reminder) || reminder<=Date.now() || reminder>time))){
              setError(s("عنوان و زمان معتبر آینده را وارد کنید.","Enter a title and valid future times."));return;
            }
            setBusy(true);setError("");
            try{
              const iso=new Date(time).toISOString();
              await action("calendar-create-v1",{title:title.trim(),at:iso,remindAt:reminder===null?null:new Date(reminder).toISOString()});
              setSelected(dayOf(iso));setRevision(value=>value+1);setOpen(false);
            }catch{setError(s("رویداد ذخیره نشد.","Could not save the event."));}
            finally{setBusy(false);}
          }}>
            <Label className="block space-y-1">{s("عنوان رویداد","Event title")}
              <Input maxLength={120} required value={title} onChange={event=>setTitle(event.target.value)} /></Label>
            <Label className="block space-y-1">{s("زمان رویداد","Event time")}
              <Input type="datetime-local" required value={at} onChange={event=>setAt(event.target.value)} /></Label>
            <Label className="block space-y-1">{s("زمان یادآور (اختیاری)","Reminder time (optional)")}
              <Input type="datetime-local" value={remindAt} max={at} onChange={event=>setRemindAt(event.target.value)} /></Label>
            {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
            <Button type="submit" disabled={busy}>{s("ذخیره رویداد","Save event")}</Button>
          </form>
        </DialogContent>
      </Dialog>
    </CardContent>
  </Card>;
}
