import DashboardOrder from "./DashboardOrder";
import {calendarSources,calendarDay} from "@/lib/panel-calendar";
import {panelDate} from "@/lib/panel-date";
import SpendingSummary from "./SpendingSummary";
import RecentFinance from "./RecentFinance";
import {ServiceSite} from "./ServiceSite";
import { ServiceMark } from "./ServiceMark";
import ServiceOperationsMenu from "./ServiceOperationsMenu";
import CountryFlag from "@/components/public/CountryFlag";
import { ServiceCost } from "./ServiceCost";

import MarketRates from "./MarketRates";
import ReferralReward from "./ReferralReward";
import DashboardUpdates from "./DashboardUpdates";
import DashboardCalendar from "./DashboardCalendar";
import { useServiceCatalog } from "@/contexts/PanelDataContext";
import React, { useState } from "react";
import {
  Wallet,
  Server,
  Globe,
  Ticket,
  Plus,
  ArrowUpLeft,
  Receipt,
  Activity,
  RefreshCw,
  Settings,
  ChevronLeft,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardHeader, CardTitle, CardContent } from "@/components/ui/card";


import { accountWallet } from "@/lib/panel-model";
import {
  matchesServiceFilter,
  type ServiceFilter,
} from "@/lib/service-filters";
import ServiceFilters from "./ServiceFilters";
import { usePanelData } from "@/contexts/PanelDataContext";
import {
  ColorStat,

  PanelHeading,
  usePanelCopy,
} from "./PanelPrimitives";
import { formatMoney } from "@/lib/billing";
export default function Dashboard({
  navigateToServiceOrderPage: onNavigate,
}: {
  navigateToServiceOrderPage: (path: string) => void;
  onResetRequest?: (type: string, id: string) => void;
}) {
  const { userServices, userDomains } = useServiceCatalog();
  const { data } = usePanelData();
  const { fa, s, n, money } = usePanelCopy();
  const [kind, setKind] = useState<ServiceFilter>("all");
  const today=calendarDay(new Date().toISOString(),"Asia/Tehran");
  const upcoming=calendarSources(data).flatMap(item=>{
    if(item.type!=="service" && item.type!=="domain")return [];
    const day=calendarDay(item.at,"Asia/Tehran");
    const left=(Date.parse(day)-Date.parse(today))/86400000;
    const hosting=item.type==="service"&&data.services.some(v=>"service:"+v.id===item.id&&v.kind==="hosting");
    return left>=0?[{...item,day,left,hosting}]:[];
  }).sort((a,b)=>a.left-b.left).slice(0,5);
  const wallet = accountWallet(data);
  const services = userServices.filter((v) => v.kind!=="network" && matchesServiceFilter(v, kind));
  return (
    <div className="space-y-6 min-w-0" dir={fa ? "rtl" : "ltr"}>
      <DashboardUpdates updates={(data.updates || []).filter(item=>!item.id.startsWith("sample-update-"))} />
      <ReferralReward />
      <PanelHeading
        title={s(
          "به پنل NovinVDS خوش آمدید",
          "Welcome to your NovinVDS panel",
        )}
        subtitle={s(
          "مدیریت آسان سرویس‌ها، صورتحساب و پشتیبانی، در یک نگاه",
          "Your services, billing and support at a glance",
        )}
      />
      <div className="grid grid-cols-2 xl:grid-cols-4 gap-3 md:gap-4">
        <ColorStat
          title={s("موجودی کیف پول", "Wallet balance")}
          value={money(wallet.balance)}
          icon={Wallet}
          color="blue"
          hint={s("موجودی تأییدشده", "Confirmed balance")}
        />
        <ColorStat
          title={s("سرویس‌های من", "My services")}
          value={n(userServices.length)}
          icon={Server}
          color="green"
          hint={s("مشاهده و مدیریت یکپارچه", "Unified service management")}
        />
        <ColorStat
          title={s("دامنه‌های من", "My domains")}
          value={n(userDomains.length)}
          icon={Globe}
          color="purple"
          hint={s("فعال، در حال انقضا و منقضی", "Active, expiring and expired")}
        />
        <ColorStat
          title={s("تیکت‌های باز", "Open tickets")}
          value={n(data.tickets.filter((t) => t.status !== "closed").length)}
          icon={Ticket}
          color="amber"
          hint={s("همراه شما در تمام مراحل", "We are here to help")}
        />
      </div>
      <DashboardCalendar onNavigate={onNavigate} />
      <div className="grid lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)] gap-5 lg:items-stretch">
        <Card className="rounded-2xl shadow-sm">
          <CardHeader className="flex-row justify-between gap-3">
            <CardTitle className="flex gap-2 items-center text-base">
              <Activity className="text-blue-500" size={19} />
              {s("مصرف موجودی بر اساس سرویس", "Wallet spending by service")}
            </CardTitle>
            <Button
              size="sm"
              variant="ghost"
              onClick={() => onNavigate("/wallet-usage")}
            >
              {s("گزارش ریز مصرف", "Usage report")}
              <ArrowUpLeft size={15} />
            </Button>
          </CardHeader>
          <CardContent>
            <SpendingSummary />
          </CardContent>
        </Card>
        <Card className="rounded-2xl shadow-sm">
          <CardHeader>
            <CardTitle className="text-base">
              {s("دسترسی سریع", "Quick actions")}
            </CardTitle>
          </CardHeader>
          <CardContent className="grid grid-cols-2 gap-3">
            {[
              [
                "/order-services", Plus, s("سفارش سرویس","Order service"), "text-cyan-600 bg-cyan-500/10"
              ],
              ["/servers", Server, s("سرویس‌های من","My services"), "text-indigo-500 bg-indigo-500/10"],
              [
                "/wallet-topup", Wallet, s("افزایش موجودی","Top up"),
                "text-blue-500 bg-blue-500/10",
              ],
              [
                "/invoices",
                Receipt,
                s("فاکتورها", "Invoices"),
                "text-purple-500 bg-purple-500/10",
              ],
              [
                "/tickets/new",
                Ticket,
                s("تیکت جدید","New ticket"),
                "text-emerald-500 bg-emerald-500/10",
              ],
              [
                "/domains",
                Globe,
                s("دامنه‌ها", "Domains"),
                "text-orange-500 bg-orange-500/10",
              ],
            ].map(([path, Icon, label, color]) => {
              const I = Icon as typeof Wallet;
              return (
                <button
                  key={String(path)}
                  onClick={() => onNavigate(String(path))}
                  className="rounded-xl border p-3 text-start hover:shadow-sm transition-shadow"
                >
                  <span className={"inline-flex p-2 rounded-lg " + color}>
                    <I size={20} />
                  </span>
                  <span className="block mt-3 text-sm font-semibold">
                    {String(label)}
                  </span>
                </button>
              );
            })}
          </CardContent>
        </Card>
      </div>
      <Card className="rounded-2xl shadow-sm">
        <CardHeader className="gap-4">
          <div className="flex justify-between items-center">
            <CardTitle className="text-base">
              {s("سرویس‌های من", "My services")}
            </CardTitle>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => onNavigate("/servers")}
            >
              {s("مشاهده همه", "View all")}
            </Button>
          </div>
          {kind==="license" && <Button variant="outline" onClick={()=>onNavigate("/order/licenses")}>{s("لایسنس‌ها · به‌زودی ارائه می‌شود","Licences · Coming soon")}</Button>}
          <ServiceFilters value={kind} onChange={setKind} />
        </CardHeader>
        <CardContent className="grid sm:grid-cols-2 xl:grid-cols-3 gap-4">
          {!services.length && (
            <p className="col-span-full py-6 text-sm text-muted-foreground">
              {s("سرویسی یافت نشد.", "No services found.")}
            </p>
          )}
          {services.map((v) => (
            <article
              key={v.id}
              className="nv-panel-card flex flex-col gap-2 relative overflow-hidden"
            >
              <div
                className={
                  "absolute top-0 inset-x-0 h-1 " +
                  (v.kind === "hosting"
                    ? "bg-purple-500"
                    : v.kind === "dedicated"
                      ? "bg-amber-500"
                      : "bg-blue-500")
                }
              />
              <div className="flex justify-between gap-2">
                <div className="min-w-0"><strong dir={fa?"rtl":"ltr"} className="flex items-center gap-1 text-sm break-words"><CountryFlag code={v.country} size={16}/> <ServiceMark service={v}/><bdi title={v.name} className="line-clamp-2">{v.kind==="multilocation" && /^(سرور مولتی‌لوکیشن|Multi-location( VPS)?)$/i.test(v.name)?s("سرور چند لوکیشنه","Multi-Location"):v.name}</bdi></strong>
                  <div className="text-sm text-start"><bdi dir="ltr">{v.id}</bdi></div></div>
                <span className={"self-start whitespace-nowrap text-xs px-2 py-1 rounded-full "+(v.status==="active"?"text-emerald-700 dark:text-emerald-300 bg-emerald-500/10":"bg-muted text-foreground")}>
                  {({active:s("فعال","Active"),pending:s("در انتظار","Pending"),expired:s("منقضی","Expired"),expiring:s("در حال انقضا","Expiring"),suspended:s("تعلیق‌شده","Suspended")})[v.status]}
                </span>
              </div>
              <p className="text-xs text-muted-foreground">
                {v.productName}
              </p>
              <div className="rounded-xl bg-muted/40 p-3"><ServiceSite service={v}/></div>
              <p className="text-sm font-bold">
                <ServiceCost service={v}/>
              </p>
              <div className="mt-auto flex flex-wrap gap-2" data-service-footer>
                <Button
                  size="sm"
                  className="flex-1 rounded-lg"
                  onClick={() =>
                    onNavigate("/" + v.kind + "-management/" + v.id)
                  }
                >
                  <Settings size={14} />
                  {s("مدیریت", "Manage")}
                </Button>
                <ServiceOperationsMenu service={v} inline/>
                <Button
                  size="sm"
                  variant="outline"
                  className="rounded-lg"
                  onClick={() => onNavigate("/renew/" + v.kind + "/" + v.id)}
                >
                  <RefreshCw size={14} />
                  {s("تمدید", "Renew")}
                </Button>
              </div>
            </article>
          ))}
        </CardContent>
      </Card>
      <MarketRates />
      <DashboardOrder>
        <RecentFinance limit={5}/>
        <RecentFinance limit={3} openInvoice={id=>onNavigate("/invoices/"+encodeURIComponent(id))}/>
        <Card className="rounded-2xl">
          <CardHeader>
            <CardTitle className="text-base">
              {s("آخرین درخواست‌های پشتیبانی", "Recent support tickets")} <button type="button" className="ms-2 text-sm text-primary" onClick={()=>onNavigate("/tickets")}>{s("همه تیکت‌ها","All tickets")}</button>
            </CardTitle>
          </CardHeader>
          <CardContent className="px-3 [container-type:inline-size]">
            {!!data.tickets.length && <div className="nv-ticket-summary text-muted-foreground bg-muted/50">{[s("شناسه","ID"),s("موضوع","Subject"),s("تاریخ","Date"),s("ساعت","Time"),s("وضعیت","Status")].map(h=><span key={h}>{h}</span>)}</div>}
            {data.tickets.slice(0, 5).map((t) => {
              const last=t.messages.filter(m=>m.at && Number.isFinite(Date.parse(m.at))).sort((a,b)=>Date.parse(b.at)-Date.parse(a.at))[0];
              return (
              <button
                key={t.id}
                className="nv-ticket-summary w-full border-b hover:bg-muted/40"
                onClick={() => onNavigate("/tickets/" + t.id)}
              >
                <bdi dir="ltr" title={t.id} className="font-semibold break-all">{n(t.number)}</bdi><span className="text-start min-w-0 [overflow-wrap:anywhere]">{t.subject}</span>
                    <bdi dir="ltr">{last?panelDate(last.at,fa):"—"}</bdi>
                    <bdi dir="ltr">{last && /[T ]\d{2}:\d{2}/.test(last.at)?new Date(last.at).toLocaleTimeString(fa?"fa-IR":"en-GB",{timeZone:"Asia/Tehran",hour:"2-digit",minute:"2-digit"}):"—"}</bdi>
                    <span className={"rounded-full px-2 py-1 "+(t.status==="closed"?"bg-muted":t.status==="answered"?"bg-emerald-500/15":"bg-amber-500/15")}>{t.status==="closed"?s("بسته","Closed"):t.status==="answered"?s("پاسخ داده شده","Answered"):s("باز","Open")}</span>
                <ChevronLeft className={fa?"":"rotate-180"} size={20} />
              </button>
            )})}
            {!data.tickets.length && (
              <p className="text-sm text-muted-foreground">
                {s(
                  "با ثبت تیکت، گفتگو را شروع کنید.",
                  "Start a conversation by opening a ticket.",
                )}
              </p>
            )}
          </CardContent>
        </Card>
        <Card className="rounded-2xl p-4">
          <h2 className="font-bold mb-3">{s("سررسیدهای پیش‌رو","Upcoming renewals")}</h2>
          {!!upcoming.length&&<table className="w-full table-fixed text-center text-xs sm:text-sm">
            <thead className="bg-muted/50 text-muted-foreground"><tr>
              <th className="py-2 w-[22%]">{s("نوع سرویس","Type")}</th>
              <th className="w-[30%]">{s("نام یا شناسه","Name or ID")}</th>
              <th className="w-[28%]">{s("تاریخ سررسید","Due date")}</th>
              <th>{s("روز باقی‌مانده","Days left")}</th>
            </tr></thead>
            <tbody>{upcoming.map(item=><tr key={item.id} className="border-t hover:bg-muted/40">
              <td className="py-2">{item.type==="domain"?s("دامنه","Domain"):item.hosting?s("میزبانی وب","Web hosting"):s("سرویس","Service")}</td>
              <td><button type="button" className="text-primary underline-offset-2 hover:underline [overflow-wrap:anywhere]" onClick={()=>onNavigate(item.path)}><bdi>{item.title||item.id.split(":").slice(1).join(":")}</bdi></button></td>
              <td><bdi dir="ltr" className="whitespace-nowrap tabular-nums">{panelDate(item.day,fa)}</bdi></td>
              <td className="tabular-nums">{item.left===0?s("امروز","Today"):n(item.left)}</td>
            </tr>)}</tbody>
          </table>}
          {!upcoming.length&&<p className="text-sm text-muted-foreground">{s("سررسید پیش‌رویی ثبت نشده است.","No upcoming due dates.")}</p>}
        </Card>
      </DashboardOrder>
    </div>
  );
}
