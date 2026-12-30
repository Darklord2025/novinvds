import {displayText,textEdit} from "@/lib/panel-display-text";
import {exportWorkbook,reportDay} from "@/lib/panel-workbook";
import {copyReferral} from "./copyReferral";
import CommissionWallet from "./CommissionWallet";
import AffiliateTerms from "./AffiliateTerms";
import AffiliateCampaigns from "./AffiliateCampaigns";
import MarketingBanners from "./MarketingBanners";
import ReferralReward from "./ReferralReward";
import { useState } from "react";
import {
  Users,
  Coins,
  TrendingUp,
  MousePointerClick,
  Copy,
  Download,
  Link as LinkIcon,
  Megaphone,
  FileText,
} from "lucide-react";
import { usePanelData } from "@/contexts/PanelDataContext";
import { PanelHeading, ColorStat, usePanelCopy } from "./PanelPrimitives";
import { downloadCsv } from "@/lib/report-export";
import { referralUrl, escapeMarkup } from "@/lib/affiliate";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
export default function AffiliateCenter({
  onWallet,
  onNavigate,
}: {
  onWallet?: () => void;
  onNavigate: (path: string) => void;
}) {
  const { fa, s, n, money } = usePanelCopy();
  const { data, preview, createTicket } = usePanelData();
  const program = data.affiliate;
  const [tab, setTab] = useState("overview"),
    [campaign, setCampaign] = useState(""),
    [path, setPath] = useState("/vps"),
    [message, setMessage] = useState("");
  const code = program?.code || "",
    url = code ? referralUrl(location.origin, code, path, campaign) : "",
    rows = program?.commissions || [];
  const paid = rows
      .filter((r) => r.status === "paid")
      .reduce((sum, r) => sum + r.amountToman, 0),
    pending = rows
      .filter((r) => r.status !== "paid")
      .reduce((sum, r) => sum + r.amountToman, 0);
  const copy=(value:string,message=s("کد لینک سایت کپی شد","Website code copied"))=>copyReferral(value,message,fa);
  const text = ({
    "/vps":s("سرور مجازی خود را با منابع دلخواه در نوین انتخاب کنید.","Choose a virtual server with the resources you need at NovinVDS."),
    "/dedicated":s("گزینه‌های سرور اختصاصی نوین را مقایسه کنید.","Compare dedicated server options at NovinVDS."),
    "/domain":s("نام دامنهٔ خود را در نوین جست‌وجو کنید.","Find your domain at NovinVDS."),
    "/hosting":s("هاست مناسب وب‌سایت خود را در نوین پیدا کنید.","Explore web hosting for your site at NovinVDS."),
  }[path] ?? s(
      "با نوین وی‌دی‌اس، سرویس میزبانی مناسب کسب‌وکارتان را انتخاب کنید.",
      "Find hosting for your business with NovinVDS.",
    )) +
    "\n" +
    url;
  return (
    <div className="space-y-6" dir={fa ? "rtl" : "ltr"}>
      <ReferralReward />
      <CommissionWallet walletView onNavigate={onNavigate} onCreditWallet={onWallet} />
      <PanelHeading
        title={s("مرکز همکاری در فروش", "Affiliate center")}
        subtitle={s(
          "معرفی سرویس‌ها، ابزار بازاریابی و پیگیری پورسانت",
          "Referrals, marketing tools and commission tracking",
        )}
        action={
          <div className="flex flex-wrap gap-2 items-center"><Button type="button" variant="outline" disabled={false} onClick={()=>exportWorkbook({fa,title:s("پورسانت‌ها","Commissions"),headers:fa?["شناسه","تاریخ","وضعیت","تومان"]:["ID","Date","Status","Toman"],filters:[],amount:3,status:2,rows:rows.map(r=>[r.id,reportDay(r.at),r.status,r.amountToman])})}>XLSX</Button><Button
            variant="outline"
            onClick={() => {
              try {
                downloadCsv(
                  "novinvds-commissions.csv",
                  fa
                    ? ["شناسه", "تاریخ", "وضعیت", "تومان"]
                    : ["ID", "Date", "Status", "Toman"],
                  rows.map((r) => [
                    r.id,
                    r.at,
                    r.status,
                    r.amountToman,
                  ]),
                );
                setMessage(s("فایل گزارش ساخته شد.", "Report file generated."));
              } catch {
                setMessage(
                  s("ساخت گزارش ممکن نشد.", "Unable to generate report."),
                );
              }
            }}
          >
            <Download size={16} />
            {s("دانلود گزارش پورسانت", "Download commission report")}
           CSV</Button></div>
        }
      />
      <div className="grid sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <ColorStat
          title={s("واریز شده به کیف پول", "Credited to wallet")}
          value={money(paid)}
          icon={Coins}
          color="green"
        />
        <ColorStat
          title={s("در انتظار تایید", "Pending commission")}
          value={money(pending)}
          icon={TrendingUp}
          color="purple"
        />
        <ColorStat
          title={s("معرفی‌های ثبت‌شده", "Recorded referrals")}
          value={n(program?.referrals || 0)}
          icon={Users}
          color="blue"
        />
        <ColorStat
          title={s("کلیک‌های معتبر", "Valid clicks")}
          value={n(program?.clicks || 0)}
          icon={MousePointerClick}
          color="amber"
        />
      </div>
      {!code ? (
        <section className="rounded-2xl border bg-card p-7 space-y-4">
          <Megaphone className="text-blue-500" />
          <h2 className="font-bold">{s("شروع همکاری", "Join the program")}</h2>
          <p className="text-sm text-muted-foreground">
            {s(
              "کد معرفی و نرخ پورسانت پس از تایید شرایط همکاری از سرور دریافت می‌شود.",
              "Your referral code and commission rate appear after program approval.",
            )}
          </p>
          <Button
            onClick={async () => {
              try {
                const t = await createTicket(
                  s(
                    "درخواست عضویت همکاری در فروش",
                    "Affiliate enrollment request",
                  ),
                  "sales",
                  s(
                    "لطفاً شرایط و نرخ پورسانت همکاری را برای حساب من بررسی کنید.",
                    "Please review my account for affiliate enrollment and commission terms.",
                  ),
                );
                setMessage(
                  s("درخواست ثبت شد: ", "Request created: ") + t.number,
                );
              } catch (e) {
                setMessage((e as Error).message);
              }
            }}
          >
            {s("درخواست عضویت", "Request enrollment")}
          </Button>
        </section>
      ) : (
        <>
          <div className="flex gap-2 flex-wrap">
            {[
              ["overview", "نمای کلی", "Overview"],
              ["tools", "ابزار بازاریابی", "Marketing toolkit"],
              ["commissions", "پورسانت‌ها", "Commissions"],
              ["terms", "شرایط همکاری", "Program terms"],
            ].map(([id, f, en]) => (
              <Button
                key={id}
                variant={tab === id ? "default" : "outline"}
                onClick={() => setTab(id)}
              >
                {s(f, en)}
              </Button>
            ))}
          </div>
          {tab === "overview" && (
            <section className="rounded-2xl border bg-card p-4 space-y-2">
              <h2 className="flex items-center gap-2 font-bold"><Users className="text-primary" size={20}/>
                {s("لینک اختصاصی معرفی شما", "Your personal referral link")}
              </h2>
              <p className="text-sm">
                {s("نرخ پورسانت تاییدشده", "Approved commission rate")}:{" "}
                {program?.ratePercent != null
                  ? n(program.ratePercent) + "%"
                  : s("تعیین نشده", "Not assigned")}
              </p>
              <div className="flex flex-wrap gap-2"><Input dir="ltr" className="min-w-0 flex-1 basis-52"
                readOnly
                value={url}
              />
              <Button onClick={() => copy(url,s("لینک معرفی کپی شد","Referral link copied"))}>
                <Copy size={16} />
                {s("کپی لینک", "Copy link")}
              </Button></div>
            </section>
          )}
          {tab === "tools" && (
            <AffiliateCampaigns><section className="rounded-2xl border bg-card p-5 space-y-5">
              <h2 className="font-bold">
                {s("سازنده لینک کمپین", "Campaign link builder")}
              </h2>
              <div className="grid md:grid-cols-2 gap-3">
                <label className="text-sm">
                  {s("صفحه مقصد", "Landing page")}
                  <select
                    value={path}
                    onChange={(e) => setPath(e.target.value)}
                    className="block w-full border p-3 rounded-xl bg-card mt-2"
                  >
                    {["/", "/vps", "/dedicated", "/hosting", "/domain"].map(
                      (p) => (
                        <option key={p} value={p}>
                          {{"/":s("صفحه اصلی","Home"),"/hosting":s("هاست","Hosting"),"/domain":s("دامنه","Domain"),"/dedicated":s("سرور اختصاصی","Dedicated server"),"/vps":s("سرور مجازی","Virtual server")}[p]}
                        </option>
                      ),
                    )}
                  </select>
                </label>
                <label className="text-sm">
                  {s("نام کمپین", "Campaign name")}
                  <Input
                    className="mt-2"
                    dir="ltr"
                    value={displayText(campaign,fa)}
                    maxLength={80}
                    onChange={(e) => setCampaign(textEdit(campaign,fa,e.currentTarget))}
                  />
                </label>
              </div>
              <Input className="text-left" dir="ltr" readOnly value={url} />
              <div className="flex gap-2 flex-wrap">
                <Button variant="outline" onClick={() => copy(referralUrl(location.origin,code,"/",""),s("لینک سایت کپی شد","Site link copied"))}>{s("کپی کل لینک سایت","Copy full site link")}</Button>
                <Button variant="outline" onClick={() => copy(url,s("لینک کمپین کپی شد","Campaign link copied"))}>
                  <LinkIcon size={16} />
                  {s("کپی لینک کمپین", "Copy campaign link")}
                </Button>
                <Button
                  variant="outline"
                  onClick={() => copy(text,s("متن کپی شد","Social text copied"))}
                >
                  <Copy size={16} />
                  {s("متن شبکه اجتماعی / ایمیل", "Social / email copy")}
                </Button>
                <Button
                  variant="outline"
                  onClick={() =>
                    copy(
                      '<a href="' +
                        escapeMarkup(url) +
                        '" rel="sponsored noopener">NovinVDS</a>',
                    )
                  }
                >
                  {s("کپی کد لینک سایت", "Copy website link code")}
                </Button>
              </div>

              <hr />
              <MarketingBanners url={url} path={path} onPath={setPath} />
            </section></AffiliateCampaigns>
          )}
          {tab === "commissions" && (
            <section className="rounded-2xl border bg-card p-5 space-y-4">
              <div className="flex flex-wrap gap-2 items-center"><Button type="button" variant="outline" disabled={false} onClick={()=>exportWorkbook({fa,title:s("پورسانت‌ها","Commissions"),headers:fa?["شناسه","تاریخ","وضعیت","تومان"]:["ID","Date","Status","Toman"],filters:[],amount:3,status:2,rows:rows.map(r=>[r.id,reportDay(r.at),r.status,r.amountToman])})}>XLSX</Button><Button
                variant="outline"
                onClick={() =>
                  downloadCsv(
                    "commissions.csv",
                    fa?["شناسه","تاریخ","وضعیت","تومان"]:["ID", "Date", "Status", "Toman"],
                    rows.map((r) => [r.id, r.at, r.status, r.amountToman]),
                  )
                }
              >
                {s("دانلود گزارش", "Download report")}
               CSV</Button></div>
              {rows.length ? (
                rows.map((r) => (
                  <div
                    key={r.id}
                    className="border-b py-3 flex flex-wrap justify-between gap-2 text-sm"
                  >
                    <span>
                      {r.id} · {r.at.slice(0, 10)}
                    </span>
                    <span>{money(r.amountToman)}</span>
                    <span>
                      {r.status === "paid"
                        ? s("واریز به کیف پول", "Wallet credit")
                        : s("در انتظار", "Pending")}
                    </span>
                  </div>
                ))
              ) : (
                <p className="text-sm text-muted-foreground">
                  {s("پورسانتی ثبت نشده است.", "No commissions recorded.")}
                </p>
              )}
            </section>
          )}
          {tab === "terms" && (
            <AffiliateTerms
              rate={program?.ratePercent}
              contract={preview?undefined:program?.terms}
            />
          )}
        </>
      )}
      {!code && (
        <>
          <Button
            variant="outline"
            onClick={() => setTab(tab === "terms" ? "overview" : "terms")}
          >
            {s("شرایط همکاری", "Program terms")}
          </Button>
          {tab === "terms" && (
            <AffiliateTerms
              rate={program?.ratePercent}
              contract={preview?undefined:program?.terms}
            />
          )}
          <MarketingBanners url="" />
        </>
      )}
      <p role="status" className="text-sm">
        {message}
      </p>
    </div>
  );
}
