import {SiteMark} from "./ServiceMark";
import {locationCountries} from "@/data/publicGeography";
import { isApprovedLocation } from "../../../supabase/functions/_shared/multilocation-inventory";
import CountryFlag from "@/components/public/CountryFlag";
import { vpsLocationCountry } from "@/data/publicGeography";
import BackButton from "./BackButton";
import {
  virtualPlans,
  customVpsEstimate,
  hourlyPlans,
  multilocationPlans,
  locations,
  billingPeriods,
  type VpsPlan,
} from "@/data/vpsCatalog";

import { usePanelCopy } from "./PanelPrimitives";
import OperatingSystemPicker, {PanelEstimate} from "./OperatingSystemPicker";
import { parseVpsIdentity } from "../../../supabase/functions/_shared/vps-identity";
import { Input } from "@/components/ui/input";
import VpsAppCatalog from "./VpsAppCatalog";
import {findVpsApp,vpsAppCatalogVersion,vpsAppCompatibility} from "../../../supabase/functions/_shared/vps-app-catalog";
import {
  emptyOs,
  validOs,
  osLabel,
  osCatalog,
  type OsSelection,
} from "@/data/operatingSystems";
import LegacyLocale from "@/components/LegacyLocale";
import React, { useState, useMemo, useEffect } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  ArrowRight,
  ArrowLeft,
  Server,
  Clock,
  Cpu,
  HardDrive,
  Globe,
  Check,
  ShoppingCart,
  Monitor,
  Shield,
  Zap,
  MapPin,
  ChevronLeft,
} from "lucide-react";
import { toPersianDigits } from "@/lib/numberUtils";
import { toast } from "@/components/ui/use-toast";

interface VpsOrderPageProps {
  onBack?: () => void;
  onAddToCart?: (item: any) => void;
  initialMode?: "virtual" | "hourly" | "multilocation";
  initialFamily?: string;
  initialProfile?: string;
  countryFilter?: string;
}

const VpsOrderPage: React.FC<VpsOrderPageProps> = ({
  onBack,
  onAddToCart,
  initialMode = "virtual",
  initialFamily = "linux",
  initialProfile = "order-vps",
  countryFilter,
}) => {
  const { s, n, orderMoney, orderNote, displayUSD, fa } = usePanelCopy();
  const [mode, setMode] = useState<"virtual" | "hourly" | "multilocation">(
    initialMode === "multilocation"
      ? "multilocation"
      : initialMode === "hourly"
        ? "hourly"
        : "virtual",
  );
  const demoMulti=import.meta.env.DEV && window.location.pathname.startsWith("/__review/") && mode==="multilocation";
  const [step, setStep] = useState(1);
  const [selectedPlan, setSelectedPlan] = useState<VpsPlan | null>(null);
  const [selectedLocation, setSelectedLocation] = useState<string>("");
  const lockedFamily = initialProfile.includes("mikrotik") ? "appliance"
    : initialProfile.includes("windows") ? "windows"
    : initialProfile.includes("linux") ? "linux" : undefined;
  const [osSelection, setOsSelection] = useState<OsSelection>({
    ...emptyOs,
    family: lockedFamily || initialFamily,
  });
  const [controlPanel, setControlPanel] = useState("");
  const [softwareId,setSoftwareId]=useState("");
  const [customIdentity,setCustomIdentity]=useState(false);
  const [defaultName]=useState(() => "srv-"+crypto.randomUUID().slice(0,8));
  const [identityDraft,setIdentityDraft]=useState({displayName:"",hostname:"",description:"",group:"",tags:""});
  let serverIdentity:ReturnType<typeof parseVpsIdentity> | undefined;
  let identityInvalid=false;
  if (customIdentity) {
    try {
      serverIdentity=parseVpsIdentity({...identityDraft,displayName:identityDraft.displayName.trim()||defaultName,
        hostname:identityDraft.hostname.trim()||defaultName,tags:identityDraft.tags.split(/[,،]/)});
    } catch { identityInvalid=true; }
  }
  const [billingPeriod, setBillingPeriod] = useState("monthly");
  const [custom, setCustom] = useState({ cpu: 2, ram: 4, disk: 50 });
  const customMode = initialProfile.includes("custom");
  const basePlans = customMode
    ? [
        {
          id: "flex",
          name: "Flex",
          ...custom,
          diskType: "NVMe",
          bandwidth: "1 TB",
          port: "1 Gbps",
          price: customVpsEstimate(custom),
          period: "ماهانه",
        },
      ]
    : mode === "multilocation"
      ? multilocationPlans
      : mode === "virtual"
        ? virtualPlans
        : hourlyPlans;
  const plans = basePlans.map((p, i) => ({
    ...p,
    id: initialProfile + "-" + p.id,
    name: customMode
      ? s("سرور مجازی سفارشی", "Custom VPS")
      : (initialProfile.includes("windows")
          ? "Windows"
          : initialProfile.includes("storage")
            ? "Storage"
            : initialProfile.includes("managed")
              ? "Managed"
              : initialProfile.includes("daily")
                ? "Daily"
                : initialProfile.includes("mikrotik")
                  ? "MikroTik"
                  : p.name) +
        (initialProfile.includes("windows") ||
        initialProfile.includes("storage") ||
        initialProfile.includes("managed") ||
        initialProfile.includes("daily") ||
        initialProfile.includes("mikrotik")
          ? " C" + p.cpu + "-R" + p.ram + "-D" + p.disk
          : ""),
    ram:
      initialProfile.includes("windows") ||
      initialProfile.includes("ubuntu-desktop")
        ? Math.max(4, p.ram)
        : p.ram,
    disk: initialProfile.includes("storage")
      ? p.disk * 10
      : initialProfile.includes("windows")
        ? Math.max(60, p.disk)
        : p.disk,
    price: initialProfile.includes("storage")
      ? p.price + 450000
      : initialProfile.includes("managed")
        ? p.price + 500000
        : initialProfile.includes("windows")
          ? p.price + 350000
          : initialProfile.includes("daily")
            ? Math.ceil(p.price / 30)
            : p.price,
    period: initialProfile.includes("daily") ? "روزانه" : p.period,
  }));
  useEffect(() => {
    const id = new URLSearchParams(location.search).get("plan");
    if (id) {
      const requested = plans.find(
        (p) => p.id === id || p.id.endsWith("-" + id),
      );
      if (requested) setSelectedPlan(requested);
    }
  }, []);
  const selectedOs = osSelection.product,
    selectedOsVersion = [osSelection.version, osSelection.edition]
      .filter(Boolean)
      .join(" ");
  const selectedOsObj = osCatalog.find((o) => o.id === selectedOs);
  const availableLocations = locations.filter(location => {
    const country = vpsLocationCountry(location.id);
    if (mode === "multilocation" && (country==="ir" || location.id.startsWith("iran-") || (!demoMulti && !isApprovedLocation(location.id)))) return false;
    return (!countryFilter || countryFilter === country) && (!initialProfile.endsWith("-ir") || country === "ir");
  });
  const selectedLocationObj = availableLocations.find((l) => l.id === selectedLocation);

  const finalPrice = useMemo(() => {
    if (!selectedPlan) return 0;
    if (mode === "hourly" || initialProfile.includes("daily"))
      return selectedPlan.price;
    const period = billingPeriods.find((p) => p.id === billingPeriod);
    return Math.round(selectedPlan.price * (period?.multiplier || 1));
  }, [selectedPlan, billingPeriod, mode]);

  // Cart lines are denominated in Toman. Header FX is indicative only.
  const cardPeriod = mode === "hourly" || initialProfile.includes("daily")
    ? undefined : billingPeriods.find(period => period.id === billingPeriod);
  function cardPrice(plan: VpsPlan) {
    const value = selectedPlan?.id === plan.id ? finalPrice
      : Math.round(plan.price * (cardPeriod?.multiplier ?? 1));
    return Number.isFinite(value) && value > 0
      ? orderMoney(value)
      : s("نیازمند استعلام", "Quote required");
  }

  const candidate=findVpsApp(softwareId);
  const hasControlPanel=!!controlPanel && controlPanel!=="none";
  const software=candidate && selectedPlan && !hasControlPanel &&
    vpsAppCompatibility(candidate,osSelection,selectedPlan)==="compatible" ? candidate : undefined;
  const handleOrder = () => {
    if (!selectedPlan || !selectedLocationObj || !validOs(osSelection) || identityInvalid) return;
    onAddToCart?.({
      plan: selectedPlan,
      ...(demoMulti?{demo:true,inventoryVerified:false}:{}),
      mode,
      location: selectedLocation,
      os: selectedOs,
      osSelection,
      controlPanel,
      softwareRequest:software ? {appId:software.id,catalogVersion:vpsAppCatalogVersion} : undefined,
      ...(serverIdentity ? {serverIdentity} : {}),
      requiresQuote: true,
      osVersion: selectedOsVersion,
      billingPeriod: initialProfile.includes("daily")
        ? "daily"
        : mode === "hourly"
          ? "hourly"
          : billingPeriod,
      period: initialProfile.includes("daily")
        ? "روزانه"
        : mode === "hourly"
          ? "ساعتی"
          : billingPeriods.find((p) => p.id === billingPeriod)?.name,
      price: finalPrice,
    });
  };

  const canProceed = () => {
    if (step === 1) return !!selectedPlan;
    if (step === 2) return availableLocations.some(location => location.id === selectedLocation);
    if (step === 3) return validOs(osSelection) && !identityInvalid;
    return true;
  };

  const steps = [
    { num: 1, label: "انتخاب پلن" },
    { num: 2, label: "لوکیشن" },
    { num: 3, label: "سیستم‌عامل" },
    { num: 4, label: "تأیید و سفارش" },
  ];

  return (
    <LegacyLocale>
      {
        <div className="space-y-6" dir={fa ? "rtl" : "ltr"}>
          {/* Header */}
          <div className="flex items-center gap-4">
            {onBack && (
              <BackButton
                variant="outline"
                size="sm"
                onClick={onBack}
                className="flex items-center gap-2"
              >
                بازگشت
              </BackButton>
            )}
            <div className="flex items-center gap-3">
              <div className="w-12 h-12 bg-gradient-to-br from-primary to-indigo-600 rounded-xl flex items-center justify-center text-white">
                <Server className="w-6 h-6" />
              </div>
              <div>
                <h1 className="text-2xl font-bold">سفارش سرور مجازی</h1>
                <p className="text-muted-foreground text-sm">
                  پلن مناسب خود را انتخاب کنید
                </p>
              </div>
            </div>
          </div>

          <p className="rounded-xl border border-amber-500/20 bg-amber-500/10 p-4 text-sm leading-7">
            {s(
              "پلن‌ها و قیمت‌ها نمونه طراحی هستند. منابع، لوکیشن، لایسنس و قیمت نهایی باید از ارائه‌دهنده تأیید شوند.",
              "Plans and prices are design samples. Resources, location, licensing and final prices require provider confirmation.",
            )}
          </p>
          {/* Mode Toggle */}
          <Tabs
            value={mode}
            onValueChange={(v) => {
              setMode(v as typeof mode);
              setSelectedLocation("");
              setStep(1);
              setSelectedPlan(null);
            }}
            className="w-full"
          >
            <TabsList
              className={
                (initialProfile === "order-vps" ? "grid" : "hidden") +
                " w-full grid-cols-3 max-w-lg h-auto"
              }
            >
              <TabsTrigger
                value="virtual"
                className="gap-1 sm:gap-2 text-[11px] sm:text-sm px-1 sm:px-3 py-2 whitespace-nowrap"
              >
                <Server className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
                سرور مجازی
              </TabsTrigger>
              <TabsTrigger
                value="hourly"
                className="gap-1 sm:gap-2 text-[11px] sm:text-sm px-1 sm:px-3 py-2 whitespace-nowrap"
              >
                <Clock className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
                سرور ساعتی
              </TabsTrigger>
              <TabsTrigger
                value="multilocation"
                className="gap-1 sm:gap-2 text-[11px] sm:text-sm px-1 sm:px-3 py-2 whitespace-nowrap"
              >
                <Globe className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
                {s("سرور چند لوکیشنه","Multi-Location")}
              </TabsTrigger>
            </TabsList>
          </Tabs>

          {/* Steps Indicator */}
          <div className="flex items-center justify-between bg-muted/50 rounded-xl p-4 overflow-x-auto">
            {steps.map((s, i) => (
              <React.Fragment key={s.num}>
                <button
                  onClick={() => s.num < step && setStep(s.num)}
                  className={`flex items-center gap-2 shrink-0 ${s.num === step ? "text-primary font-bold" : s.num < step ? "text-green-600 cursor-pointer" : "text-muted-foreground"}`}
                >
                  <div
                    className={`w-8 h-8 rounded-full flex items-center justify-center text-sm font-bold shrink-0 ${
                      s.num === step
                        ? "bg-primary text-primary-foreground"
                        : s.num < step
                          ? "bg-green-500 text-white"
                          : "bg-muted text-muted-foreground"
                    }`}
                  >
                    {s.num < step ? (
                      <Check className="w-4 h-4" />
                    ) : (
                      toPersianDigits(s.num)
                    )}
                  </div>
                  <span className="hidden sm:inline text-sm">{s.label}</span>
                </button>
                {i < steps.length - 1 && (
                  <div
                    className={`flex-1 h-0.5 mx-2 ${s.num < step ? "bg-green-500" : "bg-muted"}`}
                  />
                )}
              </React.Fragment>
            ))}
          </div>

          {/* Step 1: Select Plan */}
          {step === 1 && (
            <div className="space-y-4">
              {customMode && (
                <div className="grid sm:grid-cols-3 gap-4 rounded-2xl border bg-card p-5">
                  {(
                    [
                      [
                        "cpu",
                        s("پردازنده مجازی", "vCPU"),
                        [1, 2, 4, 6, 8, 12, 16],
                      ],
                      [
                        "ram",
                        s("رم (گیگابایت)", "RAM (GB)"),
                        [1, 2, 4, 8, 16, 32, 64],
                      ],
                      [
                        "disk",
                        s("فضا NVMe (گیگابایت)", "NVMe storage (GB)"),
                        [20, 40, 50, 60, 80, 100, 200, 500, 1000],
                      ],
                    ] as [keyof typeof custom, string, number[]][]
                  ).map(([key, label, values]) => (
                    <label key={key} className="text-sm">
                      {label}
                      <select
                        aria-label={label}
                        className="block w-full mt-2 border bg-background rounded-xl p-3"
                        value={custom[key]}
                        onChange={(e) => {
                          setCustom({
                            ...custom,
                            [key]: Number(e.target.value),
                          });
                          setSelectedPlan(null);
                        }}
                      >
                        {values.map((v) => (
                          <option key={v} value={v}>
                            {n(v)}
                          </option>
                        ))}
                      </select>
                    </label>
                  ))}
                </div>
              )}
              {mode === "hourly" && (
                <Card className="border-amber-200 bg-amber-50/50 dark:border-amber-900/60 dark:bg-amber-950/35">
                  <CardContent className="p-4 flex items-start gap-3">
                    <Clock className="w-5 h-5 text-amber-600 mt-0.5 shrink-0" />
                    <div className="text-sm">
                      <p className="font-medium text-amber-800 dark:text-amber-200">
                        سرور ساعتی - پرداخت به ازای مصرف
                      </p>
                      <p className="text-amber-700 dark:text-amber-200">
                        فقط به ازای ساعاتی که سرور روشن است هزینه پرداخت
                        می‌کنید. مناسب تست، توسعه و پروژه‌های موقت.
                      </p>
                    </div>
                  </CardContent>
                </Card>
              )}
              {mode === "multilocation" && (
                <Card className="border-blue-200 bg-blue-50/50 dark:border-blue-900/60 dark:bg-blue-950/35">
                  <CardContent className="p-4 flex items-start gap-3">
                    <Globe className="w-5 h-5 text-blue-600 mt-0.5 shrink-0" />
                    <div className="text-sm">
                      <p className="font-medium text-blue-800 dark:text-blue-200">
                        {demoMulti?s("طرح آزمایشی، بدون امکان پرداخت","DEMO plans · payment disabled"):!availableLocations.length?s("عرضه متوقف است. لوکیشن تأییدشده نداریم.","Ordering unavailable. No verified locations."):s("سرور چند لوکیشنه","Multi-Location server")}
                      </p>
                      <p className="text-blue-700 dark:text-blue-200">
                        سرور شما با چندین IP از لوکیشن‌های مختلف تنظیم می‌شود.
                        مناسب سرویس‌های بین‌المللی و کاهش تأخیر.
                      </p>
                    </div>
                  </CardContent>
                </Card>
              )}
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
                {(mode==="multilocation"&&!availableLocations.length?[]:plans).map((plan) => (
                  <Card
                    key={plan.id}
                    role="button"
                    tabIndex={0}
                    aria-pressed={selectedPlan?.id === plan.id}
                    onKeyDown={event => {
                      if (event.key === "Enter" || event.key === " ") {
                        event.preventDefault();
                        setSelectedPlan(plan);
                      }
                    }}
                    className={`relative cursor-pointer transition-all hover:shadow-lg ${
                      selectedPlan?.id === plan.id
                        ? "border-primary border-2 ring-2 ring-primary/20"
                        : ""
                    } ${plan.popular ? "border-primary" : ""}`}
                    onClick={() => setSelectedPlan(plan)}
                  >
                    {plan.popular && (
                      <div className="absolute top-0 left-0 bg-primary text-primary-foreground text-xs px-3 py-1 rounded-br-lg">
                        محبوب
                      </div>
                    )}
                    <CardHeader className={plan.popular ? "pt-8 pb-2" : "pb-2"}>
                      <PlanHeading countries={[...new Set(availableLocations.map(loc=>vpsLocationCountry(loc.id)).filter(Boolean))]} plan={plan} selected={selectedPlan?.id === plan.id} />
                    </CardHeader>
                    <CardContent className="space-y-3">
                      <div className="grid grid-cols-2 gap-2 text-sm text-start" dir={fa?"rtl":"ltr"}>
                        <div className="flex items-center gap-1.5">
                          <Cpu className="w-3.5 h-3.5 text-blue-500" />
                          <span>{toPersianDigits(plan.cpu)} هسته CPU</span>
                        </div>
                        <div className="flex items-center gap-1.5">
                          <Monitor className="w-3.5 h-3.5 text-green-500" />
                          <span>{toPersianDigits(plan.ram)} گیگ RAM</span>
                        </div>
                        <div className="flex items-center gap-1.5">
                          <HardDrive className="w-3.5 h-3.5 text-purple-500" />
                          <span>
                            {toPersianDigits(plan.disk)} گیگ {plan.diskType}
                          </span>
                        </div>
                        <div className="flex items-center gap-1.5">
                          <Zap className="w-3.5 h-3.5 text-orange-500" />
                          <span>{plan.bandwidth}</span>
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
                        <Globe className="w-3 h-3" />
                        <span>پورت {plan.port}</span>
                      </div>
                      <div className="pt-2 border-t">
                        <span className="text-xl font-bold text-primary">
                          {cardPrice(plan)}
                        </span>
                        <span className="text-sm text-muted-foreground mr-1">
                           / {cardPeriod?.name ?? plan.period}</span>
                        {orderNote && <p className="text-xs text-muted-foreground mt-1">{orderNote}</p>}
                      </div>
                    </CardContent>
                  </Card>
                ))}
              </div>
            </div>
          )}

          {/* Step 2: Select Location */}
          {step === 2 && (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {mode === "multilocation" && !availableLocations.length && <p role="status">{s("در حال حاضر موقعیت تأییدشده‌ای برای این سرویس موجود نیست.", "No verified locations are currently available for this service.")}</p>}
              {availableLocations.map((loc) => (
                <Card
                  key={loc.id}
                  role="button"
                  tabIndex={0}
                  aria-pressed={selectedLocation === loc.id}
                  onKeyDown={event => {
                    if (event.key === "Enter" || event.key === " ") {
                      event.preventDefault();
                      setSelectedLocation(loc.id);
                    }
                  }}
                  className={`cursor-pointer transition-all hover:shadow-md ${
                    selectedLocation === loc.id
                      ? "border-primary border-2 ring-2 ring-primary/20"
                      : ""
                  }`}
                  onClick={() => setSelectedLocation(loc.id)}
                >
                  <CardContent className="p-4 flex items-center gap-3">
                    <span className="text-3xl">
                      <CountryFlag code={vpsLocationCountry(loc.id)} size={20}/>
                    </span>
                    <div className="flex-1 min-w-0">
                      <p className="font-medium truncate">{loc.name}</p>
                      <p className="text-xs text-muted-foreground">
                        <SiteMark id={loc.id}/>{loc.datacenter}
                      </p>
                    </div>
                    {selectedLocation === loc.id && (
                      <Check className="w-5 h-5 text-primary shrink-0" />
                    )}
                  </CardContent>
                </Card>
              ))}
            </div>
          )}

          {step === 3 && (
            <div className="space-y-4">
              <div className="nv-vps-os"><OperatingSystemPicker lockedFamily={lockedFamily} value={osSelection} onChange={value=>{setOsSelection(value);setSoftwareId("");}}
                panel={controlPanel} onPanelChange={value=>{setControlPanel(value);setSoftwareId("");}} /></div>
              <section className="rounded-xl border bg-card p-4 space-y-3">
                <label className="flex items-center gap-2 font-medium">
                  <input type="checkbox" checked={customIdentity} onChange={(event) => setCustomIdentity(event.target.checked)} />
                  {s("نام و مشخصات سرور","Server name and details")}
                </label>
                {customIdentity && <div className="grid gap-3 sm:grid-cols-2">
                  {([
                    ["displayName",s("نام نمایشی","Display name"),80,defaultName],
                    ["hostname",s("نام میزبان","Hostname"),253,defaultName],
                    ["group",s("گروه (اختیاری)","Group (optional)"),60,""],
                    ["tags",s("برچسب‌ها با ویرگول (اختیاری)","Comma-separated tags (optional)"),263,""],
                    ["description",s("توضیحات (اختیاری)","Description (optional)"),300,""],
                  ] as const).map(([key,label,max,placeholder]) =>
                    <label key={key} className="grid gap-1 text-sm">{label}
                      <Input className={key==="displayName" || key==="hostname" ? "h-9 px-2.5 py-1.5" : undefined} value={identityDraft[key]} maxLength={max} placeholder={placeholder}
                        dir={key==="hostname" ? "ltr" : undefined}
                        onChange={(event) => setIdentityDraft((values) => ({...values,[key]:event.target.value}))}/>
                    </label>)}
                  {identityInvalid && <p role="alert" className="text-sm text-destructive sm:col-span-2">
                    {s("نام میزبان و حداکثر هشت برچسب را بررسی کنید.","Check the hostname and the limit of eight tags.")}
                  </p>}
                </div>}
              </section>
              {selectedPlan && validOs(osSelection) && !hasControlPanel &&
                <VpsAppCatalog os={osSelection} resources={selectedPlan} selected={software?.id} onSelect={setSoftwareId} />}
            </div>
          )}
          {step===4 && serverIdentity && <p className="text-sm rounded-xl border bg-card p-3">
            {s("نام سرور","Server name")} · <bdi>{serverIdentity.displayName}</bdi> · <bdi>{serverIdentity.hostname}</bdi>
          </p>}
          {/* Step 4: Review & Confirm */}
          {step === 4 && selectedPlan && (
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
              <div className="lg:col-span-2 space-y-4">
                <Card>
                  <CardHeader>
                    <CardTitle>خلاصه سفارش</CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-4">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div className="bg-muted/50 p-4 rounded-lg space-y-2">
                        <p className="text-sm font-medium text-muted-foreground">
                          پلن
                        </p>
                        <p className="font-bold text-lg">{selectedPlan.name}</p>
                        <div className="text-sm space-y-1">
                          <p>{toPersianDigits(selectedPlan.cpu)} هسته CPU</p>
                          <p>{toPersianDigits(selectedPlan.ram)} گیگ RAM</p>
                          <p>
                            {toPersianDigits(selectedPlan.disk)} گیگ{" "}
                            {selectedPlan.diskType}
                          </p>
                          <p>پهنای باند: {selectedPlan.bandwidth}</p>
                        </div>
                      </div>
                      <div className="bg-muted/50 p-4 rounded-lg space-y-2">
                        <p className="text-sm font-medium text-muted-foreground">
                          لوکیشن
                        </p>
                        <p className="font-bold text-lg">
                          {selectedLocationObj&&<CountryFlag code={vpsLocationCountry(selectedLocationObj.id)} size={16}/>}{" "}
                          {selectedLocationObj?.name}
                        </p>
                        <p className="text-sm text-muted-foreground">
                          دیتاسنتر: <SiteMark id={selectedLocationObj?.id}/>{selectedLocationObj?.datacenter}
                        </p>
                        <p className="text-sm font-medium text-muted-foreground mt-4">
                          سیستم‌عامل
                        </p>
                        <p className="font-bold">
                          {selectedOsObj?.name} {selectedOsVersion}
                        </p>
                        {software && <p className="text-sm">{s("نرم‌افزار درخواستی","Requested software")} · <bdi>{software.name}</bdi></p>}
                      </div>
                    </div>
                  </CardContent>
                </Card>

                {/* Billing period for virtual (not hourly) */}
                {!initialProfile.includes("daily") &&
                  (mode === "virtual" || mode === "multilocation") && (
                    <Card>
                      <CardHeader>
                        <CardTitle>دوره پرداخت</CardTitle>
                      </CardHeader>
                      <CardContent>
                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                          {billingPeriods.map((p) => (
                            <Card
                              key={p.id}
                              className={`cursor-pointer text-center transition-all ${billingPeriod === p.id ? "border-primary border-2" : ""}`}
                              onClick={() => setBillingPeriod(p.id)}
                            >
                              <CardContent className="p-3">
                                <p className="font-medium text-sm">{p.name}</p>
                                {p.discount > 0 && (
                                  <Badge
                                    variant="destructive"
                                    className="text-xs mt-1"
                                  >
                                    {toPersianDigits(p.discount)}٪ تخفیف
                                  </Badge>
                                )}
                              </CardContent>
                            </Card>
                          ))}
                        </div>
                      </CardContent>
                    </Card>
                  )}
              </div>

              {/* Price Card */}
              <div>
                <Card className="sticky top-6">
                  <CardContent className="p-6 space-y-4">
                    <PanelEstimate os={osSelection} panel={controlPanel}/>
                    <div className="text-center">
                      <p className="text-sm text-muted-foreground mb-1">
                        {displayUSD?s("معادل نمایشی","Display equivalent"):s("مبلغ قابل پرداخت","Amount payable")}
                      </p>
                      <p className="text-3xl font-bold text-primary">
                        {orderMoney(finalPrice)}</p>
                      {orderNote && <p className="text-xs text-muted-foreground">{orderNote}</p>}
                      <p className="text-sm text-muted-foreground">
                        /{" "}
                        {initialProfile.includes("daily")
                          ? "روزانه"
                          : mode === "hourly"
                            ? "ساعتی"
                            : billingPeriods.find((p) => p.id === billingPeriod)
                                ?.name}
                      </p>
                    </div>
                    <Button
                      className="w-full gap-2"
                      size="lg"
                      onClick={handleOrder}
                    >
                      <ShoppingCart className="w-5 h-5" />
                      افزودن به سبد خرید
                    </Button>
                    <div className="text-xs text-muted-foreground text-center space-y-1">
                      <p>
                        {s(
                          "زمان تحویل پس از تأیید موجودی اعلام می‌شود.",
                          "Delivery timing follows stock confirmation.",
                        )}
                      </p>
                      <p>✓ پشتیبانی ۲۴/۷</p>
                      <p>
                        {s(
                          "شرایط سرویس در استعلام نهایی ارائه می‌شود.",
                          "Service terms are provided with the final quote.",
                        )}
                      </p>
                      {mode === "multilocation" && (
                        <p>✓ چندین IP از لوکیشن‌های مختلف</p>
                      )}
                    </div>
                  </CardContent>
                </Card>
              </div>
            </div>
          )}

          {/* Navigation Buttons */}
          <div className="flex justify-between items-center pt-4 border-t">
            <Button
              variant="outline"
              onClick={() => setStep((s) => Math.max(1, s - 1))}
              disabled={step === 1}
              className="gap-2"
            >
              {fa ? <ArrowRight className="w-4 h-4" /> : <ArrowLeft className="w-4 h-4" />}
              مرحله قبل
            </Button>
            {step < 4 ? (
              <Button
                onClick={() => setStep((s) => Math.min(4, s + 1))}
                disabled={!canProceed()}
                className="gap-2"
              >
                مرحله بعد
                {fa ? <ArrowLeft className="w-4 h-4" /> : <ArrowRight className="w-4 h-4" />}
              </Button>
            ) : null}
          </div>
        </div>
      }
    </LegacyLocale>
  );
};

export default VpsOrderPage;

const planFamilies:Record<string,[string,string]> = {
  Compute:["محاسباتی","Compute"], Hourly:["ساعتی","Hourly"],
  Multi:["چند لوکیشنه","Multi-Location"], Windows:["ویندوز","Windows"],
  Storage:["ذخیره‌سازی","Storage"], Managed:["مدیریت‌شده","Managed"],
  Daily:["روزانه","Daily"], MikroTik:["میکروتیک","MikroTik"],
};

const multiTiers = [["آغاز","Starter"],["استاندارد","Standard"],["پلاس","Plus"],["حرفه‌ای","Pro"],["مکس","Max"]] as const;
function PlanHeading({plan, selected,countries}:{plan:VpsPlan; selected:boolean;countries:string[]}) {
  const {fa,n}=usePanelCopy();
  const match=/^(\w+) (C\d+-R\d+-D\d+)$/.exec(plan.name);
  const family=match && planFamilies[match[1]];
  const rank=/-(?:vp|hp|ml)(\d+)$/.exec(plan.id)?.[1];
  const tier=/-ml[1-5]$/.test(plan.id)&&rank?multiTiers[Number(rank)-1]:undefined;
  const title=tier?tier[fa?0:1]:family && rank
    ? fa ? "پلن "+family[0]+" "+n(rank) : family[1]+" Plan "+rank
    : plan.name;
  return <div dir={fa?"rtl":"ltr"} className="text-start">
    <CardTitle data-plan-heading className="text-lg text-start">
      {title}
      {selected && <Check className="inline-block ms-1 w-5 h-5 text-primary" />}
    </CardTitle>
    {(tier||countries.length===1)&&<div className="flex flex-wrap gap-1.5 text-xs my-1">
      {countries.map(code=>{
        const country=locationCountries.find(row=>row.id===code);
        return country?<span key={code} className="inline-flex items-center gap-1"><CountryFlag code={code} size={16}/>{fa?country.fa:country.en}</span>:null;
      })}
    </div>}
    {match && family && rank && <code dir="ltr" className="inline-block text-sm text-muted-foreground">{match[2]}</code>}
  </div>;
}
