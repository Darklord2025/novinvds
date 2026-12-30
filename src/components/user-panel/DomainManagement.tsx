import BackButton from "./BackButton";
import { useState } from "react";
import { useServiceCatalog, usePanelData } from "@/contexts/PanelDataContext";
import {
  Lock, KeyRound, UserRound, Globe,
  Calendar,
  Shield,
  RefreshCw,
  Copy,
  ArrowRight,
} from "lucide-react";
import { PanelHeading, ColorStat, usePanelCopy } from "./PanelPrimitives";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { panelDate } from "@/lib/panel-date";
export interface DomainManagementProps {
  domainId: string;
  onBack: () => void;
  onRenew?: () => void;
}
export default function DomainManagement({
  domainId,
  onBack,
  onRenew,
}: DomainManagementProps) {
  const { getDomainById, preview } = useServiceCatalog(),
    { action } = usePanelData();
  const { fa, s, n } = usePanelCopy();
  const domain = getDomainById(domainId);
  const [nameservers, setNameservers] = useState(
      domain?.nameservers.length ? [...domain.nameservers] : ["",""],
    ),
    [message, setMessage] = useState(""),
    [autoMessage, setAutoMessage] = useState(""),
    [autoBusy, setAutoBusy] = useState(false),
    [busy, setBusy] = useState(false);
  if (!domain)
    return (
      <div>
        <BackButton onClick={onBack}>{s("بازگشت", "Back")}</BackButton>
        <p>{s("دامنه در دسترس نیست.", "Domain unavailable.")}</p>
      </div>
    );
  const status = {
    active: s("فعال", "Active"),
    expiring: s("در حال انقضا", "Expiring"),
    expired: s("منقضی‌شده", "Expired"),
    pending: s("در انتظار", "Pending"),
  }[domain.status];
  return (
    <div className="space-y-6" dir={fa ? "rtl" : "ltr"}>
      <PanelHeading
        title={domain.domain}
        subtitle={s("مدیریت دامنه انتخاب‌شده", "Selected domain management")}
        action={
          <div className="flex gap-2">
            <BackButton variant="outline" onClick={onBack}>

              {s("بازگشت", "Back")}
            </BackButton>
            <Button className="border border-primary/40 shadow-sm" onClick={onRenew}>
              <RefreshCw size={16} />
              {s("تمدید دامنه", "Renew domain")}
            </Button>
          </div>
        }
      />

      {preview && (
        <p className="text-sm text-muted-foreground">
          {s(
            "کاتالوگ نمونه؛ ثبت‌کننده متصل نیست و تغییری واقعی اعمال نمی‌شود.",
            "Sample catalog; the registrar is disconnected and no real changes execute.",
          )}
        </p>
      )}
      <div className="grid lg:grid-cols-2 gap-5 items-start">
        <section className="rounded-2xl border bg-card p-4 space-y-5">
          <h2 className="font-bold">
            {s("اطلاعات دامنه", "Domain information")}
          </h2>
          <dl className="space-y-4 text-sm">
            {[
              [s("وضعیت","Status"),status],
              [s("تاریخ انقضا","Expiry date"), n(domain.expiry)],
              [s("ثبت‌کننده","Registrar"),domain.registrar || "—"],
              [s("تاریخ ثبت", "Registered"), n(domain.registrationDate)],
              [
                s("حریم خصوصی", "Privacy"),
                domain.privacyProtection
                  ? s("فعال", "Enabled")
                  : s("غیرفعال", "Disabled"),
              ],
            ].map(([label, value]) => (
              <div
                key={label}
                className="grid grid-cols-2 border-b pb-3 gap-2 [&>dd]:font-semibold"
              >
                <dt className="text-muted-foreground">{label}</dt>
                <dd className="text-end">{value}</dd>
              </div>
            ))}
            <div className="border-b pb-3 space-y-2">
              <div className="flex justify-between gap-3 items-center">
                <dt><label htmlFor="domain-auto-renew">{s("تمدید خودکار","Auto-renewal")}</label></dt>
                <dd className="text-end"><Switch id="domain-auto-renew" checked={domain.autoRenew} disabled={autoBusy}
                  onCheckedChange={async (enabled) => {
                    setAutoBusy(true); setAutoMessage("");
                    try {
                      const result=await action("domain-auto-renew",{domainId,enabled});
                      setAutoMessage(result.preview ? s("تنظیم فقط در پیش‌نمایش تغییر کرد.","Preview setting updated.")
                        : s("تنظیم تمدید خودکار ذخیره شد.","Auto-renewal preference saved."));
                    } catch { setAutoMessage(s("ذخیره انجام نشد. دوباره تلاش کنید.","Could not save. Please retry.")); }
                    finally {setAutoBusy(false);}
                  }} /></dd>
              </div>
              <p className="text-xs text-muted-foreground">{s("در زمان مقرر پیش‌فاکتور ساخته می‌شود؛ تمدید فقط پس از پرداخت معتبر و تأیید رجیسترار انجام می‌شود.",
                "A proforma is prepared when due. Renewal requires verified payment and registrar confirmation.")}</p>
              {domain.autoRenewAt && <p className="text-xs text-muted-foreground">
                {s("آخرین تغییر: ","Last change: ")}{panelDate(domain.autoRenewAt,fa)}</p>}
              {autoMessage&&<p role="status">{autoMessage}</p>}
            </div>
          </dl>
        </section>
        <form
          className="rounded-2xl border bg-card p-4 space-y-4"
          onSubmit={async (e) => {
            e.preventDefault();
            setBusy(true);
            try {
              const ns = nameservers.map(v=>v.trim());
              if (
                ns.length < 2 ||
                ns.length > 6 || new Set(ns.map(v=>v.toLowerCase())).size!==ns.length ||
                ns.some((v) => v.length>253 || !/^([a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,}$/i.test(v))
              )
                throw Error(
                  s(
                    "۲ تا ۶ نیم‌سرور معتبر وارد کنید.",
                    "Enter 2–6 valid nameservers.",
                  ),
                );
              if(preview){
                setMessage(s("ساختار نیم‌سرورها معتبر است. در پیش‌نمایش چیزی ذخیره نشد.","Valid nameservers. Preview only, nothing saved."));
                return;
              }
              const result = await action("domain-request", {
                domainId,
                operation: "nameservers",
                nameservers: ns,
              });
              setMessage(
                result.preview
                  ? s(
                      "درخواست نمونه بررسی شد؛ تغییری ذخیره نشده است.",
                      "Preview reviewed; no registrar changes were saved.",
                    )
                  : s(
                      "درخواست برای ثبت‌کننده ارسال شد.",
                      "Request submitted to the registrar.",
                    ),
              );
            } catch (e) {
              setMessage((e as Error).message);
            } finally {
              setBusy(false);
            }
          }}
        >
          <h2 className="font-bold">{s("نیم‌سرورها", "Nameservers")}</h2>
          <p className="text-xs text-muted-foreground">
            {s(
              "۲ تا ۶ نام متمایز وارد کنید.",
              "Enter 2–6 distinct hostnames.",
            )}
          </p>
          {nameservers.map((value,i)=><div className="flex items-center gap-2" key={i}>
            <Input required dir="ltr" spellCheck={false} aria-label={s("نیم‌سرور","Nameserver")+" "+n(i+1)} value={value}
              onChange={e=>{setMessage("");setNameservers(nameservers.map((v,j)=>i===j?e.target.value:v))}}/>
            <Button type="button" variant="outline" disabled={busy||nameservers.length<=2} onClick={()=>setNameservers(nameservers.filter((_,j)=>i!==j))}>{s("حذف","Remove")}</Button>
          </div>)}
          <Button type="button" variant="outline" disabled={busy||nameservers.length>=6} onClick={()=>setNameservers([...nameservers,""])}>{s("افزودن نیم‌سرور","Add nameserver")}</Button>
          <Button disabled={busy}>
            {s("ثبت درخواست تغییر نیم‌سرور", "Request nameserver change")}
          </Button>
          <p role="status" className="text-sm">
            {message}
          </p>
        </form>
      </div>
      {preview && <section data-domain-preview className="rounded-xl border bg-card p-4 space-y-3">
        <h2 className="font-semibold flex items-center gap-2">{s("امکانات رجیسترار","Registrar features")}
          <span className="rounded-full bg-primary/10 px-2 py-1 text-xs text-primary">{s("محیط آزمایشی","Preview")}</span>
        </h2>
        <p className="text-sm rounded-lg bg-primary/5 p-3">{s("رجیسترار هنوز متصل نیست. دسترسی به پسوند، وضعیت دامنه و مجوز حساب بستگی دارد.","Registrar not connected. Access depends on the extension, domain status and account permissions.")}</p>
        <div className="grid md:grid-cols-2 gap-3">
          {[
            {Icon:Globe,title:s("مدیریت رکوردهای DNS","DNS records"),info:s("تعیین مقصد وب و ایمیل","Configure web and email destinations")},
            {Icon:Lock,title:s("قفل انتقال","Transfer lock"),info:s("جلوگیری از انتقال غیرمجاز","Prevent unauthorized transfers")},
            {Icon:KeyRound,title:s("کد انتقال","Authorization code"),info:s("دریافت کد انتقال به ثبت‌کننده دیگر","Request a transfer code")},
            {Icon:UserRound,title:s("اطلاعات مالک","Registrant details"),info:s("مرور اطلاعات تماس مالک","Review owner contact information")},
            {Icon:Shield,title:s("حفاظت از حریم خصوصی","Privacy protection"),info:s("محافظت از اطلاعات عمومی مالک","Protect public registration details")},
          ].map(({Icon,title,info})=><article key={title} className="last:md:col-span-2 rounded-xl border border-primary/25 p-4 bg-card">
            <h3 className="flex items-center gap-2 font-semibold"><Icon size={18} className="text-primary"/>{title}</h3>
            <p className="text-sm my-2 text-muted-foreground">{info}</p>
            <Button type="button" variant="outline" disabled className="h-auto whitespace-normal">{s("غیرفعال تا اتصال رجیسترار","Unavailable until registrar connection")}</Button>
          </article>)}
        </div>
      </section>}
    </div>
  );
}
