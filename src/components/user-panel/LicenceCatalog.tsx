import {serviceAddons,licenceOnly,licenceListing} from "@/data/serviceAddons";
import {usePanelCopy,PanelHeading} from "./PanelPrimitives";
export default function LicenceCatalog(){
 const {s}=usePanelCopy();
 return <section><PanelHeading title={s("لایسنس","Licences")}/>
 <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{serviceAddons.filter(row=>licenceOnly(row.id)).map(row=>
   <article className="nv-panel-card space-y-3" key={row.id}><h2 className="font-bold" dir="auto">{row.name}</h2>
   <p className="text-sm text-muted-foreground">{s(licenceListing(row.id)!.description.fa,licenceListing(row.id)!.description.en)}</p>
   <span className="inline-block rounded-full bg-amber-500/10 px-3 py-1 text-sm text-amber-800 dark:text-amber-300">{s("به‌زودی ارائه می‌شود","Coming soon")}</span>
   </article>)}</div></section>;
}
