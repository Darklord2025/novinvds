import CountryOptions from "@/components/user-panel/CountryOptions";
import CountryFlag from "@/components/public/CountryFlag";
import { countries,datacentersFor } from "@/data/datacenters";
import { useState } from "react";
import {  Server, HardDrive, Globe } from "lucide-react";
import { useCart } from "@/contexts/CartContext";
import HostingCatalog from "@/components/HostingCatalog";
import DedicatedOrderPage from "./DedicatedOrderPage";
import VpsCustomCalculator from "./VpsCustomCalculator";
import { usePanelCopy, PanelHeading } from "./PanelPrimitives";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
export default function ServiceCalculatorPage() {
  const { s, fa } = usePanelCopy(),
    { addItem } = useCart();
  const [country,setCountry]=useState("");
  const selected=countries.find(c=>c.id===country);
  const [kind, setKind] = useState("vps");
  return (
    <div className="space-y-6">
      <PanelHeading
        title={s("ماشین‌حساب سرویس", "Service calculator")}
        subtitle={s(
          "منابع، دیتاسنتر و دوره را انتخاب کنید؛ هزینه با فرم سفارش یکسان محاسبه می‌شود.",
          "Choose resources, datacenter and billing term. Estimates use the same rates as ordering.",
        )}
      />
      <Tabs data-calculator="" dir={fa ? "rtl" : "ltr"} value={kind} onValueChange={setKind}>
        <TabsList className="grid grid-cols-3 w-full h-auto gap-1 p-1 rounded-xl">
          <TabsTrigger value="vps" className="py-3 gap-2">
            <Server size={17} />
            {s("سرور مجازی", "VPS")}
          </TabsTrigger>
          <TabsTrigger value="dedicated" className="py-3 gap-2">
            <HardDrive size={17} />
            {s("سرور اختصاصی", "Dedicated")}
          </TabsTrigger>
          <TabsTrigger value="hosting" className="py-3 gap-2">
            <Globe size={17} />
            {s("هاست سفارشی", "Custom hosting")}
          </TabsTrigger>
        </TabsList>
        <TabsContent value="vps" className="mt-6">
          <VpsCustomCalculator />
        </TabsContent>
        <TabsContent value="dedicated" className="mt-6">
          <label className="block mb-4 text-sm">{s("کشور","Country")}
            <span className="relative block mt-2">
              {country && <span aria-hidden="true" className="absolute inset-y-0 start-3 flex items-center pointer-events-none"><CountryFlag code={country} size={16}/></span>}
              <CountryOptions><select style={{paddingInlineStart:country?44:undefined}} className="block w-full p-3 rounded-xl bg-background border" value={country} onChange={e=>setCountry(e.target.value)}>
              <option value="">{s("کشور را انتخاب کنید","Select country")}</option>
              {countries.filter(c=>datacentersFor(c.id).length).map(c=><option value={c.id} key={c.id}>{fa?c.fa:c.en+" ("+c.id.toUpperCase()+")"}</option>)}
            </select></CountryOptions>
            </span>
          </label>
          {selected && <DedicatedOrderPage calculator key={country}
            initialCountry={country}
            initialRegion={country==="ir"?"iran":selected.region==="na"?"usa":selected.region==="eu"?"europe":"asia"}
            onAddToCart={(draft) =>
              addItem({
                id: "dedicated-" + Date.now(),
                name: draft.plan.name,
                type: "dedicated",
                price: draft.price,
                period: s("ماهانه", "Monthly"),
                specs: [draft.plan.cpu, draft.plan.ram, draft.plan.disk],
                meta: { ...draft, requiresQuote: true },
              })
            }
          />}
        </TabsContent>
        <TabsContent value="hosting" className="mt-6">
          <HostingCatalog
            inPanel
            configurationOnly
            initialCategory="order-hosting-custom"
          />
        </TabsContent>
      </Tabs>
    </div>
  );
}
