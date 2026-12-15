import { useSearchParams } from "react-router-dom";
import { ChevronDown } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu, DropdownMenuTrigger, DropdownMenuContent,
  DropdownMenuLabel, DropdownMenuItem, DropdownMenuSeparator,
} from "@/components/ui/dropdown-menu";
import type { UnifiedService } from "@/data/userServices";
import { usePanelCopy } from "./PanelPrimitives";

// These are section links only. Device actions and access links must be
// obtained in the destination view for this account and device.
export default function ServiceOperationsMenu({ service }: {service: UnifiedService}) {
  const { fa, s } = usePanelCopy();
  const [, setParams] = useSearchParams();
  const { id, kind, billingCycle } = service;
  if (!["vps","dedicated","cloud","hourly","multilocation","hosting"].includes(kind)) return null;
  const item = (section: string, f: string, e: string) => (
    <DropdownMenuItem onSelect={() => setParams(current => {
      const next = new URLSearchParams(current);
      next.set("tab", kind + "-management");
      next.set("service", id);
      next.set("section", section);
      return next;
    }, {replace:true})}>{s(f,e)}</DropdownMenuItem>
  );
  return <DropdownMenu dir={fa ? "rtl" : "ltr"}>
    <DropdownMenuTrigger asChild>
      <Button type="button" className="shrink-0 gap-1 px-2" variant="outline">
        {s("عملیات","Operations")} <ChevronDown size={14} aria-hidden />
      </Button>
    </DropdownMenuTrigger>
    <DropdownMenuContent align="start" className="w-60 max-h-[var(--radix-dropdown-menu-content-available-height)] overflow-y-auto">
      <DropdownMenuLabel className="break-all"><bdi>{id}</bdi></DropdownMenuLabel>
      <DropdownMenuSeparator />
      {kind === "hosting" ? <>
        {item("overview","وضعیت و دسترسی هاست","Hosting status and access")}
        {item("domains","دامنه و DNS","Domains / DNS")}
        {item("files","فایل و FTP","Files / FTP")}
        {item("database","پایگاه داده","Databases")}
        {item("email","ایمیل","Mail")}
        {item("tools","ابزارها و پشتیبان","Tools and backups")}
        {item("security","امنیت و سوابق","Security and history")}
        {item("resources","منابع هاست","Hosting resources")}
        {item("billing","صورتحساب تمدید","Renewal invoices")}
      </> : <>
        {kind === "dedicated" ? item("operations","کنترل دستگاه و سوابق","Hardware controls and history")
          : kind === "hourly" || billingCycle === "Hourly" ? item("operations","عملیات و مصرف ساعتی","Operations and hourly usage")
          : billingCycle === "Daily" ? item("operations","عملیات و دوره روزانه","Operations and daily term")
          : kind === "multilocation" ? item("operations","عملیات و محدودیت انتقال IP","Operations and IP move rules")
          : item("operations","کنترل سرور و سوابق","Server controls and history")}
        {kind === "dedicated" && item("upgrade","بررسی ارتقای سخت‌افزار","Hardware upgrade review")}
        {kind === "multilocation" ? item("network","موقعیت‌ها، شبکه و IP","Locations, network and IP") : item("network","شبکه و IP","Network and IP")}
        {item("properties","مشخصات و منابع","Properties and resources")}
        {item("drives","دیسک‌ها","Drives")}
        {item("console","دسترسی کنسول","Console availability")}
        {item("snapshots","اسنپ‌شات‌ها","Snapshots")}
        {item("backups","پشتیبان‌ها","Backups")}
        {item("monitoring","مانیتورینگ","Monitoring")}
        <DropdownMenuSeparator />
        {item("schedules","زمان‌بندی","Schedules")}
      </>}
    </DropdownMenuContent>
  </DropdownMenu>;
}
