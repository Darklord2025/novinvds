import { lazy, Suspense } from "react";
import { ChevronDown } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Popover, PopoverTrigger, PopoverContent } from "@/components/ui/popover";
import type { UnifiedService } from "@/data/userServices";
import { usePanelCopy } from "./PanelPrimitives";

const Actions = lazy(() => import("./ServiceActions"));

export default function ServiceOperationsMenu({service}: {service: UnifiedService}) {
  const { fa, s } = usePanelCopy();
  if (!["vps","dedicated","cloud","hourly","multilocation","hosting"].includes(service.kind)) return null;
  return <Popover>
    <PopoverTrigger asChild>
      <Button type="button" className="shrink-0 gap-1 px-2" variant="outline">
        {s("عملیات","Operations")} <ChevronDown size={14} aria-hidden />
      </Button>
    </PopoverTrigger>
    <PopoverContent dir={fa?"rtl":"ltr"} align="center" side="top" collisionPadding={12}
      aria-label={s("عملیات سرویس","Service actions")}
      className="w-[min(26rem,calc(100vw-1.5rem))] max-h-[min(80dvh,var(--radix-popover-content-available-height))] overflow-y-auto space-y-3">
      <h3 className="text-sm font-bold break-all">{s("عملیات","Operations")} · <bdi dir="ltr">{service.id}</bdi></h3>
      <Suspense fallback={<p role="status">{s("بررسی دسترسی سرویس","Checking service access")}</p>}>
        <Actions key={service.id} service={service}/>
      </Suspense>
    </PopoverContent>
  </Popover>;
}
