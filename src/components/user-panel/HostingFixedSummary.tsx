import { hostingAddonEstimate, hostingResources } from "../../../supabase/functions/_shared/hosting-order";
import type { hostingPlans, HostingLocation } from "@/data/hostingCatalog";
import { usePanelCopy } from "./PanelPrimitives";

export default function HostingFixedSummary({ plan, region, months, addons }: {
  plan: (typeof hostingPlans)[number];
  region: HostingLocation;
  months: 1 | 12;
  addons: string[];
}) {
  const { s, original, money:display, n } = usePanelCopy();
  const money=region==="ir"?original:display;
  const { cpu, ramGB, diskGB, trafficGB, sites } = hostingResources(plan);
  const base = plan[region] * months;
  const extras = hostingAddonEstimate(addons, months);
  const tax = Math.round((base + extras) * 0.1);
  return (
    <section aria-label={s("خلاصه پلن ثابت", "Fixed plan summary")} className="rounded-xl border bg-background/60 p-4 space-y-3">
      <h3 className="text-base font-bold">{s(plan.fa, plan.en)} · {months === 12 ? s("سالانه", "Yearly") : s("ماهانه", "Monthly")}</h3>
      <p className="text-sm text-muted-foreground">
        {n(cpu)} vCPU · {n(ramGB)} GB RAM · {n(diskGB)} GB NVMe · {n(trafficGB)} GB {s("ترافیک", "transfer")} · {n(sites)} {s("وب‌سایت", "websites")}
      </p>
      <dl className="grid grid-cols-[minmax(0,1fr)_auto] gap-x-4 gap-y-2 text-sm">
        <dt>{s("قیمت پلن", "Plan price")}</dt><dd>{money(base)}</dd>
        {extras > 0 && <><dt>{s("افزونه‌ها", "Add-ons")}</dt><dd>{money(extras)}</dd></>}
        <dt>{s("تخفیف در این برآورد", "Discount in this estimate")}</dt><dd>{money(0)}</dd>
        <dt>{s("مالیات برآوردی", "Estimated VAT")}</dt><dd>{money(tax)}</dd>
        <dt className="font-bold">{s("مبلغ نهایی برآوردی", "Estimated total")}</dt>
        <dd className="font-bold">{money(base + extras + tax)}</dd>
      </dl>
      <p className="text-xs text-muted-foreground">{s("قیمت قطعی و تخفیف معتبر در پیش‌فاکتور اعمال می‌شوند.", "Confirmed pricing and eligible discounts are applied in the proforma.")}</p>
    </section>
  );
}
