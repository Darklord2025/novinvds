import type { UnifiedService } from "@/data/userServices";
// Simple Icons 13.21.0, Windows from v11. https://github.com/simple-icons/simple-icons
const icons=["proxmox","vmware","almalinux","archlinux","bitcoin","centos","cpanel","debian","docker","ethereum","fedora","freebsd","linux","mikrotik","nginx","opensuse","plesk","rockylinux","tether","ubuntu","windows","woocommerce","wordpress"];
export function brandAsset(name?:string){
 const aliases:Record<string,string>={alma:"almalinux",rocky:"rockylinux",arch:"archlinux",cp:"cpanel",da:"directadmin",esxi:"vmware"};
 const raw=name?.trim().toLowerCase().replace(/[- ]/g,"")||"";
 const value=Object.prototype.hasOwnProperty.call(aliases,raw)?aliases[raw]:raw;
 const key=icons.find(k=>value.startsWith(k)) || (value==="routeros"?"mikrotik":undefined);
 // Vendor icons: https://www.directadmin.com/favicon.png and https://www.aapanel.com/favicon.ico
 // Publisher favicons. See docs/OWNER_REQUIREMENTS_TRACEABILITY.md.
 if(value.startsWith("hestia"))return "hestiacp.ico";
 if(value.startsWith("cloudpanel"))return "cloudpanel.png";
 if(value.startsWith("virtualmin"))return "virtualmin.ico";
 if(value.startsWith("cyberpanel"))return "cyberpanel.ico";
 if(value.startsWith("directadmin"))return "directadmin.png";
 if(value.startsWith("aapanel"))return "aapanel.ico";
 if(value==="litespeed"||value==="litespeedwebserver")return "lsws-icon.png"; // litespeedtech.com/media-kit/branding
 if(key==="linux")return "tux.svg"; // Tux by Larry Ewing (GIMP), via Devicon
 if(key==="cpanel")return "cpanel.png"; // www.cpanel.net site icon
 return key ? key+".svg" : undefined;
}
export function BrandMark({name}:{name?:string}){
 const asset=brandAsset(name);
 if(asset==="lsws-icon.png") return <span className="inline-flex shrink-0 items-center" aria-hidden="true">{["lsws-icon.png","lsws-icon-reversed.png"].map((file,i)=><img key={file} src={"/service-icons/"+file} alt="" width={20} height={20} className={i?"hidden dark:block object-contain":"block dark:hidden object-contain"}/>)}</span>;
 return asset ? <img data-service-mark={asset.split(".")[0]} alt="" title={name} width="16" height="16" className="inline-block shrink-0 align-middle rounded-sm object-contain dark:drop-shadow-sm" src={"/service-icons/"+asset}/> : null;
}
export function ServiceMark({service}:{service:UnifiedService}){
  const host=service.kind==="hosting";
  const plan=host ? [service.hostingPlanId, service.plan,service.productName].join(" ") : "";
  const name=host ? (/woocommerce|ووکامرس/i.test(plan)?"WooCommerce":/wordpress|وردپرس/i.test(plan)?"WordPress":service.panel) : service.os;
  return <BrandMark name={name}/>;
}

// Source: https://www.asiatech.ir/static/images/favicon.png
// Official marks: plus.afranet.ir/web/image/website/1/logo, www.hetzner.com/favicon.ico, www.ovhcloud.com/favicon.ico
export function siteAsset(id?:string){
  if(id==="iran-pishgaman")return "/service-icons/pishgaman.ico";
  if(id==="iran-shatel")return "/service-icons/shatel.ico";
  if(id==="ir-parsonline")return "/service-icons/parsonline.png";
  if(id==="usa-dallas")return "/service-icons/colocrossing.png";
  if(id==="usa-losangeles")return "/service-icons/psychz.png";
  if(id==="ir-afranet"||id==="iran-afranet")return "/service-icons/afranet.svg";
  if(id&&["germany-falkenstein","germany-nuremberg","de-fsn","de-nbg","fi-hel"].includes(id))return "/service-icons/hetzner.ico";
  if(id&&["france-paris","canada-montreal","fr-gra","fr-sbg","gb-lon","pl-waw","us-vin","ca-bhs","sg-sin","au-syd"].includes(id))return "/service-icons/ovhcloud.ico";
  return id==="ir-asiatech"||id==="iran-asiatech"?"/service-icons/asiatech.png":undefined;
}
export function SiteMark({id}:{id?:string}){
  const src=siteAsset(id);
  return src?<img alt="" data-site-logo={id} width={16} height={16} className="inline-block object-contain mx-1 align-middle" src={src}/>:null;
}
