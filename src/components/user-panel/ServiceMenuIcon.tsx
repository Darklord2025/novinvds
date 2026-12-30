import { Globe, ServerCog, SlidersHorizontal } from "lucide-react";
import CountryFlag from "@/components/public/CountryFlag";
import { datacenters } from "@/data/datacenters";
import { BrandMark, SiteMark } from "./ServiceMark";
import type { ComponentType } from "react";
// Small regional silhouettes for menu groups. Individual countries use their own flag.
const regionArt:Record<string,string>={
  na:"M1 4 5 2 9 4 14 2 19 5 15 8 19 9 15 12 13 17 10 15 11 19 15 22 10 21 6 15 5 9 3 7 1 8Z M18 1 23 2 21 6 19 5Z",
  eu:"M1 14 6 14 8 11 12 10 10 8 14 2 17 1 18 5 14 9 21 6 23 14 17 15 17 19 14 16 12 15 14 21 10 17 9 14 6 16 5 20 1 20Z M3 8 5 6 6 11 3 12Z",
  asia:"M1 7 5 5 8 2 14 3 20 2 23 5 20 7 18 6 20 10 16 14 14 13 16 19 12 16 11 13 8 18 6 13 3 15 1 11 4 10Z M14 20 17 18 21 20 22 22 16 22Z",
  oceania:"M1 12 6 9 8 5 12 7 14 4 17 12 14 18 9 16 6 14 2 16Z M10 19 13 19 12 22Z M18 20 22 15 23 17 20 21Z M16 2 22 4 20 6Z"
};
export default function ServiceMenuIcon({
  id,
  icon: Icon,
  size = 18,
}: {
  id: string;
  icon: ComponentType<any>;
  size?: number;
}) {
  const site=datacenters.find(dc=>id==="order-dedicated-dc-"+dc.id);
  const country=id.match(/-country-([a-z]{2})$/)?.[1] ||
    (id.endsWith("-ir") || id.endsWith("-iran-group")?"ir":undefined) ||
    datacenters.find(dc=>id==="order-dedicated-dc-"+dc.id)?.country;
  const custom=id==="hosting-custom-group";
  const brand=id.split("-").find(part=>["windows","linux","wordpress","woocommerce","ubuntu","mikrotik"].includes(part));
  const map=regionArt[id.replace(/^dedicated-region-/,"")];
  const region=id.startsWith("dedicated-region-") || id.includes("international") || id.endsWith("multilocation");
  const colors = [
    "text-blue-500 bg-blue-500/10",
    "text-emerald-500 bg-emerald-500/10",
    "text-violet-500 bg-violet-500/10",
    "text-amber-500 bg-amber-500/10",
    "text-cyan-500 bg-cyan-500/10",
    "text-rose-500 bg-rose-500/10",
  ];
  const tint =
    colors[
      Array.from(id).reduce((n, c) => n + c.charCodeAt(0), 0) % colors.length
    ];
  return (
    <span
      aria-hidden="true"
      className={
        "menu-service-icon rounded-lg inline-flex shrink-0 items-center justify-center p-1.5 " +
        tint
      }
    >
      {id==="order-hosting-custom-country-ir" ? <ServerCog size={size}/> : site ? <SiteMark id={site.id}/> : map ? <svg data-region-map={id} viewBox="0 0 24 24" width={size} height={size} fill="currentColor"><path d={map}/></svg> : region ? <Globe size={size}/> : custom ? <SlidersHorizontal size={size}/> : brand ? <BrandMark name={brand}/> : country ? <CountryFlag code={country} size={16}/> : <Icon size={size} />}

    </span>
  );
}
