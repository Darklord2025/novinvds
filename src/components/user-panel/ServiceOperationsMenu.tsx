import { Sheet, SheetContent, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { useIsMobile } from "@/hooks/use-mobile";
import { lazy, Suspense, useState, useRef, useEffect } from "react";
import { ChevronDown } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Popover, PopoverTrigger, PopoverContent } from "@/components/ui/popover";
import type { UnifiedService } from "@/data/userServices";
import { usePanelCopy } from "./PanelPrimitives";

const Actions = lazy(() => import("./ServiceActions"));

export default function ServiceOperationsMenu({service,inline=false}: {service: UnifiedService;inline?:boolean}) {
  const { fa, s } = usePanelCopy();
  const [expanded,setExpanded]=useState(false);
  const trigger=useRef<HTMLButtonElement>(null);
  const mobile=useIsMobile();
  const timer=useRef<number>();
  const cancel=()=>window.clearTimeout(timer.current);
  useEffect(()=>cancel,[]);
  const leave=(event:React.PointerEvent)=>{
    cancel();
    if(!mobile && event.pointerType==="mouse")timer.current=window.setTimeout(()=>{
      if(!document.querySelector("[data-operation-submenu]:hover"))setExpanded(false);
    },550);
  };
  if (!["vps","dedicated","cloud","hourly","multilocation","hosting"].includes(service.kind)) return null;
  if(mobile)return <Sheet open={expanded} onOpenChange={next=>{cancel();setExpanded(next)}}>
    <SheetTrigger asChild><Button ref={trigger} type="button" className="shrink-0 gap-1 px-2" variant="outline" onPointerEnter={cancel}>
      {s("عملیات","Operations")} <ChevronDown size={14} aria-hidden />
    </Button></SheetTrigger>
    <SheetContent side="bottom" dir={fa?"rtl":"ltr"} data-operation-panel={service.id}
      aria-describedby={undefined} onPointerEnter={cancel} onPointerLeave={leave} onKeyDown={cancel}
      className="space-y-4 overflow-y-auto sm:max-w-lg max-h-[90dvh] md:max-h-screen">
      <SheetTitle className="px-8">{service.kind==="hosting"?s("عملیات هاست","Hosting tools"):s("عملیات","Operations")} <bdi className="ms-2" dir="ltr">{service.id}</bdi></SheetTitle>
      <Suspense fallback={<p role="status">{s("بررسی دسترسی سرویس","Checking service access")}</p>}><Actions key={service.id} service={service}/></Suspense>
    </SheetContent>
  </Sheet>;
  return <Popover open={expanded} onOpenChange={next=>{cancel();setExpanded(next)}}>
    <PopoverTrigger asChild>
      <Button ref={trigger} onPointerEnter={cancel} onPointerLeave={leave} type="button" className="shrink-0 gap-1 px-2" variant="outline">
        {s("عملیات","Operations")} <ChevronDown size={14} aria-hidden />
      </Button>
    </PopoverTrigger>
    <PopoverContent dir={fa?"rtl":"ltr"} align="center" side={inline?"bottom":"top"} sideOffset={6} data-operation-panel={service.id} onPointerEnter={cancel} onPointerLeave={leave} onKeyDown={cancel} collisionPadding={12}
      aria-label={s("عملیات سرویس","Service actions")}
      data-host={service.kind==="hosting"||undefined} className="w-[min(26rem,calc(100vw-1.5rem))] data-[operation-panel]:max-w-[18rem] max-h-[min(80dvh,var(--radix-popover-content-available-height))] overflow-y-auto space-y-3">
      <h3 className="rounded-lg bg-primary/10 px-3 py-2 text-sm font-bold break-all">{service.kind==="hosting"?s("عملیات هاست","Hosting tools"):s("عملیات","Operations")} <bdi className="ms-2" dir="ltr">{service.id}</bdi></h3>
      <Suspense fallback={<p role="status">{s("بررسی دسترسی سرویس","Checking service access")}</p>}>
        <Actions key={service.id} service={service}/>
      </Suspense>
    </PopoverContent>
  </Popover>;
}
