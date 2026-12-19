import type { DeviceDetails } from "./device-operations.ts";
export interface VpsApp {
  id:string;
  name:string;
  publisher:string;
  category:string;
  minimum:{cpu:number;ram:number;disk:number};
  ports:string;
  method:"container"|"package";
  docs:string;
}
export const vpsApps:readonly VpsApp[]=[
  {id:"caddy",name:"Caddy",publisher:"Caddy Project",category:"web",minimum:{cpu:1,ram:1,disk:10},ports:"80/TCP, 443/TCP",method:"package",docs:"https://caddyserver.com/docs/install"},
  {id:"wordpress",name:"WordPress",publisher:"WordPress.org",category:"cms",minimum:{cpu:2,ram:2,disk:20},ports:"80/TCP, 443/TCP",method:"container",docs:"https://wordpress.org/documentation/"},
  {id:"postgresql",name:"PostgreSQL",publisher:"PostgreSQL Global Development Group",category:"database",minimum:{cpu:2,ram:2,disk:20},ports:"5432/TCP (private)",method:"package",docs:"https://www.postgresql.org/docs/"},
  {id:"docker",name:"Docker Engine",publisher:"Docker",category:"container",minimum:{cpu:2,ram:2,disk:20},ports:"Application dependent",method:"package",docs:"https://docs.docker.com/engine/install/"},
  {id:"grafana",name:"Grafana OSS",publisher:"Grafana Labs",category:"monitor",minimum:{cpu:2,ram:2,disk:20},ports:"3000/TCP (private)",method:"container",docs:"https://grafana.com/docs/grafana/latest/setup-grafana/installation/"},
  {id:"gitea",name:"Gitea",publisher:"Gitea Project",category:"development",minimum:{cpu:2,ram:2,disk:20},ports:"3000/TCP (private)",method:"container",docs:"https://docs.gitea.com/installation/install-with-docker"},
  {id:"nextcloud",name:"Nextcloud",publisher:"Nextcloud",category:"files",minimum:{cpu:2,ram:4,disk:40},ports:"80/TCP, 443/TCP",method:"container",docs:"https://docs.nextcloud.com/server/latest/admin_manual/installation/"},
  {id:"restic",name:"Restic",publisher:"Restic Project",category:"backup",minimum:{cpu:1,ram:1,disk:10},ports:"Outbound to backup destination",method:"package",docs:"https://restic.readthedocs.io/"},
  {id:"virtualmin",name:"Virtualmin GPL",publisher:"Virtualmin",category:"hosting",minimum:{cpu:2,ram:4,disk:40},ports:"80/TCP, 443/TCP; admin private",method:"package",docs:"https://www.virtualmin.com/docs/"},
  {id:"erpnext",name:"ERPNext",publisher:"Frappe",category:"business",minimum:{cpu:4,ram:8,disk:60},ports:"80/TCP, 443/TCP",method:"container",docs:"https://docs.frappe.io/erpnext/user/manual/en"},
];
export const vpsAppCatalogVersion=1;
export function findVpsApp(value:unknown) {
  return typeof value==="string" ? vpsApps.find(app=>app.id===value) : undefined;
}
export function vpsAppCompatibility(app:VpsApp,os:{product:string;version:string},resources:{cpu?:number;ram?:number;disk?:number}) {
  if (!((os.product==="ubuntu" && os.version==="24.04 LTS") || (os.product==="debian" && os.version==="12")))
    return "os";
  const {cpu,ram,disk}=resources;
  if (!Number.isFinite(cpu) || !Number.isFinite(ram) || !Number.isFinite(disk)) return "unknown";
  return cpu!>=app.minimum.cpu && ram!>=app.minimum.ram && disk!>=app.minimum.disk ? "compatible" : "resources";
}
export function applicationTarget(device: Pick<DeviceDetails,"os"|"compute"|"drives">) {
  // Do not infer platform from an app filter, location, VM name or IP.
  const label=device.os?.trim().toLowerCase();
  const os=label==="ubuntu 24.04 lts" || label==="ubuntu 24.04"
    ? {product:"ubuntu",version:"24.04 LTS"}
    : label==="debian 12" ? {product:"debian",version:"12"}
    : label ? {product:"unsupported",version:""} : undefined;
  const {cores,ramMiB}=device.compute;
  const attached=device.drives?.filter(d=>d.attached).map(d=>d.bytes)??[];
  // A capacity check only. Free space and final compatibility require a provider quote.
  return {os,resources:{
    cpu:typeof cores==="number"?cores:undefined,
    ram:typeof ramMiB==="number"?ramMiB/1024:undefined,
    disk:attached.length?Math.max(...attached)/1024**3:undefined,
  }};
}
export function requireAppTarget(kind:string, appId:string, device:DeviceDetails) {
  const app=findVpsApp(appId);
  const {os,resources}=applicationTarget(device);
  if (!["vps","cloud","hourly","multilocation"].includes(kind) || !app || !os ||
      vpsAppCompatibility(app,os,resources)!=="compatible") throw Error("Incompatible or unverified application target");
}
export type VpsAppRequest = {appId:string;catalogVersion:number};
export type VpsAppQuoteRequest = VpsAppRequest & {cartItemId:string};
export type VpsAppQuoteSelection = VpsAppQuoteRequest & {version:string;licenseToman:number};
export function matchVpsAppQuote(requested:VpsAppQuoteRequest[],result:unknown):VpsAppQuoteSelection[] {
  if (!requested.length) return [];
  const invalid=()=>Error("نرم‌افزار در استعلام تأیید نشد / The provider did not confirm the requested software");
  if (!Array.isArray(result) || requested.length!==result.length) throw invalid();
  const ids=new Set<string>();
  return requested.map(selection=>{
    if (ids.has(selection.cartItemId)) throw invalid();
    ids.add(selection.cartItemId);
    const matches=result.filter((row:unknown):row is Record<string,unknown>=>
      !!row && typeof row==="object" && "cartItemId" in row && row.cartItemId===selection.cartItemId);
    if (matches.length!==1) throw invalid();
    const {appId,catalogVersion,version,licenseToman}=matches[0];
    if (appId!==selection.appId || catalogVersion!==selection.catalogVersion ||
        typeof version!=="string" || !version.trim() || version.length>80 ||
        typeof licenseToman!=="number" || !Number.isSafeInteger(licenseToman) || licenseToman<0) throw invalid();
    return {...selection,version:version.trim(),licenseToman};
  });
}
export function readVpsAppRequest(value:unknown): VpsAppRequest | undefined {
  if (value===undefined || value===null) return undefined;
  if (typeof value!=="object" || !("appId" in value) || !("catalogVersion" in value) ||
    value.catalogVersion!==vpsAppCatalogVersion) throw Error("Invalid software selection");
  const app=findVpsApp(value.appId);
  if (!app) throw Error("Unknown software selection");
  return {appId:app.id,catalogVersion:vpsAppCatalogVersion};
}

export type InstalledVpsApp = {id:string;name:string;version:string;state?:"running"|"stopped"|"unknown";
  operations?: ("start-app"|"stop-app")[]};

export function readInstalledVpsApps(value:unknown,service:{
  providerId:string;providerServerId:string;datacenterId:string;
}):InstalledVpsApp[] {
  const invalid=()=>Error("Verified software inventory unavailable");
  if (!value || typeof value!=="object") throw invalid();
  const inventory=value as Record<string,unknown>;
  if (inventory.providerId!==service.providerId || inventory.providerServerId!==service.providerServerId ||
      inventory.datacenterId!==service.datacenterId || inventory.verified!==true ||
      !Array.isArray(inventory.apps) || inventory.apps.length>200) throw invalid();
  const ids=new Set<string>();
  return inventory.apps.map((value:unknown)=>{
    if (!value || typeof value!=="object") throw invalid();
    const {id,name,version,state,operations}=value as Record<string,unknown>;
    if (typeof id!=="string" || !/^[A-Za-z0-9][A-Za-z0-9_.:-]{0,127}$/.test(id) || ids.has(id) ||
        typeof name!=="string" || !name.trim() || name.length>120 ||
        typeof version!=="string" || !version.trim() || version.length>80) throw invalid();
    ids.add(id);
    if (state!==undefined && state!=="running" && state!=="stopped" && state!=="unknown") throw invalid();
    if (operations!==undefined && (!Array.isArray(operations) ||
        operations.some(operation=>operation!=="start-app" && operation!=="stop-app") ||
        operations.length!==new Set(operations).size)) throw invalid();
    const appState=state==="running" || state==="stopped" || state==="unknown" ? state : undefined;
    return {id,name:name.trim(),version:version.trim(),...(appState===undefined?{}:{state:appState}),
      ...(operations===undefined?{}:{operations:operations as InstalledVpsApp["operations"]})};
  });
}
