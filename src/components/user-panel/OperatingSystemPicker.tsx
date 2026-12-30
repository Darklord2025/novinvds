import { BrandMark, brandAsset } from "./ServiceMark";
import {
  osCatalog,
  osEditions,
  emptyOs, osLabel,
  validOs,

  panelsFor,
  type OsSelection,
} from "@/data/operatingSystems";
import { usePanelCopy } from "./PanelPrimitives";
import { Monitor } from "lucide-react";
export function DedicatedSelection({os,panel}:{os:OsSelection;panel:string}){
  const {s,n,fa}=usePanelCopy();
  if(!validOs(os))return null;
  const product=osCatalog.find(item=>item.id===os.product);
  const control=panelsFor(os).find(item=>item.id===panel);
  return <div dir={fa?"rtl":"ltr"} className="flex flex-wrap items-center gap-2 text-sm" data-dedicated-choice>
    <span>{s("سیستم‌عامل انتخابی","Selected OS")}</span>
    {product&&<BrandMark name={product.id}/>}<bdi>{n(osLabel(os))}</bdi>
    {control&&<><BrandMark name={control.id}/><bdi>{control.name}</bdi></>}
  </div>
}
export function PanelEstimate({os,panel}:{os:OsSelection;panel:string}) {
  const {s,money,fa}=usePanelCopy();
  const option=panelsFor(os).find(row=>row.id===panel&&row.license!=="commercial");
  if(!option)return null;
  return <div data-panel-estimate={option.id} className="grid gap-1 text-start text-sm rounded-lg bg-muted/50 p-3">
    <strong dir={fa?"rtl":"ltr"} className="inline-flex gap-2 items-center"><BrandMark name={option.id}/>{option.name}</strong>
    <span>{s("نسخهٔ پایه رایگان","Free base edition")}</span>
    {option.price>0&&<span>{option.period==="once"?s("برآورد نصب یک‌باره","Estimated one-time setup"):s("برآورد ماهانه","Monthly estimate")} · <bdi>{money(option.price)}</bdi></span>}
    {option.price>0&&<span className="text-muted-foreground">{s("جدا از جمع منابع، نیازمند تأیید در استعلام","Excluded from resource totals, subject to quote confirmation")}</span>}
  </div>
}

export default function OperatingSystemPicker({
  value,
  onChange,
  lockedFamily,
  allowHypervisor = false,
  panel = "",
  onPanelChange,
}: {
  value: OsSelection;
  onChange: (s: OsSelection) => void;
  lockedFamily?: string;
  allowHypervisor?: boolean;
  panel?: string;
  onPanelChange?: (id: string) => void;
}) {
  const { s, n, money, fa } = usePanelCopy();
  const product = osCatalog.find((p) => p.id === value.product);
  const editions = product ? osEditions(product, value.version) : [];
  const change = (v: OsSelection) => {
    onChange(v);
    onPanelChange?.("");
  };
  const select = (
    label: string,
    current: string,
    rows: { id: string; label: string }[],
    cb: (v: string) => void,
    disabled = false,
    fixed = false,
    distribution = false,
  ) => (
    <label className="block space-y-2 text-sm">
      <span>{label}</span>
      {fixed ? <span data-fixed-family className="flex items-center gap-2 rounded-xl border bg-background px-3">
        <BrandMark name={current}/>{rows.find(row=>row.id===current)?.label}
      </span> : <span dir={fa?"rtl":"ltr"} className="block relative">
      <select
        aria-label={label}
        value={current}
        disabled={disabled}
        className="nv-os-options block min-w-0 w-full border p-3 rounded-xl bg-background disabled:opacity-50"
        style={distribution?{textAlign:"start",paddingInlineStart:brandAsset(current)?36:undefined}:brandAsset(current)?{paddingInlineStart:36}:undefined}
        onChange={(e) => cb(e.target.value)}
      >
        <option value="">{s("انتخاب کنید", "Select")}</option>
        {rows.map((r) => (
          <option key={r.id} value={r.id} style={brandAsset(r.id)?{backgroundImage:"url(/service-icons/"+brandAsset(r.id)+")"}:undefined}>
            {n(r.label)}
          </option>
        ))}
      </select>
      {brandAsset(current) && <span aria-hidden className={"absolute pointer-events-none inset-y-0 flex items-center "+(distribution&&!fa?"left-3":"start-3")}><BrandMark name={current}/></span>}
      </span>}
    </label>
  );
  return (
    <section className="space-y-4 rounded-2xl border bg-card p-5">
      <h3 className="flex gap-2 font-bold">
        <Monitor className="text-blue-500" />
        {s(
          "سیستم‌عامل و نرم‌افزار مدیریت",
          "Operating system and management software",
        )}
      </h3>
      <div className="grid sm:grid-cols-2 gap-4">
        {select(
          s("خانواده سیستم‌عامل", "OS family"),
          value.family,
          [
            { id: "linux", label: s("لینوکس", "Linux") },
            { id: "windows", label: s("ویندوز", "Windows") },
            { id: "appliance", label: s("تجهیزات شبکه", "Network appliances") },
            { id: "hypervisor", label: s("مجازی‌ساز", "Hypervisors") },
          ].filter(row => (!lockedFamily || row.id === lockedFamily) && (allowHypervisor || row.id !== "hypervisor")),
          (family) => change({ ...emptyOs, family }),
          Boolean(lockedFamily),
          Boolean(lockedFamily),
        )}
        {select(
          s("توزیع یا محصول", "Distribution or product"),
          value.product,
          osCatalog
            .filter((p) => p.family === value.family)
            .map((p) => ({
              id: p.id,
              label:
                p.id === "windows-client"
                  ? s("ویندوز کلاینت — ۱۰ و ۱۱", "Windows client — 10 and 11")
                  : p.name,
            })),
          (product) => change({ ...value, product, version: "", edition: "" }),
          !value.family,
          false, true,
        )}
        {select(
          s("نسخه سیستم‌عامل", "OS version"),
          value.version,
          (product?.versions || []).map((v) => ({
            id: v,
            label:
              v +
              (product?.legacy?.includes(v)
                ? s(" — قدیمی؛ بررسی پشتیبانی", " — legacy; review support")
                : ""),
          })),
          (version) => change({ ...value, version, edition: "" }),
          !product,
        )}
        {!!editions.length &&
          select(
            s("ویرایش", "Edition"),
            value.edition,
            editions.map((v) => ({ id: v, label: v })),
            (edition) => change({ ...value, edition }),
          )}
        {onPanelChange &&
          select(
            s("کنترل‌پنل اختیاری", "Optional control panel"),
            panel || (validOs(value) ? "none" : ""),
            [
              { id: "none", label: s("بدون کنترل‌پنل", "No control panel") },
              ...panelsFor(value).filter(p=>p.license!=="commercial").map((p) => ({
                id: p.id,
                label:
                  p.name +
                  " — " +
                  money(p.price) +
                  (p.period === "once"
                    ? s(" / یکبار", " / once")
                    : s(" / ماهانه", " / month")) +
                  (p.license === "free"
                    ? p.id === "aapanel"
                      ? s(
                          " — نصب و راه‌اندازی با هزینه",
                          " — paid setup service",
                        )
                      : s(" — نسخه پایه رایگان", " — free base edition")
                    : s(" — لایسنس تجاری", " — commercial license")),
              })),
            ],
            (v) => onPanelChange(v === "none" ? "" : v),
            !validOs(value), false, Boolean(brandAsset(panel)),
          )}
      </div>
      <p className="text-xs leading-6 text-muted-foreground">
        {s(
          "فهرست نسخه‌ها برای درخواست نصب است؛ وجود ایمیج، معماری، درایور، لایسنس و سازگاری با دستگاه باید تایید شود. نسخه‌های قدیمی خودکار نصب نمی‌شوند. نصب و پشتیبانی کنترل‌پنل ممکن است هزینه جدا داشته باشد.",
          "These releases are installation requests. Image availability, architecture, drivers, licensing and device compatibility require confirmation. Legacy releases are not automatically installed. Panel installation and support may cost extra.",
        )}
      </p>
      {product && (
        <a
          href={product.source}
          target="_blank"
          rel="noreferrer"
          className="text-sm text-primary underline"
        >
          {s("مرجع رسمی نسخه‌ها", "Official release reference")}
        </a>
      )}
    </section>
  );
}
