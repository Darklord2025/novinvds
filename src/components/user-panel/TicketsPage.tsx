import TicketDecision from "./TicketDecision";
import {exportWorkbook,reportDay} from "@/lib/panel-workbook";
import { panelStamp } from "@/lib/panel-date";
import {SectionSearch,searchTerm} from "./SectionSearch";
import { ticketReport } from "@/lib/ticket-report";
import { downloadText } from "@/lib/report-export";
import React, { useState } from "react";
import {
  Ticket,
  Plus,
  MessageSquare,
  CheckCircle,
  Clock,
  Download,
  Search,
  Lock,
} from "lucide-react";
import { usePanelData } from "@/contexts/PanelDataContext";
import { Button } from "@/components/ui/button";

import { ColorStat, PanelHeading, usePanelCopy } from "./PanelPrimitives";
import { searchText } from "@/lib/localized-number";
export default function TicketsPage({
  onViewTicket,
  onCreateNewTicket,
}: {
  onViewTicket: (id: string) => void;
  onCreateNewTicket: () => void;
}) {
  const { data, closeTicket } = usePanelData();
  const { fa, s, n } = usePanelCopy();
  const [closing,setClosing]=useState<string|null>(null);
  const columns=[s("شناسه تیکت","Ticket ID"),s("موضوع","Subject"),s("دپارتمان","Department"),s("تاریخ ایجاد","Created"),
    s("تاریخ اولین پاسخ","First support reply"),s("ساعت کاربر","Customer time"),
    s("ساعت پشتیبان","Support time"),s("وضعیت","Status"),s("عملیات","Actions")];
  const [filter, setFilter] = useState("all"),
    [query, setQuery] = useState(""),
    [error, setError] = useState("");
  const labels = {
    open: s("باز / در انتظار پاسخ", "Open / awaiting response"),
    answered: s("پاسخ داده شده", "Answered"),
    closed: s("بسته شده", "Closed"),
  };
  const [department,setDepartment]=useState("");
  const names:Record<string,string>={technical:s("فنی","Technical"),billing:s("مالی","Billing"),sales:s("فروش","Sales"),security:s("امنیت حساب","Account security"),feedback:s("پیشنهاد و انتقاد","Feedback")};
  const rows = data.tickets.filter(
    (t) =>
      (!department || department===t.department || (department==="technical"&&t.department.startsWith("technical-"))) && (filter === "all" || t.status === filter) &&
      searchText(t.number + " " + t.subject).includes(searchTerm(query)),
  );
  return (
    <div className="space-y-6">
      <PanelHeading
        title={s("پشتیبانی و تیکت‌ها", "Support tickets")}
        subtitle={s(
          "گفتگوهای شما، مرتب و همیشه در دسترس",
          "All your support conversations in one place",
        )}
        action={
          <Button onClick={onCreateNewTicket} className="rounded-xl">
            <Plus size={17} />
            {s("تیکت جدید", "New ticket")}
          </Button>
        }
      />
      <div className="grid grid-cols-2 xl:grid-cols-4 gap-4">
        <ColorStat
          title={s("همه تیکت‌ها", "All tickets")}
          value={n(data.tickets.length)}
          icon={Ticket}
        />
        <ColorStat
          title={s("در انتظار پاسخ", "Awaiting response")}
          value={n(data.tickets.filter((t) => t.status === "open").length)}
          icon={Clock}
          color="amber"
        />
        <ColorStat
          title={s("پاسخ داده شده", "Answered")}
          value={n(data.tickets.filter((t) => t.status === "answered").length)}
          icon={MessageSquare}
          color="green"
        />
        <ColorStat
          title={s("بسته شده", "Closed")}
          value={n(data.tickets.filter((t) => t.status === "closed").length)}
          icon={CheckCircle}
          color="purple"
        />
      </div>
      <div className="rounded-2xl border bg-card overflow-hidden">
        <div className="flex flex-wrap gap-2 p-4 border-b">
          <select data-ticket-dept className="bg-card rounded-lg border px-2 text-sm max-w-full" value={department} onChange={e=>setDepartment(e.target.value)} aria-label={s("دپارتمان","Department")}>
            <option value="">{s("همه دپارتمان‌ها","All departments")}</option>
            {Array.from(new Set([...Object.keys(names),...data.tickets.map(t=>t.department).filter(d=>d&&!d.startsWith("technical-"))])).filter(Boolean).map(key=><option key={key} value={key}>{names[key]||key}</option>)}
          </select>
          {["all", "open", "answered", "closed"].map((v) => (
            <Button
              size="sm"
              key={v}
              variant={filter === v ? "default" : "outline"}
              className="rounded-full"
              onClick={() => setFilter(v)}
            >
              {v === "all" ? s("همه", "All") : labels[v]}
            </Button>
          ))}
          <div className="flex flex-wrap gap-2 items-center"><Button type="button" variant="outline" disabled={false} onClick={()=>exportWorkbook({fa,kind:"tickets",title:s("تیکت‌ها","Tickets"),headers:fa?["شماره","موضوع","بخش","وضعیت","تاریخ","امتیاز"]:["Number","Subject","Department","Status","Date","Rating"],filters:[filter,department,query],status:3,rows:rows.map(t=>[String(t.number),t.subject,names[t.department]||t.department,labels[t.status],reportDay(t.createdAt),t.survey?.rating??""])})}>XLSX</Button><Button
            size="sm"
            variant="outline"
            className="ms-auto"
            onClick={() => {
              try {
                downloadText(
                  "novinvds-support-report.csv",
                  ticketReport(rows, fa),
                  "text/csv;charset=utf-8",
                );
                setError(s("فایل گزارش ساخته شد.", "Report file generated."));
              } catch {
                setError(
                  s("ساخت گزارش ممکن نشد.", "Unable to generate the report."),
                );
              }
            }}
          >
            <Download size={15} />
            {s("گزارش", "Report")}
           CSV</Button></div>
        </div>
        <div className="p-4 border-b">
          <SectionSearch choices={rows.slice(0,5).map(t=>({value:String(t.number),label:n(t.number)+" · "+t.subject}))}
            placeholder={s(
              "جستجوی شماره یا عنوان تیکت…",
              "Search ticket number or subject…",
            )}
            value={query}
            change={setQuery}
          />
        </div>
        <div className="ticket-grid-wrap">
          <table className="ticket-grid w-full text-sm md:text-center">
            <thead><tr>{columns.map(label=><th key={label} className="text-center p-2">{label}</th>)}</tr></thead>
            <tbody>{rows.map(t=>{
              const messages=t.messages.filter(m=>m.at && Number.isFinite(Date.parse(m.at)))
                .sort((a,b)=>Date.parse(a.at)-Date.parse(b.at));
              const first=messages.find(m=>m.sender==="support");
              const latest=(sender:"customer"|"support")=>{
                const m=messages.filter(v=>v.sender===sender).pop();
                return m ? new Date(m.at).toLocaleTimeString(fa?"fa-IR":"en-GB",{hour:"2-digit",minute:"2-digit",hour12:false}) : "—";
              };
              const day=(at?:string)=>at ? panelStamp(new Date(at),fa?"fa-IR":"en-US","date") : "—";
              return <tr className="border-t" key={t.id}>
                <td data-title={columns[0]}><bdi>{n(t.number)}</bdi></td>
                <td data-title={columns[1]}><button className="text-center font-semibold [overflow-wrap:anywhere]" onClick={()=>onViewTicket(t.id)}>
                  {t.subject}{t.context?.resourceName && <small className="block text-muted-foreground">{t.context.resourceName}</small>}
                </button></td>
                <td data-title={columns[2]}>{names[t.department]||(t.department.startsWith("technical-")?names.technical:t.department)||"—"}</td>
                <td data-title={columns[3]}><bdi dir="ltr">{day(t.createdAt)}</bdi></td>
                <td data-title={columns[4]}><bdi dir="ltr">{day(first?.at)}</bdi></td>
                <td data-title={columns[5]}><bdi dir="ltr">{latest("customer")}</bdi></td>
                <td data-title={columns[6]}><bdi dir="ltr">{latest("support")}</bdi></td>
                <td data-title={columns[7]}><span
                  className={
                    "text-xs px-3 py-1 rounded-full " +
                    (t.status === "closed"
                      ? "bg-muted"
                      : t.status === "answered"
                        ? "bg-emerald-500/10 text-emerald-800 dark:text-emerald-300"
                        : "bg-amber-500/10 text-amber-800 dark:text-amber-300")
                  }
                >
                  {labels[t.status]}
                </span>
                </td>
                <td><div className="flex flex-wrap justify-center gap-1"><Button
                  size="sm"
                  variant="outline"
                  onClick={() => onViewTicket(t.id)}
                >
                  {s("مشاهده", "View")}
                </Button>
                {t.status !== "closed" && (
                  <> <TicketDecision open={closing===t.id} onOpenChange={()=>setClosing(null)} onConfirm={async () => {
                      try {

                await closeTicket(t.id);
                      } catch (e) {
                        setError((e as Error).message);
                      }
                    }} /><Button
                    size="sm"
                    variant="ghost"
                    aria-label={s("بستن تیکت ", "Close ticket ") + n(t.number)}
                    onClick={()=>setClosing(t.id)}
                  >
                    <Lock size={14} />
                    {s("بستن", "Close")}
                  </Button></>
                )}
              </div></td>
              </tr>
            })}</tbody>
          </table>
        </div>
        {!rows.length && (
          <p className="p-12 text-center text-muted-foreground">
            {s("تیکتی یافت نشد.", "No tickets found.")}
          </p>
        )}
      </div>
      <p role="alert">{error}</p>
    </div>
  );
}
