import type { CartItem } from "@/contexts/CartContext";
import { hostingPlans } from "@/data/hostingCatalog";
import { countries } from "@/data/datacenters";
import { cycleLabel } from "./service-labels";

// Only generated labels on unissued drafts. Never rewrite saved lines or a buyer's input.
export function draftLabels(item:CartItem, fa:boolean):CartItem {
  const s=(a:string,b:string)=>fa?a:b;
  const {meta}=item;
  let {name,period,specs}=item;
  for (const cycle of ["OneTime","Hourly","Daily","Monthly","Quarterly","Annually"]) {
    if ([cycleLabel(cycle,true),cycleLabel(cycle,false)].includes(period)) period=cycleLabel(cycle,fa);
  }
  if (period==="Yearly" && fa) period="سالانه";
  if (["برآورد ماهانهٔ مصرف","Monthly usage estimate"].includes(period))
    period=s("برآورد ماهانهٔ مصرف","Monthly usage estimate");
  if(meta?.plan && ["vps","dedicated"].includes(item.type)) {
    const prefix=item.type==="vps"?s("سرور مجازی","Virtual server"):s("سرور اختصاصی","Dedicated server");
    name=name.replace(/^(سرور مجازی|Virtual server|سرور اختصاصی|Dedicated server) — /,prefix+" — ");
    specs=specs?.map(v=>v.replace(/^(استعلام نرم‌افزار|Software quote) · /,s("استعلام نرم‌افزار","Software quote")+" · "));
  }
  if(item.type==="hosting" && meta?.catalogId) {
    const plan=hostingPlans.find(p=>p.id===meta.catalogId);
    if(plan && (plan.fa===name||plan.en===name))name=s(plan.fa,plan.en);
    if(meta.catalogId==="custom" && ["هاست سفارشی","Custom hosting"].includes(name)) name=s("هاست سفارشی","Custom hosting");
    const country=countries.find(c=>c.id===meta.country);
    specs=specs?.map((v,i)=>i===2 && country && [country.fa,country.en].includes(v)
      ? s(country.fa,country.en) : i===1?v.replace(/ (وب‌سایت|sites)$/," "+s("وب‌سایت","sites")):v);
  }
  return {...item,name,specs,period};
}
