import CountryOptions from "@/components/user-panel/CountryOptions";
import CountryFlag from "@/components/public/CountryFlag";
import DollarEstimate from "./user-panel/DollarEstimate";
import HostingFixedOptions from "./user-panel/HostingFixedOptions";
import HostingFixedSummary from "./user-panel/HostingFixedSummary";
import { hostingAddonEstimate, hostingResources } from "../../supabase/functions/_shared/hosting-order";
import { validDomain } from "@/lib/panel-model";
import HostingCostBreakdown from "./user-panel/HostingCostBreakdown";
import DatacenterPicker from "./user-panel/DatacenterPicker";
import {
  countries,
  countryFromCategory,
  validDatacenter,
} from "@/data/datacenters";
import React from "react";
import { normalizeDigits } from "@/lib/localized-number";
import { useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  Globe,
  Sprout,
  SlidersHorizontal,
  Timer,
  Gauge,
  Check,
  ShoppingCart,
} from "lucide-react";
import {
  hostingPlans,
  hostingTrial,
  hostingRates,
  hostingEstimate,
  validHostingResources,
  type HostingResources,
  type HostingLocation,
  type HostingBilling,
} from "@/data/hostingCatalog";
import { useCart } from "@/contexts/CartContext";
import { usePanelCopy } from "./user-panel/PanelPrimitives";
import { Button } from "./ui/button";
import { Input } from "./ui/input";
const HostingTrialRequest = React.lazy(
  () => import("./user-panel/HostingTrialRequest"),
);
export default function HostingCatalog({
  inPanel = false,
  initialCategory = "",
  onCart,
  configurationOnly = false,
}: {
  inPanel?: boolean;
  initialCategory?: string;
  onCart?: () => void;
  configurationOnly?: boolean;
}) {
  const { s, n, original, money:displayMoney, fa } = usePanelCopy();
  const navigate = useNavigate();
  const { addItem } = useCart();
  const form = useRef<HTMLElement>(null);
  const params = new URLSearchParams(location.search);
  const initial =
    hostingPlans.find((p) => p.id === params.get("plan")) || hostingPlans[0];
  const requestedPlan = params.get("plan");
  const initialMode =
    initialCategory.includes("trial") || requestedPlan === "trial" ? "trial"
      : initialCategory.includes("usage") ? "usage"
        : configurationOnly || initialCategory.includes("custom") || requestedPlan === "custom" ? "custom" : "fixed";
  const [mode, setMode] = useState(initialMode);
  const [selected, setSelected] = useState<string>(initial.id);
  const [domain, setDomain] = useState("");
  const [addons, setAddons] = useState<string[]>([]);
  const [drafts, setDrafts] = useState<Partial<Record<keyof HostingResources, string>>>({});
  const initialCountry = countryFromCategory(
    initialCategory,
    initialCategory.includes("custom")
      ? "de"
      : params.get("location") === "eu"
        ? "de"
        : "ir",
  );
  const locationLocked =
    initialCategory.includes("country-") || initialCategory.endsWith("-ir");
  const configurator =
    configurationOnly || /custom|usage|trial/.test(initialCategory);
  const [country, setCountry] = useState(configurationOnly ? "" :
    locationLocked
      ? initialCountry
      : countries.some((c) => c.id === params.get("country"))
        ? params.get("country")!
        : initialCountry,
  );
  const [datacenter, setDatacenter] = useState(
    params.get("datacenterId") || params.get("datacenter") || "",
  );
  const money = !configurationOnly && country==="ir"?original:displayMoney;
  const region: HostingLocation = country === "ir" ? "ir" : "eu";

  const [period, setPeriod] = useState<"monthly" | "yearly">(params.get("billing") === "yearly" ? "yearly" : "monthly");
  const billing: HostingBilling = mode === "trial" || mode === "usage" ? mode : period;
  const [resources, setResources] = useState<HostingResources>(() => {
    const r = {
      cpu: Number(params.get("cpu") || initial.cpu),
      ramGB: Number(params.get("ram") || initial.ramGB),
      diskGB: Number(params.get("disk") || initial.diskGB),
      trafficGB: Number(params.get("traffic") || initial.trafficGB),
      sites: Number(params.get("sites") || initial.sites),
    };
    return initialMode !== "fixed" && validHostingResources(r) ? r : hostingResources(hostingPlans[0]);
  });
  const [workload, setWorkload] = useState(
    ((params.get("plan") === "trial" || initialCategory.includes("trial")) &&
      params.get("workload") !== "wordpress" ? "linux" : params.get("workload")) ||
      (initialCategory.includes("windows")
        ? "windows"
        : initialCategory.includes("wordpress") ||
            initialCategory.includes("woocommerce")
          ? "wordpress"
          : initialCategory.includes("python")
            ? "python"
            : initialCategory.includes("nodejs")
              ? "nodejs"
              : "linux"),
  );
  const [message, setMessage] = useState("");
  const [hours, setHours] = useState(730);
  const trial = mode === "trial";
  const custom = mode === "custom" || mode === "usage";
  const fixed = mode === "fixed";
  const preset = hostingPlans.find((plan) => plan.id === selected) ?? hostingPlans[0];
  const current = trial ? hostingTrial : fixed ? hostingResources(preset) : resources;
  const months = period === "yearly" && billing !== "usage" ? 12 : 1;
  const valid = validHostingResources(current) &&
    (billing !== "usage" || (Number.isFinite(hours) && hours >= 0 && hours <= 744)) &&
    (!trial || ["linux", "wordpress"].includes(workload)) &&
    (!fixed || !domain.trim() || validDomain(domain));
  const monthly = !valid ? 0 : fixed ? preset[region] :
    hostingEstimate(current, region, billing === "usage" ? hours : 730);
  const amount = trial ? 0 : monthly * months + (fixed ? hostingAddonEstimate(addons, months) : 0);
  function pick(next: typeof mode, planId?: string) {
    setMode(next);
    setPeriod("monthly");
    setMessage("");
    setDomain("");
    setAddons([]);
    setDrafts({});
    setResources(hostingResources(hostingPlans[0]));
    if (planId) setSelected(planId);
    if (next === "trial") setWorkload("linux");
    form.current?.scrollIntoView({ block: "start" });
  }
  function submit() {
    if (!valid || !validDatacenter(country, datacenter)) return;
    if (!inPanel) {
      const q = new URLSearchParams({
        tab: "order-hosting",
        plan: trial ? "trial" : fixed ? selected : "custom",
        location: region,
        country,
        datacenterId: datacenter,
        billing,
        cpu: String(current.cpu),
        ram: String(current.ramGB),
        disk: String(current.diskGB),
        traffic: String(current.trafficGB),
        sites: String(current.sites),
        workload,
      });
      navigate("/user-panel?" + q);
      return;
    }
    addItem({
      id: `hosting-${Date.now()}`,
      type: "hosting",
      name: trial
        ? s("هاست آزمایشی — ۲۴ ساعت", "Trial hosting — 24 hours")
        : fixed
          ? s(preset.fa, preset.en)
          : s("هاست سفارشی", "Custom hosting"),
      price: amount,
      period: trial
        ? s("۲۴ ساعت", "24 hours")
        : billing === "usage"
          ? s("برآورد ماهانه مصرف", "Monthly usage estimate")
          : billing === "yearly"
            ? s("سالانه", "Yearly")
            : s("ماهانه", "Monthly"),
      specs: [
        `${current.cpu} vCPU · ${current.ramGB} GB RAM · ${current.diskGB} GB NVMe`,
        `${current.trafficGB} GB · ${current.sites} ${s("وب‌سایت", "sites")}`,
        s(
          countries.find((c) => c.id === country)!.fa,
          countries.find((c) => c.id === country)!.en,
        ),
        workload,
      ],
      meta: {
        catalogId: fixed ? selected : "custom",
        ...(fixed ? { domain: domain.trim(), addons } : {}),
        location: region,
        country,
        datacenterId: datacenter,
        billing,
        estimatedAllocationHours: billing === "usage" ? hours : undefined,
        resources: current,
        workload,
        trialHours: trial ? 24 : undefined,
        requiresQuote: true,
        pricingStatus: "proposal",
        metered: billing === "usage",
        inventoryVerified: false,
      },
    });
    setMessage(
      s(
        "پیش‌نویس سفارش به سبد اضافه شد. قیمت و ظرفیت پیش از پرداخت از ارائه‌دهنده تایید می‌شود.",
        "Order draft added. Provider pricing and capacity must be confirmed before payment.",
      ),
    );
  }
  const fields = [
    ["cpu", s("سهم پردازنده — vCPU", "CPU allocation — vCPU"), 1, 8, 1],
    ["ramGB", s("حافظه — GB", "Memory — GB"), 0.5, 16, 0.5],
    ["diskGB", s("فضای NVMe — GB", "NVMe storage — GB"), 0.5, 200, 0.5],
    ["trafficGB", s("ترافیک — GB", "Transfer — GB"), 1, 2000, 1],
    ["sites", s("تعداد وب‌سایت", "Website count"), 1, 20, 1],
  ] as const;
  return (
    <div dir={fa ? "rtl" : "ltr"} className="space-y-6 min-w-0">
      <div className="flex flex-wrap gap-3 justify-between items-center">
        <div>
          <h2 className="text-2xl font-extrabold">
            {trial
              ? s("هاست آزمایشی ۲۴ ساعته", "24-hour hosting trial")
              : custom
                ? s("پیکربندی هاست سفارشی", "Custom hosting configurator")
                : s(
                    "میزبانی وب، به اندازه رشد شما",
                    "Hosting that grows with you",
                  )}
          </h2>
          <p className="text-sm text-muted-foreground mt-2">
            {s(
              "پلن آماده یا منابع سفارشی را بررسی کنید و جزئیات هزینه را ببینید.",
              "Review your fixed plan or custom resources and see the estimated cost.",
            )}
          </p>
        </div>
      </div>
      <p className="rounded-xl bg-amber-500/10 border border-amber-500/20 p-4 text-sm">
        {s(
          "تعرفه‌ها پیشنهاد اولیه نوین و بدون مالیات هستند؛ فعال بودن لوکیشن، منابع و قیمت نهایی هنوز به تایید ارائه‌دهنده نیاز دارد.",
          "Tariffs are Novin proposals before tax. Location availability, resources and final pricing require provider confirmation.",
        )}
      </p>
      {!configurator && (
        <div className="grid sm:grid-cols-2 xl:grid-cols-4 gap-4">
          {hostingPlans.map((p, i) => (
            <article
              key={p.id}
              className={
                "rounded-2xl border bg-card p-5 space-y-4 relative overflow-hidden " +
                (fixed && selected === p.id ? "ring-2 ring-blue-500" : "")
              }
            >
              <div
                className={
                  "absolute top-0 inset-x-0 h-1 " +
                  [
                    "bg-blue-500",
                    "bg-emerald-500",
                    "bg-violet-500",
                    "bg-amber-500",
                  ][i]
                }
              />
              <Sprout className="text-emerald-500" />
              <h3 className="font-bold text-lg">{s(p.fa, p.en)}</h3>
              <p className="text-2xl font-extrabold">
                {money(p[region])}
                <small className="text-xs block font-normal text-muted-foreground mt-2">
                  {s("پیشنهادی / ماهانه", "Proposed / month")}
                </small>
              </p>
              <ul className="space-y-2 text-sm">
                {[
                  `${n(p.cpu)} vCPU`,
                  `${n(p.ramGB)} GB RAM`,
                  `${n(p.diskGB)} GB NVMe`,
                  `${n(p.trafficGB)} GB ${s("ترافیک", "transfer")}`,
                  `${n(p.sites)} ${s("وب‌سایت", "websites")}`,
                ].map((t) => (
                  <li key={t} className="flex items-center gap-2">
                    <Check size={14} className="text-emerald-500" />
                    {t}
                  </li>
                ))}
              </ul>
              <Button className="w-full" onClick={() => pick("fixed", p.id)}>
                {s("انتخاب و سفارش", "Select and order")}
              </Button>
            </article>
          ))}
        </div>
      )}
      {!inPanel && !configurator && (
        <div className="grid md:grid-cols-3 gap-3">
          {[
            [
              "custom",
              SlidersHorizontal,
              s("هاست سفارشی", "Custom hosting"),
              s("منابع را خودتان تعیین کنید", "Choose your own resources"),
            ],
            [
              "usage",
              Gauge,
              s("هاست مصرفی", "Metered hosting"),
              s(
                "پرداخت بر اساس مصرف اندازه‌گیری‌شده",
                "Pay for measured consumption",
              ),
            ],
            [
              "trial",
              Timer,
              s(
                "هاست آزمایشی — ۲۴ ساعت رایگان",
                "Trial hosting — 24 hours free",
              ),
              s(
                "۵۱۲ مگابایت رم و فضا، یک وب‌سایت",
                "512 MB memory and storage, one website",
              ),
            ],
          ].map(([id, Icon, title, desc]) => {
            const I = Icon as typeof Timer;
            return (
              <button
                key={String(id)}
                className="rounded-2xl border bg-card p-5 text-start hover:border-blue-500"
                onClick={() => {
                  if (id === "custom" || id === "usage" || id === "trial") pick(id);
                }}
              >
                <I className="text-blue-500 mb-3" />
                <strong>{String(title)}</strong>
                <p className="text-sm text-muted-foreground mt-2">
                  {String(desc)}
                </p>
              </button>
            );
          })}
        </div>
      )}
      <section
        ref={form}
        className="scroll-mt-28 rounded-2xl border bg-card p-5 md:p-7 space-y-5"
      >
        <h3 className="text-xl font-bold">
          {fixed ? s("سفارش پلن آماده هاست", "Order a fixed hosting plan")
            : trial ? s("درخواست هاست آزمایشی", "Request trial hosting")
            : s("پیکربندی هاست سفارشی", "Configure custom hosting")}
        </h3>
        {!locationLocked && (
          <label className="block text-sm font-semibold">
            {s("کشور محل میزبانی", "Hosting country")}
            <span className="relative block mt-2">
              {country && <span aria-hidden="true" className="absolute inset-y-0 start-3 flex items-center pointer-events-none"><CountryFlag code={country} size={16}/></span>}
              <CountryOptions><select style={{paddingInlineStart:country?44:undefined}}
              aria-label={s("کشور محل میزبانی", "Hosting country")}
              className="block w-full rounded-xl border bg-card p-3"
              value={country}
              onChange={(e) => {
                setCountry(e.target.value);
                setDatacenter("");
              }}
            >
              {configurationOnly && <option value="">{s("کشور را انتخاب کنید","Select a country")}</option>}
              {countries.map((c) => (
                <option key={c.id} value={c.id}>
                  {s(c.fa, configurationOnly?c.en+" ("+c.id.toUpperCase()+")":c.en)}
                </option>
              ))}
            </select></CountryOptions>
            </span>
          </label>
        )}
        {(!configurationOnly || country) && <>
        {locationLocked && (
          <p className="text-sm font-semibold">
            {s("کشور محل میزبانی", "Hosting country")}: <CountryFlag code={country} size={16}/>{" "}
            {s(
              countries.find((c) => c.id === country)!.fa,
              countries.find((c) => c.id === country)!.en,
            )}
          </p>
        )}
        <DatacenterPicker
          country={country}
          value={datacenter}
          onChange={setDatacenter}
        />
        <div className="grid sm:grid-cols-2 gap-4">
          {billing !== "usage" && !trial && <label className="space-y-2 text-sm block">
            {s("دوره پرداخت", "Billing period")}
            <select aria-label={s("دوره پرداخت", "Billing period")} className="block border p-3 rounded-xl bg-background w-full"
              value={period} onChange={(e) => setPeriod(e.target.value === "yearly" ? "yearly" : "monthly")}>
              <option value="monthly">{s("ماهانه", "Monthly")}</option>
              <option value="yearly">{s("سالانه", "Yearly")}</option>
            </select>
          </label>}
          <label className="space-y-2 text-sm block">
            {s("کاربری هاست", "Hosting workload")}
            <select
              className="block border p-3 rounded-xl bg-background w-full"
              value={workload}
              onChange={(e) => setWorkload(e.target.value)}
            >
              {[
                ["linux", "وب‌سایت لینوکسی / PHP", "Linux / PHP"],
                ["wordpress", "وردپرس و فروشگاه", "WordPress / commerce"],
                ["windows", "ویندوز / ASP.NET", "Windows / ASP.NET"],
                ["python", "پایتون", "Python"],
                ["nodejs", "Node.js", "Node.js"],
                ["download", "دانلود و فایل", "Download / files"],
              ].map(([id, f, en]) => (
                <option
                  key={id}
                  value={id}
                  disabled={trial && !["linux", "wordpress"].includes(id)}
                >
                  {s(f, en)}
                </option>
              ))}
            </select>
          </label>
        </div>
        {fixed && <HostingFixedOptions domain={domain} addons={addons} onDomain={setDomain} onAddons={setAddons} />}
        {trial && <p className="text-sm text-muted-foreground">
          {s("۱ پردازنده، نیم گیگابایت حافظه و فضا، یک گیگابایت ترافیک، یک سایت", "1 vCPU, 0.5 GB memory and storage, 1 GB transfer, 1 website")}
        </p>}
        {custom && <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {fields.map(([key, label, min, max, step]) => (
            <label key={key} className="text-sm space-y-3 block">
              <span>{label}</span>
              <Input
                aria-label={label}
                type="text"
                inputMode="decimal"
                value={drafts[key] ?? (Number.isFinite(current[key]) ? n(current[key]) : "")}
                onChange={(e) => {
                  const value = e.target.value;
                  setDrafts({ ...drafts, [key]: value });
                  setResources({ ...resources, [key]: value.trim()
                    ? Number(normalizeDigits(value).replace(/[,٬]/g, "").replace("٫", ".")) : NaN });
                }}
                onBlur={() => setDrafts({ ...drafts, [key]: undefined })}
              />
              <input
                aria-label={label + " " + s("لغزنده", "slider")}
                type="range" min={min} max={max} step={step}
                value={Number.isFinite(current[key]) ? current[key] : min}
                className="w-full accent-blue-600"
                onChange={(e) => {
                  setResources({ ...resources, [key]: Number(e.target.value) });
                  setDrafts({ ...drafts, [key]: undefined });
                }}
              />
              <small className="block text-muted-foreground">
                {s("محدوده", "Range")}: {n(min)}–{n(max)}
              </small>
            </label>
          ))}
        </div>}
        {billing === "usage" && (
          <label className="text-sm block space-y-2">
            {s("ساعت تخصیص منابع در برآورد", "Estimated allocation hours")}
            <Input
              aria-label={s(
                "ساعت تخصیص منابع در برآورد",
                "Estimated allocation hours",
              )}
              inputMode="decimal"
              value={n(hours)}
              onChange={(e) =>
                setHours(Number(normalizeDigits(e.target.value)))
              }
            />
          </label>
        )}
        {custom && !trial && valid && (
          <HostingCostBreakdown calculator={configurationOnly}
            resources={current}
            location={region}
            hours={billing === "usage" ? hours : 730}
            months={billing === "yearly" ? 12 : 1}
          />
        )}
        {billing === "usage" && (
          <div className="rounded-xl bg-blue-500/5 p-4 text-sm space-y-2">
            <p>
              {s("نرخ‌های پیشنهادی مصرف", "Proposed usage rates")}:{" "}
              {money(hostingRates[region].cpuHour)} / vCPU·h ·{" "}
              {money(hostingRates[region].ramGBHour)} / GB·h ·{" "}
              {money(hostingRates[region].diskGBMonth)} / GB·month ·{" "}
              {money(hostingRates[region].trafficGB)} / GB
            </p>
            <p>
              {s(
                "برآورد زیر برای ۷۳۰ ساعت تخصیص منابع و ترافیک انتخابی است. صورتحساب واقعی بر اساس ساعت تخصیص CPU/RAM، فضای نگهداری‌شده و ترافیک مصرفی محاسبه می‌شود؛ توقف پردازش به‌تنهایی هزینه فضای باقی‌مانده را قطع نمی‌کند.",
                "The estimate assumes 730 allocation hours and selected traffic. Actual billing meters CPU/RAM allocation time, stored capacity and transferred traffic. Stopping compute alone does not stop storage charges.",
              )}
            </p>
          </div>
        )}
        {trial && (
          <p className="rounded-xl bg-emerald-500/10 p-4 text-sm">
            {s(
              "تست ۲۴ ساعته: یک حساب تاییدشده، یک بار، بدون تمدید یا برداشت خودکار. پس از پایان متوقف می‌شود؛ ایمیل خروجی و ارتقای منابع تا انتخاب سرویس پولی محدود است. فعال‌سازی به ظرفیت و تایید ارائه‌دهنده نیاز دارد.",
              "24-hour trial: one verified account, one use, no automatic billing or renewal. It stops at expiry; outbound email and upgrades are restricted until a paid plan is chosen. Activation requires provider capacity and approval.",
            )}
          </p>
        )}
        {!valid && (
          <p role="alert" className="text-destructive">
            {fixed ? s("دامنه را بدون پروتکل و مسیر وارد کنید.", "Enter the domain without a scheme or path.")
              : s("منابع را در محدوده مجاز وارد کنید.", "Choose resources within the allowed limits.")}
          </p>
        )}
        {!configurationOnly && !trial && <DollarEstimate primaryConverted country={country} toman={amount}/>}
        {fixed && <HostingFixedSummary plan={preset} region={region} months={months} addons={addons} />}
        <div className="flex flex-wrap items-center justify-between gap-4 border-t pt-5">
          {!fixed && <div className={configurationOnly?"text-right w-full":undefined}>
            <strong className="text-2xl">
              {trial ? s("رایگان", "Free") : money(amount)}
            </strong>
            <p className="text-xs text-muted-foreground mt-2">
              {trial
                ? s(
                    "صرفاً دوره تست، بدون خرید خودکار",
                    "Trial only, no automatic purchase",
                  )
                : s(
                    "برآورد پیش از مالیات ۱۰٪؛ نیازمند تایید قیمت",
                    "Estimate before 10% VAT; price confirmation required",
                  )}
            </p>
          </div>}
          {inPanel && trial ? (
            <React.Suspense fallback={null}>
              <HostingTrialRequest
                location={region}
                workload={workload}
                country={country}
                datacenterId={datacenter}
              />
            </React.Suspense>
          ) : (
            <Button
              disabled={!valid || !validDatacenter(country, datacenter)}
              onClick={submit}
            >
              <ShoppingCart size={17} className="me-2" />
              {inPanel
                ? s("افزودن پیش‌نویس به سبد", "Add draft to cart")
                : s("ادامه سفارش در پنل", "Continue order in panel")}
            </Button>
          )}
        </div>
        <p role="status" className="text-sm">
          {message}
        </p>
        {message && onCart && (
          <Button variant="outline" onClick={onCart}>
            {s("مشاهده سبد خرید", "View cart")}
          </Button>
        )}
        </>}
      </section>
    </div>
  );
}
