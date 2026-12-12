import { useEffect, useRef, useState } from "react";
import { ArrowLeft, ArrowRight, BellRing, BookOpen, Megaphone, Package, Pause, Play, Sparkles, Wrench } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { usePanelData } from "@/contexts/PanelDataContext";
import { panelUpdateLink } from "../../../supabase/functions/_shared/panel-update-links";
import type { PanelUpdate } from "@/lib/panel-model";
import { panelDate } from "@/lib/panel-date";
import { usePanelCopy } from "./PanelPrimitives";

const storyDuration = 12_000;
const icons = {service:Package,feature:Sparkles,offer:Megaphone,maintenance:Wrench,urgent:BellRing,guide:BookOpen};

export default function DashboardUpdates({updates}: {updates:PanelUpdate[]}) {
  const {fa,s,n}=usePanelCopy();
  const {action}=usePanelData();
  const [activeId,setActiveId]=useState<string>();
  const [paused,setPaused]=useState(() => typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches);
  const [hidden,setHidden]=useState(() => typeof document !== "undefined" && document.hidden);
  const [elapsed,setElapsed]=useState(0);
  const pending=useRef(new Set<string>());
  const actionRef=useRef(action);
  actionRef.current=action;
  const index=updates.findIndex(item=>item.id===activeId);
  const active=updates[index];
  const href=panelUpdateLink(active?.href);
  const labels={
    service:s("سرویس جدید","New service"),feature:s("امکانات پنل","Panel feature"),
    offer:s("پیشنهاد ویژه","Special offer"),maintenance:s("تغییر خدمات","Service change"),
    urgent:s("اطلاعیه مهم","Important notice"),guide:s("راهنمای جدید","New guide"),
  };
  const nextId=updates[index+1]?.id;
  const previousId=updates[index-1]?.id;
  function show(id?: string) {
    setElapsed(0);
    setActiveId(id);
  }

  useEffect(()=>{
    const update=()=>setHidden(document.hidden);
    document.addEventListener("visibilitychange",update);
    return ()=>document.removeEventListener("visibilitychange",update);
  },[]);

  const read=active?.read;
  useEffect(()=>{
    if (!activeId || read !== false || pending.current.has(activeId)) return;
    pending.current.add(activeId);
    void actionRef.current("panel-update-read-v1",{updateId:activeId})
      .catch(()=>{}).finally(()=>pending.current.delete(activeId));
  },[activeId,read]);

  useEffect(()=>{
    if (!activeId || paused || hidden) return;
    let previous=performance.now();
    const timer=window.setInterval(()=>{
      const now=performance.now();
      const delta=now-previous;
      previous=now;
      setElapsed(value=>Math.min(storyDuration,value+delta));
    },100);
    return ()=>window.clearInterval(timer);
  },[activeId,paused,hidden]);
  useEffect(()=>{
    if (activeId && elapsed>=storyDuration && !paused && !hidden) show(nextId);
  },[activeId,elapsed,paused,hidden,nextId]);

  const Previous=fa?ArrowRight:ArrowLeft, Next=fa?ArrowLeft:ArrowRight;
  return <Card className="rounded-2xl">
    <CardHeader><CardTitle className="flex items-center gap-2 text-base"><BellRing size={19} className="text-blue-500" />
      {s("تازه‌های NovinVDS","What’s new at NovinVDS")}</CardTitle></CardHeader>
    <CardContent>
      {!updates.length && <p className="text-sm text-muted-foreground">{s("فعلاً خبر یا اطلاعیه‌ای برای نمایش نیست.","There are no published updates right now.")}</p>}
      <ul className="flex gap-3 overflow-x-auto pb-2">
        {updates.map(item=>{
          const Icon=icons[item.kind];
          const urgent=item.important || item.kind==="urgent";
          return <li key={item.id} className="w-32 shrink-0 sm:w-40">
            <button type="button" onClick={()=>{
              setPaused(window.matchMedia("(prefers-reduced-motion: reduce)").matches);
              show(item.id);
            }} className="h-full w-full rounded-xl border bg-background p-3 text-start hover:bg-muted focus-visible:outline focus-visible:outline-2 focus-visible:outline-inset focus-visible:outline-primary">
              <span className={"mb-2 inline-flex rounded-full border-2 p-2 "+(urgent?"bg-amber-500/10 text-amber-700 dark:text-amber-300":"bg-blue-500/10 text-blue-700 dark:text-blue-300")+
                (item.read?" border-muted":" border-current")}><Icon size={21} aria-hidden /></span>
              <span className="block break-words text-sm font-semibold">{fa?item.title.fa:item.title.en}</span>
              <span className="mt-1 block text-xs text-muted-foreground">
                {item.read?s("خوانده‌شده","Read"):s("خوانده‌نشده","Unread")}
              </span>
            </button>
          </li>;
        })}
      </ul>
    </CardContent>
    <Dialog open={!!active} onOpenChange={open=>{if(!open) show();}}>
      {active && <DialogContent
        className="max-h-[85dvh] overflow-y-auto text-start"
        dir={fa?"rtl":"ltr"}
        onKeyDown={event=>{
          if(event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
          if(event.key===(fa?"ArrowRight":"ArrowLeft") && previousId){event.preventDefault();show(previousId);}
          if(event.key===(fa?"ArrowLeft":"ArrowRight") && nextId){event.preventDefault();show(nextId);}
        }}>
        <div className="flex gap-1" aria-hidden>
          {updates.map((item,i)=><progress key={item.id} className="h-1 min-w-0 flex-1 accent-primary"
            max={storyDuration} value={i<index?storyDuration:i===index?elapsed:0} />)}
        </div>
        <DialogHeader className="sm:text-start">
          <DialogTitle className="break-words">{fa?active.title.fa:active.title.en}</DialogTitle>
          <DialogDescription>{labels[active.kind]} · {panelDate(active.publishedAt,fa)} · {n(index+1)} / {n(updates.length)}</DialogDescription>
        </DialogHeader>
        <p className="whitespace-pre-wrap break-words text-sm leading-relaxed">{fa?active.body.fa:active.body.en}</p>
        {href && <a href={href} target={href.startsWith("/")?undefined:"_blank"} rel="noopener noreferrer"
          className="text-sm text-primary underline underline-offset-2">{s("جزئیات","Read more")}</a>}
        <div className="flex flex-wrap justify-between gap-2 border-t pt-3">
          <Button size="sm" variant="outline" disabled={!previousId} onClick={()=>show(previousId)}>
            <Previous size={16} />{s("قبلی","Previous")}
          </Button>
          <Button size="sm" variant="ghost" onClick={()=>setPaused(value=>!value)}>
            {paused?<Play size={16}/>:<Pause size={16}/>}
            {paused?s("ادامه","Resume"):s("توقف","Pause")}
          </Button>
          <Button size="sm" variant="outline" disabled={!nextId} onClick={()=>show(nextId)}>
            {s("بعدی","Next")}<Next size={16} />
          </Button>
        </div>
      </DialogContent>}
    </Dialog>
  </Card>;
}
