import {searchEdit} from "@/lib/panel-display-text";
import {calendarDay} from "@/lib/panel-calendar";
import {panelDate} from "@/lib/panel-date";
import BackButton from "./BackButton";
import { useState } from "react";
import { useServiceCatalog } from "@/contexts/PanelDataContext";
import {
  Globe,
  Shield,
  Calendar,
  AlertTriangle,
  Settings,
  RefreshCw,
} from "lucide-react";
import { PanelHeading, ColorStat, usePanelCopy } from "./PanelPrimitives";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
export default function DomainServicesPage({
  onManageDomain,
  onRenewDomain,
  onBack,
}: {
  onManageDomain: (id: string, kind?: string) => void;
  onRenewDomain: (id: string, kind?: string) => void;
  onBack?: () => void;
}) {
  const { userDomains, preview } = useServiceCatalog();
  const { fa, s, n } = usePanelCopy();
  const [query, setQuery] = useState(""),
    [status, setStatus] = useState("all");
  const [table,setTable]=useState(false),[size,setSize]=useState(10),[page,setPage]=useState(0);
  const [suffix,setSuffix]=useState(""),[renew,setRenew]=useState(""),[soon,setSoon]=useState(false),[sort,setSort]=useState(false);
  const today=calendarDay(new Date().toISOString(),"Asia/Tehran");
  const remaining=(expiry:string)=>Number.isFinite(Date.parse(expiry))?
    Math.round((Date.parse(calendarDay(expiry,"Asia/Tehran"))-Date.parse(today))/86400000):null;
  const tld=(domain:string)=>domain.toLowerCase().split(".").pop()||"";
  const matches=userDomains.filter(d=>{
    const days=remaining(d.expiry);
    return (status==="all"||d.status===status)&&(!suffix||tld(d.domain)===suffix)&&
      (!renew||String(d.autoRenew)===renew)&&(!soon||(days!==null&&days>=0&&days<=30))&&
      d.domain.toLowerCase().includes(query.trim().toLowerCase());
  });
  if(sort)matches.sort((a,b)=>(remaining(a.expiry)??Infinity)-(remaining(b.expiry)??Infinity));
  const last=Math.max(0,Math.ceil(matches.length/size)-1), current=Math.min(last,page);
  const visible=matches.slice(current*size,(current+1)*size);
  const auto=(enabled?:boolean)=>enabled===true?s("فعال","On"):enabled===false?s("غیرفعال","Off"):"—";
  const control="h-10 rounded-xl border bg-card px-2 text-sm max-w-full";
  const states: Record<string, string> = {
    active: s("فعال", "Active"),
    expiring: s("در حال انقضا", "Expiring"),
    expired: s("منقضی‌شده", "Expired"),
    pending: s("در انتظار", "Pending"),
  };
  return (
    <div className="space-y-6" dir={fa ? "rtl" : "ltr"}>
      <PanelHeading
        title={s("دامنه‌های من", "My domains")}
        subtitle={s(
          "مدیریت مستقل هر دامنه و پیگیری تمدید",
          "Manage each domain and its renewal independently",
        )}
        action={
          onBack && (
            <BackButton variant="outline" onClick={onBack}>
              {s("بازگشت", "Back")}
            </BackButton>
          )
        }
      />
      <div className="grid grid-cols-2 xl:grid-cols-4 gap-3">
        <ColorStat
          title={s("همه دامنه‌ها", "All domains")}
          value={n(userDomains.length)}
          icon={Globe}
        />
        <ColorStat
          title={states.active}
          value={n(userDomains.filter((d) => d.status === "active").length)}
          icon={Shield}
          color="green"
        />
        <ColorStat
          title={states.expiring}
          value={n(userDomains.filter((d) => d.status === "expiring").length)}
          icon={Calendar}
          color="amber"
        />
        <ColorStat
          title={states.expired}
          value={n(userDomains.filter((d) => d.status === "expired").length)}
          icon={AlertTriangle}
          color="rose"
        />
      </div>
      <div className="flex flex-wrap gap-2" onChange={()=>setPage(0)}>
        <Input
          className="h-10 max-w-64 flex-1 min-w-40"
          placeholder={s("جستجوی دامنه…", "Search domains…")}
          value={n(query)}
          onChange={(e) => setQuery(searchEdit(e.currentTarget,n))}
        />
        <select
          aria-label={s("وضعیت دامنه", "Domain status")}
          value={status}
          onChange={(e) => setStatus(e.target.value)}
          className={control}
        >
          <option value="all">{s("همه وضعیت‌ها", "All statuses")}</option>
          {Object.entries(states).map(([id, label]) => (
            <option key={id} value={id}>
              {label}
            </option>
          ))}
        </select>
        <select aria-label={s("پسوند","TLD")} className={control} value={suffix} onChange={e=>setSuffix(e.target.value)}>
          <option value="">{s("همه پسوندها","All TLDs")}</option>
          {Array.from(new Set(userDomains.map(d=>tld(d.domain)))).map(key=><option dir="ltr" key={key} value={key}>.{key}</option>)}
        </select>
        <select className={control} aria-label={s("تمدید خودکار","Auto-renew")} value={renew} onChange={e=>setRenew(e.target.value)}>
          <option value="">{s("تمدید خودکار","Auto-renew")}</option><option value="true">{auto(true)}</option><option value="false">{auto(false)}</option>
        </select>
        <Button variant={soon?"default":"outline"} aria-pressed={soon} onClick={()=>{setSoon(!soon);setPage(0)}}>{s("انقضا تا ۳۰ روز","Expires within 30 days")}</Button>
        <Button variant={sort?"default":"outline"} aria-pressed={sort} onClick={()=>{setSort(!sort);setPage(0)}}>{s("نزدیک‌ترین انقضا","Soonest expiry")}</Button>
        <Button data-domain-toggle variant="outline" onClick={()=>setTable(!table)}>{table?s("کارت‌ها","Cards"):s("جدول","Table")}</Button>
        <select className={control} aria-label={s("تعداد در صفحه","Page size")} value={size} onChange={e=>setSize(Number(e.target.value))}>{[10,25,50].map(x=><option value={x} key={x}>{n(x)}</option>)}</select>
      </div>
      {table?<div className="overflow-x-auto rounded-xl border bg-card nv-ledger"><table className="w-full text-center text-sm">
        <thead><tr>{[s("دامنه","Domain"),s("انقضا","Expiry"),s("روز باقیمانده","Days left"),s("تمدید خودکار","Auto-renew"),s("وضعیت","Status"),s("عملیات","Actions")].map(label=><th className="p-3" key={label}>{label}</th>)}</tr></thead>
        <tbody>{visible.map(d=><tr key={d.id} className="border-t">
          {[[s("دامنه","Domain"),d.domain],[s("انقضا","Expiry"),panelDate(d.expiry,fa)],[s("روز باقیمانده","Days left"),remaining(d.expiry)==null?"—":n(Math.max(0,remaining(d.expiry)!))],[s("تمدید خودکار","Auto-renew"),auto(d.autoRenew)],[s("وضعیت","Status"),states[d.status]||"—"]].map(([label,value])=><td className="p-2" key={label}><span className="nv-ledger-label">{label}</span><bdi dir={value===d.domain?"ltr":"auto"} className="break-normal [overflow-wrap:anywhere]">{value}</bdi></td>)}
          <td className="p-2"><div className="flex justify-center gap-2"><Button size="sm" onClick={()=>onManageDomain(d.id,"domain")}>{s("مدیریت","Manage")}</Button><Button size="sm" variant="outline" onClick={()=>onRenewDomain(d.id,"domain")}>{s("تمدید","Renew")}</Button></div></td>
        </tr>)}</tbody></table></div>:<div className="grid sm:grid-cols-2 xl:grid-cols-3 gap-4">
        {visible.map((d) => (
            <article
              key={d.id}
              className={
                "rounded-2xl border bg-card p-5 space-y-4 border-t-4 " +
                (d.status === "expired"
                  ? "border-t-rose-500"
                  : d.status === "expiring"
                    ? "border-t-amber-500"
                    : "border-t-emerald-500")
              }
            >
              <div className="flex justify-between gap-3">
                <strong dir="ltr" className="break-all">
                  {d.domain}
                </strong>
                <span
                  className={
                    "text-xs rounded-full px-2 py-1 " +
                    (d.status === "expired"
                      ? "bg-rose-500/10 text-rose-500"
                      : d.status === "expiring"
                        ? "bg-amber-500/10 text-amber-600"
                        : "bg-emerald-500/10 text-emerald-600")
                  }
                >
                  {states[d.status]}
                </span>
              </div>
              <div className="text-xs text-muted-foreground space-y-3">
                <p>
                  {s("ثبت‌کننده", "Registrar")}: {d.registrar}
                </p>
                <p>
                  {s("تاریخ ثبت", "Registered")}: <bdi dir="ltr">{panelDate(d.registrationDate,fa)}</bdi>
                </p>
                <p>
                  {s("تاریخ انقضا", "Expiry")}: <bdi dir="ltr">{panelDate(d.expiry,fa)}</bdi>
                </p>
                {preview && (
                  <p>
                    {s(
                      "نمونه طراحی؛ وضعیت واقعی تایید نشده",
                      "Design sample; live status unverified",
                    )}
                  </p>
                )}
              </div>
              <div className="flex gap-2">
                <Button
                  className="flex-1"
                  onClick={() => onManageDomain(d.id, "domain")}
                >
                  <Settings size={15} />
                  {s("مدیریت", "Manage")}
                </Button>
                <Button
                  variant="outline"
                  onClick={() => onRenewDomain(d.id, "domain")}
                >
                  <RefreshCw size={15} />
                  {s("تمدید", "Renew")}
                </Button>
              </div>
            </article>
          ))}
      </div>}
      {last>0&&<nav className="flex flex-wrap gap-2 justify-center items-center">
        <Button disabled={!current} onClick={()=>setPage(0)}>{s("اول","First")}</Button>
        <Button disabled={!current} onClick={()=>setPage(current-1)}>{s("قبلی","Previous")}</Button>
        <bdi dir="ltr">{n(current+1)} / {n(last+1)}</bdi>
        <Button disabled={current===last} onClick={()=>setPage(current+1)}>{s("بعدی","Next")}</Button>
        <Button disabled={current===last} onClick={()=>setPage(last)}>{s("آخر","Last")}</Button>
      </nav>}
      {!!userDomains.length&&!matches.length&&<p>{s("دامنه‌ای با این فیلترها پیدا نشد.","No domains match these filters.")}</p>}
      {!userDomains.length && (
        <p className="rounded-2xl border p-8 text-muted-foreground text-sm">
          {s(
            "دامنه‌ای از حساب شما دریافت نشده است.",
            "No domains were returned for your account.",
          )}
        </p>
      )}
    </div>
  );
}
